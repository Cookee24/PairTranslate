import {
	type Accessor,
	createEffect,
	createMemo,
	createStore,
	type Store,
} from "solid-js";
import {
	convertGenericError,
	createTranslateError,
	type TranslateError,
	TranslateErrorType,
} from "~/utils/errors";
import { t } from "~/utils/i18n";
import type { PromptCtxExtra } from "~/utils/prompt/ctx";
import type { PromptId, PromptOutput } from "~/utils/prompt/id";
import type { AllServices } from "~/utils/rpc";
import { mightUseProgressIndicator } from "./progress-indicator";

export type BatchEntryStatus = "pending" | "done" | "error";

export interface BatchTranslationEntry {
	status: BatchEntryStatus;
	text?: string;
	error?: TranslateError;
}

export interface BatchTranslationState {
	entries: Store<BatchTranslationEntry[]>;
	retry: (index?: number) => void;
}

export type TranslationStatus =
	| "idle"
	| "pending"
	| "streaming"
	| "done"
	| "error";

export interface TranslationState<T> {
	data: Accessor<T | undefined>;
	status: Accessor<TranslationStatus>;
	loading: Accessor<boolean>;
	streaming: Accessor<boolean>;
	len: Accessor<number>;
	reasoning: Accessor<string | undefined>;
	reasoningStreaming: Accessor<boolean>;
	error: Accessor<TranslateError | undefined>;
	retry: () => void;
}

type TranslateUnaryPayload<T> =
	| T
	| {
			output: T;
			reasoning?: string;
	  };

const normalizeUnaryResponse = <T>(
	resp: TranslateUnaryPayload<T>,
): { output: T; reasoning?: string } => {
	if (resp && typeof resp === "object" && "output" in resp) {
		return resp as { output: T; reasoning?: string };
	}
	return {
		output: resp as T,
		reasoning: undefined,
	};
};

type TranslationStreamChunk = {
	content?: string;
	reasoning?: string;
};

const noModelError = () =>
	createTranslateError(
		TranslateErrorType.MODEL_NOT_FOUND,
		t("errors.translationModelRequired"),
	);

const batchMissingEntryError = (index: number) =>
	createTranslateError(
		TranslateErrorType.VALIDATION_ERROR,
		`The model returned no translation for paragraph ${index}`,
	);

/** Batch translation needs a prompt whose parsed output is one entry per input. */
type BatchPromptId = {
	[Id in PromptId]: PromptOutput<Id> extends (string | undefined)[]
		? Id
		: never;
}[PromptId];

interface BatchParams {
	texts: string[];
	modelId: string | undefined;
	srcLang: string;
	dstLang: string;
	ctx: Record<string, unknown>;
}

export function createBatchTranslation<Id extends BatchPromptId>(
	text: () => string[],
	options: {
		promptId: Id;
		modelId: () => string | undefined;
		srcLang: () => string | undefined;
		dstLang: () => string;
		thinCache?: boolean;
		ctx?: () => PromptCtxExtra<Id>;
		rpc?: Pick<AllServices, "unary">;
	},
): BatchTranslationState {
	const promptId = options.promptId;
	const modelIdFn = options.modelId;
	const srcLangFn = options.srcLang;
	const dstLangFn = options.dstLang;
	const ctxFn = options.ctx ?? (() => ({}) as PromptCtxExtra<Id>);
	const thinCache = options.thinCache ?? true;
	const getRpc = () => options.rpc ?? window.rpc;
	const progressCtx = mightUseProgressIndicator();

	const [entries, setEntries] = createStore<BatchTranslationEntry[]>([]);

	const params = createMemo<BatchParams>(() => ({
		texts: text(),
		modelId: modelIdFn(),
		srcLang: srcLangFn() || "auto",
		dstLang: dstLangFn(),
		ctx: ctxFn(),
	}));

	let currentParams: BatchParams | undefined;
	let generation = 0;
	const activeControllers = new Set<AbortController>();

	const abortAll = () => {
		for (const controller of activeControllers) {
			controller.abort();
		}
		activeControllers.clear();
	};

	const runBatch = (p: BatchParams, cleanCache: boolean) => {
		const gen = ++generation;
		abortAll();

		if (p.texts.length === 0) {
			setEntries(() => []);
			return;
		}

		if (p.modelId === undefined) {
			const err = noModelError();
			setEntries(() => p.texts.map(() => ({ status: "error", error: err })));
			return;
		}

		const endTracking = progressCtx?.beginRequest(p.modelId);
		setEntries(() => p.texts.map(() => ({ status: "pending" })));

		const controller = new AbortController();
		activeControllers.add(controller);

		getRpc()
			.unary(
				p.ctx,
				{
					modelId: p.modelId,
					promptId,
					srcLang: p.srcLang,
					dstLang: p.dstLang,
					cleanCache,
					thinCache,
				},
				p.texts,
				controller.signal,
			)
			.then((resp) => {
				if (controller.signal.aborted || gen !== generation) return;
				const normalized = normalizeUnaryResponse<(string | undefined)[]>(resp);
				const translated = Array.isArray(normalized.output)
					? normalized.output
					: [normalized.output];

				setEntries((draft) => {
					for (let i = 0; i < p.texts.length; i++) {
						const value = translated[i];
						if (value) {
							draft[i] = { status: "done", text: value };
						} else {
							draft[i] = {
								status: "error",
								error: batchMissingEntryError(i),
							};
						}
					}
				});
			})
			.catch((e) => {
				if (controller.signal.aborted || gen !== generation) return;
				const err = convertGenericError(e);
				setEntries((draft) => {
					for (let i = 0; i < p.texts.length; i++) {
						draft[i] = { status: "error", error: err };
					}
				});
			})
			.finally(() => {
				activeControllers.delete(controller);
				endTracking?.();
			});
	};

	const runSingle = (p: BatchParams, index: number, targetText: string) => {
		const gen = generation;
		if (p.modelId === undefined) {
			setEntries((draft) => {
				draft[index] = { status: "error", error: noModelError() };
			});
			return;
		}

		const endTracking = progressCtx?.beginRequest(p.modelId);
		setEntries((draft) => {
			draft[index] = { status: "pending" };
		});

		const controller = new AbortController();
		activeControllers.add(controller);

		getRpc()
			.unary(
				p.ctx,
				{
					modelId: p.modelId,
					promptId,
					srcLang: p.srcLang,
					dstLang: p.dstLang,
					cleanCache: true,
				},
				targetText,
				controller.signal,
			)
			.then((resp) => {
				if (controller.signal.aborted || gen !== generation) return;
				const normalized = normalizeUnaryResponse<string | string[]>(resp);
				const value = Array.isArray(normalized.output)
					? normalized.output[0]
					: normalized.output;
				setEntries((draft) => {
					if (value) {
						draft[index] = { status: "done", text: value };
					} else {
						draft[index] = {
							status: "error",
							error: batchMissingEntryError(index),
						};
					}
				});
			})
			.catch((e) => {
				if (controller.signal.aborted || gen !== generation) return;
				const err = convertGenericError(e);
				setEntries((draft) => {
					draft[index] = { status: "error", error: err };
				});
			})
			.finally(() => {
				activeControllers.delete(controller);
				endTracking?.();
			});
	};

	createEffect(params, (p) => {
		currentParams = p;
		runBatch(p, false);
		return () => {
			++generation;
			abortAll();
			setEntries(() => []);
		};
	});

	const retry = (index?: number) => {
		const p = currentParams;
		if (!p || p.texts.length === 0) return;

		if (index === undefined) {
			runBatch(p, true);
		} else {
			const target = p.texts[index];
			if (target !== undefined) {
				runSingle(p, index, target);
			}
		}
	};

	return { entries, retry };
}

interface SingleParams {
	text: string;
	modelId: string | undefined;
	srcLang: string;
	dstLang: string;
	ctx: Record<string, unknown>;
}

interface SingleStateStore<T> {
	status: TranslationStatus;
	data: T | undefined;
	reasoning: string | undefined;
	reasoningStreaming: boolean;
	error: TranslateError | undefined;
	len: number;
}

/**
 * Streaming accumulates raw text chunks, so the result is always a string —
 * parsing structured output is the caller's business.
 */
export function createTranslation<Id extends PromptId>(
	text: () => string,
	options: {
		stream: true;
		promptId: Id;
		modelId: () => string | undefined;
		srcLang: () => string | undefined;
		dstLang: () => string;
		ctx?: () => PromptCtxExtra<Id>;
		rpc?: Pick<AllServices, "unary" | "stream">;
	},
): TranslationState<string>;
/** A completed request resolves to whatever the prompt's `parse` produces. */
export function createTranslation<Id extends PromptId>(
	text: () => string,
	options: {
		stream?: false;
		promptId: Id;
		modelId: () => string | undefined;
		srcLang: () => string | undefined;
		dstLang: () => string;
		ctx?: () => PromptCtxExtra<Id>;
		rpc?: Pick<AllServices, "unary" | "stream">;
	},
): TranslationState<PromptOutput<Id>>;
export function createTranslation<T>(
	text: () => string,
	options: {
		stream?: boolean;
		promptId: PromptId;
		modelId: () => string | undefined;
		srcLang: () => string | undefined;
		dstLang: () => string;
		ctx?: () => Record<string, unknown>;
		rpc?: Pick<AllServices, "unary" | "stream">;
	},
): TranslationState<T> {
	const modelIdFn = options.modelId;
	const srcLangFn = options.srcLang;
	const dstLangFn = options.dstLang;
	const promptId = options.promptId;
	const ctxFn = options.ctx ?? (() => ({}));
	const isStream = options.stream ?? false;
	const getRpc = () => options.rpc ?? window.rpc;
	const progressCtx = mightUseProgressIndicator();

	const [state, setState] = createStore<SingleStateStore<T>>({
		status: "idle",
		data: undefined,
		reasoning: undefined,
		reasoningStreaming: false,
		error: undefined,
		len: 0,
	});

	const params = createMemo<SingleParams>(() => ({
		text: text(),
		modelId: modelIdFn(),
		srcLang: srcLangFn() || "auto",
		dstLang: dstLangFn(),
		ctx: ctxFn(),
	}));

	let currentParams: SingleParams | undefined;
	let requestSeq = 0;
	let activeController: AbortController | null = null;
	let activeIterator: AsyncGenerator<unknown, void, unknown> | null = null;

	const cancelActive = () => {
		activeController?.abort();
		activeController = null;
		void activeIterator?.return?.();
		activeIterator = null;
	};

	const resetToIdle = () => {
		setState((draft) => {
			draft.status = "idle";
			draft.data = undefined;
			draft.reasoning = undefined;
			draft.reasoningStreaming = false;
			draft.error = undefined;
			draft.len = 0;
		});
	};

	const runStream = async (
		p: SingleParams,
		cleanCache: boolean,
		token: number,
		controller: AbortController,
	) => {
		const modelId = p.modelId;
		if (modelId === undefined) return;

		const endTracking = progressCtx?.beginRequest(modelId);
		const listener = getRpc().stream(
			p.ctx,
			{
				modelId,
				promptId,
				srcLang: p.srcLang,
				dstLang: p.dstLang,
				cleanCache,
			},
			p.text,
			controller.signal,
		);
		activeIterator = listener;

		try {
			for await (const chunk of listener as AsyncGenerator<TranslationStreamChunk>) {
				if (controller.signal.aborted || token !== requestSeq) break;
				setState((draft) => {
					draft.status = "streaming";
					draft.error = undefined;
					if (chunk.content) {
						draft.data = ((typeof draft.data === "string" ? draft.data : "") +
							chunk.content) as T;
						draft.len += chunk.content.length;
						draft.reasoningStreaming = false;
					}
					if (chunk.reasoning) {
						draft.reasoning = (draft.reasoning ?? "") + chunk.reasoning;
						draft.len += chunk.reasoning.length;
						if (!chunk.content) {
							draft.reasoningStreaming = true;
						}
					}
				});
			}
			if (!controller.signal.aborted && token === requestSeq) {
				setState((draft) => {
					draft.status = "done";
					draft.reasoningStreaming = false;
				});
			}
		} catch (e) {
			if (controller.signal.aborted || token !== requestSeq) return;
			const err = convertGenericError(e);
			setState((draft) => {
				draft.status = "error";
				draft.error = err;
				draft.data = undefined;
				draft.reasoning = undefined;
				draft.reasoningStreaming = false;
			});
		} finally {
			if (activeIterator === listener) {
				activeIterator = null;
			}
			endTracking?.();
		}
	};

	const runUnary = (
		p: SingleParams,
		cleanCache: boolean,
		token: number,
		controller: AbortController,
	) => {
		const modelId = p.modelId;
		if (modelId === undefined) return;

		const endTracking = progressCtx?.beginRequest(modelId);
		getRpc()
			.unary(
				p.ctx,
				{
					modelId,
					promptId,
					srcLang: p.srcLang,
					dstLang: p.dstLang,
					cleanCache,
				},
				p.text,
				controller.signal,
			)
			.then((resp) => {
				if (controller.signal.aborted || token !== requestSeq) return;
				const normalized = normalizeUnaryResponse<T>(resp);
				setState((draft) => {
					draft.status = "done";
					draft.error = undefined;
					draft.data = normalized.output;
					draft.reasoning = normalized.reasoning;
					draft.reasoningStreaming = false;
				});
			})
			.catch((e) => {
				if (controller.signal.aborted || token !== requestSeq) return;
				const err = convertGenericError(e);
				setState((draft) => {
					draft.status = "error";
					draft.error = err;
					draft.data = undefined;
					draft.reasoning = undefined;
					draft.reasoningStreaming = false;
				});
			})
			.finally(() => {
				endTracking?.();
			});
	};

	const execute = (p: SingleParams, cleanCache: boolean) => {
		const token = ++requestSeq;
		cancelActive();

		if (!p.text) {
			resetToIdle();
			return;
		}

		if (p.modelId === undefined) {
			const err = noModelError();
			setState((draft) => {
				draft.status = "error";
				draft.error = err;
				draft.data = undefined;
				draft.reasoning = undefined;
				draft.reasoningStreaming = false;
				draft.len = 0;
			});
			return;
		}

		setState((draft) => {
			draft.status = "pending";
			draft.data = undefined;
			draft.reasoning = undefined;
			draft.reasoningStreaming = false;
			draft.error = undefined;
			draft.len = 0;
		});

		const controller = new AbortController();
		activeController = controller;

		if (isStream) {
			void runStream(p, cleanCache, token, controller);
		} else {
			runUnary(p, cleanCache, token, controller);
		}
	};

	createEffect(params, (p) => {
		currentParams = p;
		if (!p.text) {
			resetToIdle();
			return;
		}
		execute(p, false);
		return () => {
			++requestSeq;
			cancelActive();
			resetToIdle();
		};
	});

	const retry = () => {
		const p = currentParams;
		if (!p?.text) return;
		execute(p, true);
	};

	return {
		data: () => state.data,
		status: () => state.status,
		loading: () => state.status === "pending",
		streaming: () => state.status === "streaming",
		len: () => state.len,
		reasoning: () => state.reasoning,
		reasoningStreaming: () => state.reasoningStreaming,
		error: () => state.error,
		retry,
	};
}
