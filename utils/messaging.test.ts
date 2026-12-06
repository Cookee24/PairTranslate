import { beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { TranslateErrorType } from "~/utils/errors";
import type { PortRequest, PortResponse, RuntimeRequest } from "./messaging";

type MockPort = {
	name: string;
	posted: unknown[];
	disconnected: boolean;
	postMessage: (msg: unknown) => void;
	disconnect: () => void;
	onMessage: { addListener: (cb: (msg: unknown) => void) => void };
	onDisconnect: { addListener: (cb: () => void) => void };
	emitMessage: (msg: PortResponse) => void;
	emitDisconnect: (errorMessage?: string) => void;
};

let sendMessageHandler: (msg: RuntimeRequest) => Promise<unknown> =
	async () => ({
		ok: true,
		data: undefined,
	});
let connectHandler: (port: MockPort) => void = () => {};
let lastError: { message: string } | undefined;

const createMockPort = (name: string): MockPort => {
	const messageListeners: Array<(msg: unknown) => void> = [];
	const disconnectListeners: Array<() => void> = [];
	const port: MockPort = {
		name,
		posted: [],
		disconnected: false,
		postMessage(msg) {
			port.posted.push(msg);
		},
		disconnect() {
			port.disconnected = true;
		},
		onMessage: {
			addListener(cb) {
				messageListeners.push(cb);
			},
		},
		onDisconnect: {
			addListener(cb) {
				disconnectListeners.push(cb);
			},
		},
		emitMessage(msg) {
			for (const cb of messageListeners) cb(msg);
		},
		emitDisconnect(errorMessage) {
			lastError = errorMessage ? { message: errorMessage } : undefined;
			for (const cb of disconnectListeners) cb();
			lastError = undefined;
		},
	};
	return port;
};

mock.module("wxt/browser", () => ({
	browser: {
		runtime: {
			get lastError() {
				return lastError;
			},
			sendMessage: (msg: RuntimeRequest) => sendMessageHandler(msg),
			connect: ({ name }: { name: string }) => {
				const port = createMockPort(name);
				connectHandler(port);
				return port;
			},
		},
	},
}));

let messaging: typeof import("./messaging");

beforeAll(async () => {
	messaging = await import("./messaging");
});

beforeEach(() => {
	lastError = undefined;
	sendMessageHandler = async () => ({ ok: true, data: undefined });
	connectHandler = () => {};
});

describe("utils/messaging", () => {
	test("stateless runtime requests return data and propagate errors", async () => {
		sendMessageHandler = async (req) => {
			if (req.type === "matchParser") {
				expect(req.domain).toBe("github.com");
				return { ok: true, data: 0 };
			}
			if (req.type === "lookupDictionary") {
				return { ok: false, error: { message: "Dictionary failed" } };
			}
			return { ok: true, data: undefined };
		};

		await expect(messaging.clearTranslateCache()).resolves.toBeUndefined();
		await expect(messaging.matchParser("github.com")).resolves.toBe(0);
		await expect(messaging.lookupDictionary("hello")).rejects.toEqual({
			message: "Dictionary failed",
		});
	});

	test("translateUnary resolves result, forwards errors, and disconnects on abort", async () => {
		let activePort!: MockPort;
		connectHandler = (port) => {
			activePort = port;
			queueMicrotask(() => {
				port.emitMessage({ type: "end", data: { output: "你好" } });
			});
		};

		const res = await messaging.translateUnary(
			{},
			{
				modelId: "m1",
				promptId: "translate",
				srcLang: "en",
				dstLang: "zh-CN",
			},
			"hello",
		);
		expect(res).toEqual({ output: "你好" });
		expect((activePort.posted[0] as PortRequest).op).toBe("unary");
		expect(activePort.disconnected).toBe(true);

		// Abort mid-flight disconnects port and rejects
		const controller = new AbortController();
		connectHandler = (port) => {
			activePort = port;
		};
		const pending = messaging.translateUnary(
			{},
			{
				modelId: "m1",
				promptId: "translate",
				srcLang: "en",
				dstLang: "zh-CN",
			},
			"hello",
			controller.signal,
		);
		controller.abort(new DOMException("Cancelled", "AbortError"));
		await expect(pending).rejects.toMatchObject({ name: "AbortError" });
		expect(activePort.disconnected).toBe(true);
	});

	test("translateStream yields chunks and disconnects immediately on early return", async () => {
		let activePort!: MockPort;
		connectHandler = (port) => {
			activePort = port;
			queueMicrotask(() => {
				port.emitMessage({ type: "chunk", data: { content: "part1" } });
				port.emitMessage({ type: "chunk", data: { content: "part2" } });
				port.emitMessage({ type: "end" });
			});
		};

		const chunks: string[] = [];
		for await (const chunk of messaging.translateStream(
			{},
			{
				modelId: "m1",
				promptId: "translate",
				srcLang: "en",
				dstLang: "zh-CN",
			},
			"hello",
		)) {
			if (chunk.content) chunks.push(chunk.content);
		}
		expect(chunks).toEqual(["part1", "part2"]);
		expect(activePort.disconnected).toBe(true);

		// Early return() while waiting for next status disconnects immediately
		connectHandler = (port) => {
			activePort = port;
			queueMicrotask(() => {
				port.emitMessage({
					type: "chunk",
					data: {
						modelId: "m1",
						queued: 1,
						running: 1,
						tokensAvailable: 100,
						tokensPerMinute: 1000,
						requestConcurrency: 2,
					},
				});
			});
		};
		const sub = messaging.subscribeQueueStatus("m1");
		const first = await sub.next();
		expect(first.done).toBe(false);
		expect(first.value?.queued).toBe(1);

		const pendingNext = sub.next();
		await sub.return(undefined);
		expect(activePort.disconnected).toBe(true);
		expect((await pendingNext).done).toBe(true);
	});

	test("serializeError preserves TranslateError and converts Error instances", () => {
		const tErr = {
			type: TranslateErrorType.QUOTA_EXCEEDED,
			message: "Rate limit",
			code: "429",
		};
		expect(messaging.serializeError(tErr)).toEqual(tErr);
		expect(messaging.serializeError(new Error("Boom"))).toEqual({
			message: "Boom",
			name: "Error",
		});
	});
});
