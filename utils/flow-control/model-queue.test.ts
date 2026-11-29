import { expect, spyOn, test } from "bun:test";
import type { UnaryResult } from "./model-queue";
import { createModelQueue } from "./model-queue";

const createLimits = () => ({
	requestConcurrency: 1,
	tokensPerMinute: 1000,
	maxBatchSize: 10,
});

test("runs unary tasks sequentially when concurrency is one", async () => {
	const queue = createModelQueue("model", createLimits(), () => {});
	let releaseFirst: (() => void) | undefined;
	let firstDone = false;

	const first = queue.enqueueUnary(async (): Promise<UnaryResult<string>> => {
		return await new Promise((resolve) => {
			releaseFirst = () => {
				firstDone = true;
				resolve({ value: "first", completionTokens: 0 });
			};
		});
	}, 10);

	const second = queue.enqueueUnary(async (): Promise<UnaryResult<string>> => {
		if (!firstDone) {
			throw new Error("Second task started before first completed");
		}
		return { value: "second", completionTokens: 0 };
	}, 10);

	expect(releaseFirst).toBeDefined();
	releaseFirst?.();

	const firstValue = await first;
	expect(firstValue).toBe("first");
	const secondValue = await second;
	expect(secondValue).toBe("second");
});

test("handles stream tasks and completes after iterator finishes", async () => {
	const queue = createModelQueue("model", createLimits(), () => {});
	const iterator = await queue.enqueueStream(async () => {
		async function* chunks() {
			yield { content: "a" };
			yield { content: "b" };
		}
		return { iterator: chunks(), completion: Promise.resolve(2) };
	}, 10);

	const first = await iterator.next();
	expect(first).toEqual({ value: { content: "a" }, done: false });
	const second = await iterator.next();
	expect(second).toEqual({ value: { content: "b" }, done: false });
	const end = await iterator.next();
	expect(end.done).toBe(true);
});

test("wakes up when tokens refill between the failed take and the wait check", async () => {
	// Every clock read moves time 400 ms on: at 1000 tokens/min that refills
	// about 6.7 tokens, enough to make `msUntil` report 0 right after
	// `consume` failed. The queue must still come back to the task.
	let now = 0;
	const clock = spyOn(Date, "now").mockImplementation(() => {
		now += 400;
		return now;
	});
	try {
		const queue = createModelQueue("model", createLimits(), () => {});
		let releaseFirst: (() => void) | undefined;
		const first = queue.enqueueUnary(
			() =>
				new Promise<UnaryResult<string>>((resolve) => {
					// Reports far more tokens than estimated: the bucket runs dry.
					releaseFirst = () =>
						resolve({ value: "first", completionTokens: 1000 });
				}),
			10,
		);
		const second = queue.enqueueUnary(
			async (): Promise<UnaryResult<string>> => ({
				value: "second",
				completionTokens: 0,
			}),
			25,
		);
		releaseFirst?.();
		expect(await first).toBe("first");
		const timeout = new Promise((resolve) =>
			setTimeout(() => resolve("stalled"), 500),
		);
		expect(await Promise.race([second, timeout])).toBe("second");
	} finally {
		clock.mockRestore();
	}
});
