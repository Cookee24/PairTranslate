import { beforeAll, describe, expect, mock, test } from "bun:test";
import { createQueueHub } from "~/utils/async/queue-hub";
import { TranslateErrorType } from "~/utils/errors";
import type { ChatRequest, ChatResponse, LLMClient } from "~/utils/llm";
import { LLMError, LLMErrorType } from "~/utils/llm";
import type { SettingsSchema } from "~/utils/settings";
import type { TranslationResult } from "~/utils/translate";
import type {
	CachedEntry,
	TranslateCacheStorage,
	TranslateDeps,
} from "./types";

mock.module("#imports", () => ({
	browser: {
		i18n: { getUILanguage: () => "en-US", getMessage: (key: string) => key },
		storage: {
			local: { get: async () => ({}), set: async () => {} },
			onChanged: { addListener: () => {}, removeListener: () => {} },
		},
	},
}));

mock.module("~/utils/i18n", () => ({
	t: (key: string) => key,
}));

let buildTranslateService: typeof import("./service").buildTranslateService;
let generateDefaultSettings: typeof import("~/utils/settings/default").generateDefaultSettings;

beforeAll(async () => {
	({ buildTranslateService } = await import("./service"));
	({ generateDefaultSettings } = await import("~/utils/settings/default"));
});

const keyToHex = (buf: ArrayBuffer): string => Buffer.from(buf).toString("hex");

const createMemoryCache = () => {
	const map = new Map<string, CachedEntry>();
	const storage: TranslateCacheStorage = {
		async get(key) {
			return map.get(keyToHex(key));
		},
		async set(key, value) {
			map.set(keyToHex(key), value);
		},
		async del(key) {
			map.delete(keyToHex(key));
		},
		async clear() {
			map.clear();
		},
		async resize() {},
	};
	return { storage, map };
};

const createHarness = (overrides?: {
	llmClient?: Partial<LLMClient>;
	runTraditional?: TranslateDeps["runTraditional"];
}) => {
	const settings: SettingsSchema = generateDefaultSettings();
	settings.services = {
		"llm-1": {
			name: "OpenAI",
			type: "llm",
			apiSpec: "openai",
			model: "gpt-4o-mini",
			apiKey: "sk-test",
		},
		"trad-1": {
			name: "Google",
			type: "traditional",
			apiSpec: "google",
			apiKey: "g-key",
		},
	};
	settings.queue.tokensPerMinute = 10000;
	settings.queue.requestConcurrency = 2;

	let settingsListener: ((next: SettingsSchema) => void) | undefined;
	const { storage, map } = createMemoryCache();
	const queueHub = createQueueHub((modelId) => ({
		requestConcurrency:
			settings.services[modelId]?.queue?.requestConcurrency ??
			settings.queue.requestConcurrency,
		tokensPerMinute:
			settings.services[modelId]?.queue?.tokensPerMinute ??
			settings.queue.tokensPerMinute,
	}));

	let llmCalls = 0;
	let tradCalls = 0;

	const wrapChat = (
		fn: (req: ChatRequest) => Promise<ChatResponse<string>>,
	): LLMClient["chat"] => fn as unknown as LLMClient["chat"];

	const defaultLlmClient: LLMClient = {
		listModels: async () => [],
		chat: wrapChat(async (req) => {
			llmCalls += 1;
			const userMsg =
				req.messages.find((m) => m.role === "user")?.content ?? "";
			return {
				output: userMsg,
				content: userMsg,
				usage: { promptTokens: 5, completionTokens: 5, totalTokens: 10 },
			};
		}),
		async *chatStream(req) {
			llmCalls += 1;
			const userMsg =
				req.messages.find((m) => m.role === "user")?.content ?? "";
			yield { content: userMsg };
			return {
				usage: { promptTokens: 5, completionTokens: 5, totalTokens: 10 },
			};
		},
		...overrides?.llmClient,
	};

	const deps: TranslateDeps = {
		getSettings: async () => settings,
		listenSettings: (cb) => {
			settingsListener = cb;
		},
		createCache: () => storage,
		createQueueHub: () => queueHub,
		createLLMClient: () => defaultLlmClient,
		runTraditional:
			overrides?.runTraditional ??
			(async (_svc, _cfg, params): Promise<TranslationResult> => {
				tradCalls += 1;
				return {
					translatedText: params.text.map((t) => `[T] ${t}`),
				};
			}),
	};

	return {
		settings,
		cacheMap: map,
		queueHub,
		get llmCalls() {
			return llmCalls;
		},
		get tradCalls() {
			return tradCalls;
		},
		emitSettings(next: SettingsSchema) {
			settingsListener?.(next);
		},
		build: () => buildTranslateService(deps),
	};
};

describe("buildTranslateService", () => {
	test("checks cache before enqueueing so cache hits consume zero queue tokens", async () => {
		const h = createHarness({
			llmClient: {
				chat: (async () => ({
					output: "你好",
					content: "你好",
					usage: { promptTokens: 10, completionTokens: 10, totalTokens: 20 },
				})) as unknown as LLMClient["chat"],
			},
		});
		const svc = await h.build();

		const opts = {
			modelId: "llm-1",
			promptId: "translate" as const,
			srcLang: "en",
			dstLang: "zh-CN",
		};

		const first = await svc.unary({}, opts, "hello");
		expect(first).toEqual({ output: "你好", reasoning: undefined });
		const tokensAfterFirst = h.queueHub.queue("llm-1").status().tokensAvailable;

		const second = await svc.unary({}, opts, "hello");
		expect(second).toEqual({ output: "你好", reasoning: undefined });
		const tokensAfterSecond = h.queueHub
			.queue("llm-1")
			.status().tokensAvailable;

		expect(tokensAfterSecond).toBe(tokensAfterFirst);
	});

	test("isolates unary and stream cache entries for explain without format collision", async () => {
		const explainPayload = {
			context_explanation: "Ctx [ref](https://example.com/ref)",
			text_explanation: "Text explanation",
			examples: [{ text: "ex", translation: "例" }],
		};
		const explainJson = JSON.stringify(explainPayload);

		const h = createHarness({
			llmClient: {
				chat: (async () => ({
					output: explainJson,
					content: explainJson,
				})) as unknown as LLMClient["chat"],
				async *chatStream() {
					yield { content: explainJson };
					return {};
				},
			},
		});
		const svc = await h.build();

		const opts = {
			modelId: "llm-1",
			promptId: "explain" as const,
			srcLang: "en",
			dstLang: "zh-CN",
		};
		const input = "Check [ref](https://example.com/ref)";

		// Stream first -> caches string in stream namespace
		const chunks: string[] = [];
		for await (const c of svc.stream({}, opts, input)) {
			if (c.content) chunks.push(c.content);
		}
		expect(chunks.join("")).toBe(explainJson);

		// Unary next -> must NOT receive raw string from stream cache; returns parsed ExplainOutput
		const unaryRes = await svc.unary({}, opts, input);
		expect(unaryRes.output).toEqual(explainPayload);
	});

	test("thinCache batch and single-item retry [targetText] share consistent cache entries", async () => {
		let batchCall = 0;
		const h = createHarness({
			llmClient: {
				chat: (async (req: ChatRequest) => {
					batchCall += 1;
					const user =
						req.messages.find((m) => m.role === "user")?.content ?? "";
					if (batchCall === 1) {
						// Missing index 1 on first call
						return {
							output: "==== 0\n\n第一段\n\n==== 2\n\n第三段",
							content: "==== 0\n\n第一段\n\n==== 2\n\n第三段",
						};
					}
					expect(user).toContain("two");
					return {
						output: "==== 0\n\n第二段",
						content: "==== 0\n\n第二段",
					};
				}) as unknown as LLMClient["chat"],
			},
		});
		const svc = await h.build();
		const opts = {
			modelId: "llm-1",
			promptId: "batchTranslate" as const,
			thinCache: true,
			srcLang: "en",
			dstLang: "zh-CN",
		};

		const first = await svc.unary({}, opts, ["one", "two", "three"]);
		expect(first.output).toEqual(["第一段", undefined, "第三段"]);

		// Retry single missing item via `[targetText]` with cleanCache+thinCache
		const retrySingle = await svc.unary({}, { ...opts, cleanCache: true }, [
			"two",
		]);
		expect(retrySingle.output).toEqual(["第二段"]);

		// Subsequent full batch hits cache for ALL 3 entries (no extra LLM calls)
		const cachedBatch = await svc.unary({}, opts, ["one", "two", "three"]);
		expect(cachedBatch.output).toEqual(["第一段", "第二段", "第三段"]);
		expect(batchCall).toBe(2);
	});

	test("traditional service returns string for string prompts, string[] for batch, and rejects structured prompts", async () => {
		const h = createHarness();
		const svc = await h.build();

		const single = await svc.unary(
			{},
			{
				modelId: "trad-1",
				promptId: "translate",
				srcLang: "en",
				dstLang: "zh-CN",
			},
			"See [Docs](https://example.com/docs)",
		);
		expect(single.output).toBe("[T] See [Docs](https://example.com/docs)");

		const batch = await svc.unary(
			{},
			{
				modelId: "trad-1",
				promptId: "batchTranslate",
				srcLang: "en",
				dstLang: "zh-CN",
			},
			["hello", "world"],
		);
		expect(batch.output).toEqual(["[T] hello", "[T] world"]);

		await expect(
			svc.unary(
				{},
				{
					modelId: "trad-1",
					promptId: "explain",
					srcLang: "en",
					dstLang: "zh-CN",
				},
				"hello",
			),
		).rejects.toMatchObject({
			type: TranslateErrorType.UNSUPPORTED_OPERATION,
		});
	});

	test("converts LLMError in stream and releases ModelQueue running slot on early consumer break", async () => {
		const h = createHarness({
			llmClient: {
				async *chatStream() {
					yield { content: "part1" };
					yield { content: "part2" };
					return {
						usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
					};
				},
			},
		});
		const svc = await h.build();
		const opts = {
			modelId: "llm-1",
			promptId: "translate" as const,
			srcLang: "en",
			dstLang: "zh-CN",
		};

		const iter = svc.stream({}, opts, "hello");
		const first = await iter.next();
		expect(first.value).toEqual({ content: "part1" });
		// Consumer breaks early without abort signal
		await iter.return(undefined);

		// Running counter must return to 0 and not leak
		expect(h.queueHub.queue("llm-1").status().running).toBe(0);

		const errHarness = createHarness({
			llmClient: {
				async *chatStream() {
					yield { content: "ok" };
					throw new LLMError(
						LLMErrorType.RATE_LIMIT_ERROR,
						"429 rate limited",
						"openai",
					);
				},
			},
		});
		const errSvc = await errHarness.build();
		const consume = async () => {
			for await (const _ of errSvc.stream({}, opts, "hello")) {
				// drain
			}
		};
		await expect(consume()).rejects.toMatchObject({
			type: TranslateErrorType.QUOTA_EXCEEDED,
		});
		expect(errHarness.queueHub.queue("llm-1").status().running).toBe(0);
	});
});
