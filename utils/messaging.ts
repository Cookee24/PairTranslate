import { browser } from "wxt/browser";
import { createStreamBridge } from "./async/stream-bridge";
import type { DictionaryResponse } from "./dictionary";
import { isTranslateError } from "./errors";
import type {
	TranslateClient,
	TranslateContext,
	TranslateOptions,
	TranslateQueueStatus,
	TranslateStreamChunk,
	TranslateUnaryResult,
} from "./types";

export const TRANSLATE_PORT_NAME = "pair-translate:translate";

export type RuntimeRequest =
	| { type: "clearCache" }
	| { type: "matchParser"; domain: string }
	| { type: "lookupDictionary"; word: string };

export type RuntimeResponse<T = unknown> =
	| { ok: true; data: T }
	| { ok: false; error: unknown };

export type PortRequest =
	| {
			op: "unary";
			ctx: TranslateContext;
			options: TranslateOptions;
			text: string | string[];
	  }
	| {
			op: "stream";
			ctx: TranslateContext;
			options: TranslateOptions;
			text: string;
	  }
	| {
			op: "queueStatus";
			modelId: string;
	  };

export type PortResponse<T = unknown> =
	| { type: "chunk"; data: T }
	| { type: "end"; data?: T }
	| { type: "error"; error: unknown };

/**
 * Serializes errors into plain JSON-safe objects for extension messaging while
 * preserving structured `TranslateError` fields.
 */
export const serializeError = (error: unknown): unknown => {
	if (isTranslateError(error)) {
		return error;
	}
	if (error instanceof Error) {
		return { message: error.message, name: error.name };
	}
	if (typeof error === "string") {
		return { message: error };
	}
	return error ?? { message: "Unknown error" };
};

const createAbortError = (signal?: AbortSignal): unknown =>
	signal?.reason ?? new DOMException("Aborted", "AbortError");

const sendRequest = async <T>(request: RuntimeRequest): Promise<T> => {
	const response = (await browser.runtime.sendMessage(request)) as
		| RuntimeResponse<T>
		| undefined;
	if (!response) {
		throw new Error(`No response received for '${request.type}'`);
	}
	if (!response.ok) {
		throw response.error;
	}
	return response.data;
};

export const clearTranslateCache = (): Promise<void> =>
	sendRequest<void>({ type: "clearCache" });

export const matchParser = (domain: string): Promise<number | null> =>
	sendRequest<number | null>({ type: "matchParser", domain });

export const lookupDictionary = (
	word: string,
): Promise<DictionaryResponse | null> =>
	sendRequest<DictionaryResponse | null>({ type: "lookupDictionary", word });

export const translateUnary = (
	ctx: TranslateContext,
	options: TranslateOptions,
	text: string | string[],
	signal?: AbortSignal,
): Promise<TranslateUnaryResult> => {
	if (signal?.aborted) {
		return Promise.reject(createAbortError(signal));
	}

	return new Promise<TranslateUnaryResult>((resolve, reject) => {
		const port = browser.runtime.connect({ name: TRANSLATE_PORT_NAME });
		let settled = false;

		const cleanup = () => {
			signal?.removeEventListener("abort", onAbort);
			try {
				port.disconnect();
			} catch {
				// Ignore already-disconnected port errors.
			}
		};

		const onAbort = () => {
			if (settled) return;
			settled = true;
			cleanup();
			reject(createAbortError(signal));
		};

		signal?.addEventListener("abort", onAbort, { once: true });

		port.onMessage.addListener((raw) => {
			if (settled) return;
			const msg = raw as PortResponse<TranslateUnaryResult>;
			if (msg.type === "end") {
				settled = true;
				cleanup();
				resolve(msg.data as TranslateUnaryResult);
			} else if (msg.type === "error") {
				settled = true;
				cleanup();
				reject(msg.error);
			}
		});

		port.onDisconnect.addListener(() => {
			if (settled) return;
			settled = true;
			const message =
				browser.runtime.lastError?.message ?? "Translation port disconnected";
			cleanup();
			reject(new Error(message));
		});

		try {
			port.postMessage({
				op: "unary",
				ctx,
				options,
				text,
			} satisfies PortRequest);
		} catch (error) {
			if (!settled) {
				settled = true;
				cleanup();
				reject(error);
			}
		}
	});
};

const openPortStream = <T>(
	request: PortRequest,
	signal?: AbortSignal,
): AsyncGenerator<T, void, unknown> => {
	const bridge = createStreamBridge<T>();
	let closed = false;
	let port: ReturnType<typeof browser.runtime.connect> | null = null;

	const cleanup = () => {
		if (closed) return;
		closed = true;
		signal?.removeEventListener("abort", onAbort);
		if (port) {
			try {
				port.disconnect();
			} catch {
				// Ignore already-disconnected port errors.
			}
			port = null;
		}
	};

	const onAbort = () => {
		cleanup();
		bridge.fail(createAbortError(signal));
	};

	if (signal?.aborted) {
		closed = true;
		bridge.fail(createAbortError(signal));
	} else {
		port = browser.runtime.connect({ name: TRANSLATE_PORT_NAME });
		signal?.addEventListener("abort", onAbort, { once: true });

		port.onMessage.addListener((raw) => {
			if (closed) return;
			const msg = raw as PortResponse<T>;
			if (msg.type === "chunk") {
				bridge.push(msg.data);
			} else if (msg.type === "end") {
				cleanup();
				bridge.close();
			} else if (msg.type === "error") {
				cleanup();
				bridge.fail(msg.error);
			}
		});

		port.onDisconnect.addListener(() => {
			if (closed) return;
			const errMsg = browser.runtime.lastError?.message;
			cleanup();
			if (errMsg) {
				bridge.fail(new Error(errMsg));
			} else {
				bridge.close();
			}
		});

		try {
			port.postMessage(request);
		} catch (error) {
			cleanup();
			bridge.fail(error);
		}
	}

	const iterator: AsyncGenerator<T, void, unknown> = {
		next: () => bridge.iterator.next(),
		async return(value) {
			cleanup();
			bridge.close();
			return bridge.iterator.return(value);
		},
		async throw(error) {
			cleanup();
			bridge.fail(error);
			return bridge.iterator.throw(error);
		},
		[Symbol.asyncIterator]() {
			return this;
		},
		async [Symbol.asyncDispose]() {
			await this.return(undefined);
		},
	};

	return iterator;
};

export const translateStream = (
	ctx: TranslateContext,
	options: TranslateOptions,
	text: string,
	signal?: AbortSignal,
): AsyncGenerator<TranslateStreamChunk, void, unknown> =>
	openPortStream<TranslateStreamChunk>(
		{ op: "stream", ctx, options, text },
		signal,
	);

export const subscribeQueueStatus = (
	modelId: string,
): AsyncGenerator<TranslateQueueStatus, void, unknown> =>
	openPortStream<TranslateQueueStatus>({ op: "queueStatus", modelId });

export const translateClient: TranslateClient = {
	unary: translateUnary,
	stream: translateStream,
};
