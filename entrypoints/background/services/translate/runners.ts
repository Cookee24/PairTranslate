import {
	convertFromLLMError,
	convertFromTranslationError,
	createTranslateError,
	TranslateErrorType,
} from "~/utils/errors";
import type { StreamRunner } from "~/utils/flow-control/model-queue";
import type { ChatRequest, LLMClient } from "~/utils/llm";
import { appendReasoningContent } from "~/utils/llm/reasoning";
import { type AnyPromptDef, buildPromptContext } from "~/utils/prompt/dsl";
import type { TranslationConfig } from "~/utils/translate";
import type { TranslateContext } from "~/utils/types";
import type {
	LLMServiceSettings,
	RunTraditionalFn,
	TraditionalServiceSettings,
} from "./types";

const isAbortError = (error: unknown): boolean =>
	error instanceof Error && error.name === "AbortError";

const ensureServiceModel = (service: LLMServiceSettings): string => {
	if (service.model) return service.model;
	throw createTranslateError(
		TranslateErrorType.VALIDATION_ERROR,
		`Model not configured for ${service.name}`,
	);
};

const createChatRequest = (
	service: LLMServiceSettings,
	messages: ChatRequest["messages"],
	overrides?: Partial<Pick<ChatRequest, "stream">>,
): ChatRequest => ({
	model: ensureServiceModel(service),
	messages,
	temperature: service.temperature,
	maxTokens: service.maxOutputTokens,
	thinkingBudget: service.thinkingBudget,
	extraBody: service.extraBody,
	...overrides,
});

const buildMessages = (
	def: AnyPromptDef,
	promptCtx: ReturnType<typeof buildPromptContext>,
): ChatRequest["messages"] => {
	const messages: ChatRequest["messages"] = [];
	const system = def.system(promptCtx);
	if (system) {
		messages.push({ role: "system", content: system });
	}
	messages.push({ role: "user", content: def.user(promptCtx) });
	return messages;
};

export const runLLMUnary = async (
	client: LLMClient,
	service: LLMServiceSettings,
	def: AnyPromptDef,
	payload: string | string[],
	ctx: TranslateContext,
	srcLang: string,
	dstLang: string,
	signal?: AbortSignal,
): Promise<{ result: unknown; tokens: number; reasoning?: string }> => {
	const promptCtx = buildPromptContext(ctx, payload, srcLang, dstLang);
	const messages = buildMessages(def, promptCtx);

	let response: Awaited<ReturnType<typeof client.chat>>;
	try {
		response = await client.chat(
			createChatRequest(service, messages),
			def.schema,
			signal,
		);
	} catch (error) {
		if (isAbortError(error)) throw error;
		throw convertFromLLMError(error);
	}

	const raw = response.content ?? "";
	let output: unknown;
	try {
		output = def.parse(raw, promptCtx);
	} catch (error) {
		throw createTranslateError(
			TranslateErrorType.VALIDATION_ERROR,
			`Prompt ${def.id} could not parse the model response: ${
				error instanceof Error ? error.message : String(error)
			}`,
		);
	}

	return {
		result: output,
		tokens: response.usage?.totalTokens ?? response.usage?.promptTokens ?? 0,
		reasoning: appendReasoningContent(undefined, response.reasoning),
	};
};

export const createLLMStreamRunner = (
	client: LLMClient,
	service: LLMServiceSettings,
	def: AnyPromptDef,
	textPayload: string,
	ctx: TranslateContext,
	srcLang: string,
	dstLang: string,
	signal?: AbortSignal,
): StreamRunner => {
	return async () => {
		signal?.throwIfAborted();

		const promptCtx = buildPromptContext(ctx, textPayload, srcLang, dstLang);
		const messages = buildMessages(def, promptCtx);
		const request = createChatRequest(service, messages, { stream: true });

		const { promise: completion, resolve: resolveCompletion } =
			Promise.withResolvers<number>();
		let completionSettled = false;
		const finishCompletion = (tokens: number) => {
			if (completionSettled) return;
			completionSettled = true;
			resolveCompletion(tokens);
		};

		// Schema is deliberately omitted while streaming: combining
		// `response_format` with `stream` is rejected by some OpenAI-compatible
		// endpoints, and callers reconstruct partial JSON themselves.
		const source = client.chatStream(request, undefined, signal);
		return {
			iterator: (async function* () {
				try {
					while (true) {
						let next: IteratorResult<
							{ content?: string; reasoning?: string },
							{ usage?: { completionTokens?: number }; reasoning?: string }
						>;
						try {
							next = await source.next();
						} catch (error) {
							if (isAbortError(error)) throw error;
							throw convertFromLLMError(error);
						}

						if (next.done) {
							if (next.value?.reasoning) {
								yield { reasoning: next.value.reasoning };
							}
							finishCompletion(next.value?.usage?.completionTokens ?? 0);
							return;
						}

						const chunk = next.value;
						if (chunk.content || chunk.reasoning) {
							yield chunk;
						}
					}
				} finally {
					await source.return({});
					finishCompletion(0);
				}
			})(),
			completion,
		};
	};
};

export const runTraditionalBatch = async (
	runTraditional: RunTraditionalFn,
	service: TraditionalServiceSettings,
	texts: string[],
	srcLang: string,
	dstLang: string,
	signal?: AbortSignal,
): Promise<string[]> => {
	if (texts.length === 0) return [];
	try {
		const response = await runTraditional(
			service.apiSpec,
			service as TranslationConfig,
			{
				text: texts,
				sourceLang: srcLang,
				targetLang: dstLang,
				signal,
			},
		);
		return response.translatedText;
	} catch (error) {
		if (isAbortError(error)) throw error;
		throw convertFromTranslationError(error);
	}
};
