import { createTranslateError, TranslateErrorType } from "~/utils/errors";
import type { StreamRunner } from "~/utils/flow-control/model-queue";
import type { LLMClient } from "~/utils/llm";
import { PROMPTS } from "~/utils/prompt";
import { type AnyPromptDef, normalizeInput } from "~/utils/prompt/dsl";
import type { PromptId, PromptOutput } from "~/utils/prompt/id";
import type {
	TranslateOptions,
	TranslateService,
	TranslateStreamChunk,
	TranslateUnaryResult,
} from "~/utils/rpc";
import type { ServiceSettings } from "~/utils/settings";
import { estimateTokens } from "~/utils/token-estimate";
import type { TranslateContext } from "~/utils/types";
import { createTranslateCache } from "./cache";
import {
	createLLMStreamRunner,
	runLLMUnary,
	runTraditionalBatch,
} from "./runners";
import type { LLMServiceSettings, TranslateDeps } from "./types";

const resolvePrompt = (promptId: PromptId): AnyPromptDef => {
	// `promptId` crosses the RPC boundary, so the union is a compile-time
	// contract only — the runtime check stays.
	const def = PROMPTS[promptId];
	if (!def) {
		throw createTranslateError(
			TranslateErrorType.INVALID_PROMPT,
			`Prompt ${promptId} is not a known prompt.`,
		);
	}
	return def;
};

export const buildTranslateService = async (
	deps: TranslateDeps,
): Promise<TranslateService> => {
	const initialSettings = await deps.getSettings();
	if (!initialSettings) {
		throw new Error("Settings not initialized");
	}
	let settings = initialSettings;

	const clientCache = new Map<string, LLMClient>();
	const cache = createTranslateCache(
		deps.createCache(settings.queue.cacheSize),
	);

	const resolveService = (modelId: string): ServiceSettings => {
		const service = settings.services[modelId];
		if (!service) {
			throw createTranslateError(
				TranslateErrorType.MODEL_NOT_FOUND,
				`Model ${modelId} not found. Please check your settings.`,
			);
		}
		return service;
	};

	const ensureLLMClient = (
		modelId: string,
		service: LLMServiceSettings,
	): LLMClient => {
		const cached = clientCache.get(modelId);
		if (cached) return cached;
		const client = deps.createLLMClient(service.apiSpec, {
			apiKey: service.apiKey,
			baseUrl: service.baseUrl,
		});
		clientCache.set(modelId, client);
		return client;
	};

	const queueHub = deps.createQueueHub((modelId: string) => {
		const base = settings.queue;
		const override = settings.services[modelId]?.queue;
		return {
			requestConcurrency:
				override?.requestConcurrency ?? base.requestConcurrency,
			tokensPerMinute: override?.tokensPerMinute ?? base.tokensPerMinute,
		};
	});

	deps.listenSettings((next) => {
		settings = next;
		clientCache.clear();
		queueHub.refresh();
		void cache.resize(next.queue.cacheSize);
	});

	const assertSupportedPrompt = (
		service: ServiceSettings,
		def: AnyPromptDef,
	): void => {
		if (service.type === "traditional" && def.schema) {
			throw createTranslateError(
				TranslateErrorType.UNSUPPORTED_OPERATION,
				`Prompt ${def.id} requires structured output and cannot run on traditional service ${service.name}.`,
			);
		}
	};

	return {
		async unary(
			ctx: TranslateContext,
			options: TranslateOptions,
			text: string | string[],
			_meta?: unknown,
			signal?: AbortSignal,
		): Promise<TranslateUnaryResult> {
			signal?.throwIfAborted();

			const def = resolvePrompt(options.promptId);
			const service = resolveService(options.modelId);
			assertSupportedPrompt(service, def);

			const isBatch = def.input === "stringArray";
			const normalizedInput = normalizeInput(def.input, text);

			// Empty input fast-path: skip cache and queue.
			if (isBatch) {
				if ((normalizedInput as string[]).length === 0) {
					return { output: [], reasoning: undefined };
				}
			} else if (normalizedInput === "") {
				return { output: "", reasoning: undefined };
			}

			const supportsThinCache = Boolean(options.thinCache) && isBatch;

			if (supportsThinCache) {
				const entries = normalizedInput as string[];
				const thinState = await cache.resolveThinBatch(
					{
						promptId: options.promptId,
						modelId: options.modelId,
						ctx,
						srcLang: options.srcLang,
						dstLang: options.dstLang,
					},
					entries,
					options.cleanCache,
				);

				if (thinState.missing.length === 0) {
					return {
						output: thinState.values.slice(),
						reasoning: undefined,
					};
				}

				const missingInputs = thinState.missing.map(
					(idx) => entries[idx] ?? "",
				);
				const estimated = estimateTokens(missingInputs);
				const queue = queueHub.queue(options.modelId);

				const missingOutputs = await queue.enqueueUnary<(string | undefined)[]>(
					async () => {
						signal?.throwIfAborted();
						if (service.type === "traditional") {
							const raw = await runTraditionalBatch(
								deps.runTraditional,
								service,
								missingInputs,
								options.srcLang,
								options.dstLang,
								signal,
							);
							return {
								value: raw,
								completionTokens: estimateTokens(missingInputs),
							};
						}

						const client = ensureLLMClient(options.modelId, service);
						const llm = await runLLMUnary(
							client,
							service,
							def,
							missingInputs,
							ctx,
							options.srcLang,
							options.dstLang,
							signal,
						);
						if (!Array.isArray(llm.result)) {
							throw createTranslateError(
								TranslateErrorType.VALIDATION_ERROR,
								"Thin cache requires translation results to be arrays.",
							);
						}
						if (llm.result.length !== thinState.missing.length) {
							throw createTranslateError(
								TranslateErrorType.VALIDATION_ERROR,
								`Expected ${thinState.missing.length} translations, but got ${llm.result.length}`,
							);
						}
						return {
							value: llm.result as (string | undefined)[],
							completionTokens: llm.tokens,
						};
					},
					estimated,
					signal,
				);

				const merged = await cache.commitThinBatch(thinState, missingOutputs);
				return {
					output: merged,
					reasoning: undefined,
				};
			}

			// Non-thinCache unary path (single string or non-thin batch)
			const cacheKey = await cache.keyOf({
				mode: "unary",
				promptId: options.promptId,
				modelId: options.modelId,
				text: normalizedInput,
				ctx,
				srcLang: options.srcLang,
				dstLang: options.dstLang,
			});

			if (options.cleanCache) {
				await cache.del(cacheKey);
			} else {
				const hit = await cache.get(cacheKey);
				if (hit) {
					return {
						output: hit.output as PromptOutput<PromptId>,
						reasoning: hit.reasoning,
					};
				}
			}

			const traditionalTexts = isBatch
				? (normalizedInput as string[])
				: [normalizedInput as string];
			const estimated = estimateTokens(normalizedInput);
			const queue = queueHub.queue(options.modelId);

			const result = await queue.enqueueUnary<TranslateUnaryResult>(
				async () => {
					signal?.throwIfAborted();

					if (service.type === "traditional") {
						const raw = await runTraditionalBatch(
							deps.runTraditional,
							service,
							traditionalTexts,
							options.srcLang,
							options.dstLang,
							signal,
						);
						const shaped = isBatch ? raw : (raw[0] ?? "");
						return {
							value: {
								output: shaped as PromptOutput<PromptId>,
								reasoning: undefined,
							},
							completionTokens: estimateTokens(traditionalTexts),
						};
					}

					const client = ensureLLMClient(options.modelId, service);
					const llm = await runLLMUnary(
						client,
						service,
						def,
						normalizedInput,
						ctx,
						options.srcLang,
						options.dstLang,
						signal,
					);
					return {
						value: {
							output: llm.result as PromptOutput<PromptId>,
							reasoning: llm.reasoning || undefined,
						},
						completionTokens: llm.tokens,
					};
				},
				estimated,
				signal,
			);

			await cache.set(cacheKey, result);
			return result;
		},

		stream(
			ctx: TranslateContext,
			options: TranslateOptions,
			text: string,
			_meta?: unknown,
			signal?: AbortSignal,
		): AsyncGenerator<TranslateStreamChunk, void, unknown> {
			const def = resolvePrompt(options.promptId);
			if (def.input !== "string") {
				throw createTranslateError(
					TranslateErrorType.INVALID_PROMPT,
					`Prompt ${options.promptId} does not support streaming.`,
				);
			}
			const service = resolveService(options.modelId);
			assertSupportedPrompt(service, def);

			const input = text ?? "";

			return (async function* () {
				signal?.throwIfAborted();
				if (input === "") {
					yield { content: "" };
					return;
				}

				const cacheKey = await cache.keyOf({
					mode: "stream",
					promptId: options.promptId,
					modelId: options.modelId,
					text: input,
					ctx,
					srcLang: options.srcLang,
					dstLang: options.dstLang,
				});

				if (options.cleanCache) {
					await cache.del(cacheKey);
				} else {
					const hit = await cache.get(cacheKey);
					if (hit && typeof hit.output === "string") {
						yield { content: hit.output };
						if (hit.reasoning) {
							yield { reasoning: hit.reasoning };
						}
						return;
					}
				}

				const estimated = estimateTokens(input);
				const queue = queueHub.queue(options.modelId);

				const runner: StreamRunner =
					service.type === "llm"
						? createLLMStreamRunner(
								ensureLLMClient(options.modelId, service),
								service,
								def,
								input,
								ctx,
								options.srcLang,
								options.dstLang,
								signal,
							)
						: async () => {
								signal?.throwIfAborted();
								const raw = await runTraditionalBatch(
									deps.runTraditional,
									service,
									[input],
									options.srcLang,
									options.dstLang,
									signal,
								);
								const combined = raw[0] ?? "";
								return {
									iterator: (async function* () {
										yield { content: combined };
									})(),
									completion: Promise.resolve(estimateTokens(input)),
								};
							};

				const iterator = await queue.enqueueStream(runner, estimated, signal);

				let translationAggregate = "";
				let reasoningAggregate = "";
				let completedNormally = false;

				try {
					for await (const chunk of iterator) {
						signal?.throwIfAborted();
						const outChunk: TranslateStreamChunk = {};
						if (chunk.content) {
							translationAggregate += chunk.content;
							outChunk.content = chunk.content;
						}
						if (chunk.reasoning) {
							reasoningAggregate += chunk.reasoning;
							outChunk.reasoning = chunk.reasoning;
						}
						if (
							outChunk.content !== undefined ||
							outChunk.reasoning !== undefined
						) {
							yield outChunk;
						}
					}

					completedNormally = true;
				} finally {
					await iterator.return(undefined as never);
				}

				if (completedNormally) {
					await cache.set(cacheKey, {
						output: translationAggregate,
						reasoning: reasoningAggregate || undefined,
					});
				}
			})();
		},

		async clearCache() {
			await cache.clear();
		},

		queueStatus(modelId: string) {
			resolveService(modelId);
			return queueHub.subscribe(modelId);
		},
	};
};
