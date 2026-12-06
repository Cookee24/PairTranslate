import { beforeAll, describe, expect, mock, test } from "bun:test";
import { createRoot, createSignal, flush } from "solid-js";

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

let createTranslation: typeof import("./translation").createTranslation;
let createBatchTranslation: typeof import("./translation").createBatchTranslation;

beforeAll(async () => {
	({ createTranslation, createBatchTranslation } = await import(
		"./translation"
	));
});

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe("hooks/translation", () => {
	test("streams chunks and reasoning, resets on input change, and aborts previous stream", async () => {
		const abortedSignals: AbortSignal[] = [];

		const client = {
			unary: async () => ({ output: "" }),
			async *stream(
				_ctx: unknown,
				opts: { cleanCache?: boolean },
				text: unknown,
				signal?: AbortSignal,
			) {
				if (signal) abortedSignals.push(signal);
				yield { reasoning: `plan(${String(text)}):` };
				await tick(10);
				if (signal?.aborted) return;
				yield { content: opts.cleanCache ? `RETRY:${text}` : `OUT:${text}` };
			},
		};

		let setText!: (v: string) => void;
		let state!: ReturnType<typeof createTranslation<"translate">>;

		const dispose = createRoot((d) => {
			const [text, _setText] = createSignal("hello");
			setText = _setText;
			state = createTranslation(text, {
				stream: true,
				promptId: "translate",
				modelId: () => "m1",
				srcLang: () => "en",
				dstLang: () => "zh-CN",
				client,
			});
			return d;
		});

		flush();
		await tick(2);
		flush();

		expect(state.reasoning()).toBe("plan(hello):");
		expect(state.reasoningStreaming()).toBe(true);

		await tick(25);
		flush();

		expect(state.status()).toBe("done");
		expect(state.reasoningStreaming()).toBe(false);
		expect(state.data()).toBe("OUT:hello");
		expect(state.reasoning()).toBe("plan(hello):");
		expect(state.len()).toBe("plan(hello):".length + "OUT:hello".length);

		// Retry sends cleanCache=true
		state.retry();
		flush();
		await tick(25);
		flush();
		expect(state.data()).toBe("RETRY:hello");

		// Changing text mid-flight aborts previous request
		setText("first");
		flush();
		setText("second");
		flush();
		await tick(25);
		flush();

		expect(abortedSignals.some((s) => s.aborted)).toBe(true);
		expect(state.data()).toBe("OUT:second");

		dispose();
	});

	test("reports missing model error without calling client", () => {
		let clientCalled = false;
		let state!: ReturnType<typeof createTranslation<"translate">>;

		const dispose = createRoot((d) => {
			state = createTranslation(() => "hello", {
				stream: false,
				promptId: "translate",
				modelId: () => undefined,
				srcLang: () => "auto",
				dstLang: () => "en",
				client: {
					unary: async () => {
						clientCalled = true;
						return { output: "" };
					},
					async *stream() {},
				},
			});
			return d;
		});

		flush();
		expect(clientCalled).toBe(false);
		expect(state.status()).toBe("error");
		expect(state.error()?.message).toBe("errors.translationModelRequired");

		dispose();
	});

	test("batch translation handles sparse errors and per-item retry", async () => {
		let callCount = 0;
		const client = {
			unary: async (_ctx: unknown, _opts: unknown, text: unknown) => {
				callCount++;
				if (Array.isArray(text) && text.length > 1) {
					return { output: ["ONE", undefined, "THREE"] };
				}
				const item = Array.isArray(text) ? text[0] : text;
				return { output: [`FIXED:${String(item)}`] };
			},
		};

		let batch!: ReturnType<typeof createBatchTranslation<"batchTranslate">>;
		const dispose = createRoot((d) => {
			batch = createBatchTranslation(() => ["one", "two", "three"], {
				promptId: "batchTranslate",
				modelId: () => "m1",
				srcLang: () => "en",
				dstLang: () => "ja",
				client,
			});
			return d;
		});

		flush();
		await tick(10);
		flush();

		expect(callCount).toBe(1);
		expect(batch.entries[0]?.status).toBe("done");
		expect(batch.entries[0]?.text).toBe("ONE");
		expect(batch.entries[1]?.status).toBe("error");
		expect(batch.entries[2]?.status).toBe("done");
		expect(batch.entries[2]?.text).toBe("THREE");

		batch.retry(1);
		flush();
		await tick(10);
		flush();

		expect(callCount).toBe(2);
		expect(batch.entries[1]?.status).toBe("done");
		expect(batch.entries[1]?.text).toBe("FIXED:two");

		dispose();
	});

	test("does not re-fetch when params recompute with structurally equal values", async () => {
		let callCount = 0;
		const client = {
			unary: async () => {
				callCount++;
				return { output: "OK" };
			},
			async *stream() {},
		};

		let setTick!: (n: number) => void;
		let state!: ReturnType<typeof createTranslation<"translate">>;

		const dispose = createRoot((d) => {
			const [tickCount, _setTick] = createSignal(0);
			setTick = _setTick;
			state = createTranslation(() => "hello", {
				stream: false,
				promptId: "translate",
				modelId: () => "m1",
				srcLang: () => "en",
				dstLang: () => "zh-CN",
				ctx: () => {
					tickCount();
					return { page: { domain: "example.com", title: "Title" } };
				},
				client,
			});
			return d;
		});

		flush();
		await tick(10);
		flush();
		expect(callCount).toBe(1);
		expect(state.data()).toBe("OK");

		setTick(1);
		flush();
		await tick(10);
		flush();
		expect(callCount).toBe(1);

		dispose();
	});
});
