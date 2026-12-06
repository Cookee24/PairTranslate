import { createTokenBucket } from "~/utils/flow-control/token-bucket";
import type { StreamChunk } from "~/utils/llm";
import type { TranslateQueueStatus } from "~/utils/types";

export type QueueLimits = {
	requestConcurrency: number;
	tokensPerMinute: number;
};

export type UnaryResult<T> = {
	value: T;
	completionTokens: number;
};

type StreamHandle = {
	iterator: AsyncGenerator<StreamChunk>;
	completion: Promise<number>;
};

export type UnaryRunner<T> = () => Promise<UnaryResult<T>>;
export type StreamRunner = () => Promise<StreamHandle>;

type PendingTask =
	| {
			kind: "unary";
			estimatedTokens: number;
			signal?: AbortSignal;
			cleanupAbort?: () => void;
			run: UnaryRunner<unknown>;
			resolve: (value: unknown) => void;
			reject: (reason: unknown) => void;
	  }
	| {
			kind: "stream";
			estimatedTokens: number;
			signal?: AbortSignal;
			cleanupAbort?: () => void;
			run: StreamRunner;
			onReady: (iterator: AsyncGenerator<StreamChunk>) => void;
			reject: (reason: unknown) => void;
	  };

export type ModelQueue = {
	updateLimits(next: QueueLimits): void;
	status(): TranslateQueueStatus;
	enqueueUnary<T>(
		runner: UnaryRunner<T>,
		estimatedTokens: number,
		signal?: AbortSignal,
	): Promise<T>;
	enqueueStream(
		runner: StreamRunner,
		estimatedTokens: number,
		signal?: AbortSignal,
	): Promise<AsyncGenerator<StreamChunk>>;
};

const createAbortError = () => new DOMException("Aborted", "AbortError");

export const createModelQueue = (
	modelId: string,
	limits: QueueLimits,
	notify: (status: TranslateQueueStatus) => void,
): ModelQueue => {
	const bucket = createTokenBucket(limits.tokensPerMinute);
	const pending: PendingTask[] = [];
	let running = 0;
	let currentLimits = limits;
	let tokenTimer: ReturnType<typeof setTimeout> | undefined;

	const status = (): TranslateQueueStatus => ({
		modelId,
		queued: pending.length,
		running,
		tokensAvailable: Math.floor(bucket.available()),
		tokensPerMinute: currentLimits.tokensPerMinute,
		requestConcurrency: currentLimits.requestConcurrency,
	});

	const emit = () => {
		notify(status());
	};

	const finish = (additionalTokens: number) => {
		running = Math.max(0, running - 1);
		if (additionalTokens > 0) {
			bucket.forceConsume(additionalTokens);
		}
		emit();
		process();
	};

	const waitForTokens = (tokens: number) => {
		const delay = bucket.msUntil(tokens);
		if (tokenTimer || delay <= 0) return;
		tokenTimer = setTimeout(
			() => {
				tokenTimer = undefined;
				process();
			},
			Math.min(delay, 5000),
		);
	};

	const process = () => {
		while (pending.length > 0) {
			const head = pending[0];
			if (!head) return;
			if (head.signal?.aborted) {
				pending.shift();
				head.cleanupAbort?.();
				head.reject(createAbortError());
				emit();
				continue;
			}
			if (running >= currentLimits.requestConcurrency) return;
			if (!bucket.consume(head.estimatedTokens)) {
				waitForTokens(head.estimatedTokens);
				return;
			}

			pending.shift();
			head.cleanupAbort?.();
			const task = head;
			running += 1;
			emit();

			if (task.kind === "unary") {
				task
					.run()
					.then((result) => {
						task.resolve(result.value);
						const extra = Math.max(
							0,
							(result.completionTokens ?? task.estimatedTokens) -
								task.estimatedTokens,
						);
						finish(extra);
					})
					.catch((error) => {
						task.reject(error);
						finish(0);
					});
			} else {
				task
					.run()
					.then(({ iterator, completion }) => {
						task.onReady(iterator);
						completion
							.then((tokens) => {
								const extra = Math.max(
									0,
									(tokens ?? task.estimatedTokens) - task.estimatedTokens,
								);
								finish(extra);
							})
							.catch((error) => {
								task.reject(error);
								finish(0);
							});
					})
					.catch((error) => {
						task.reject(error);
						finish(0);
					});
			}
		}
	};

	const enqueueTask = <T extends PendingTask, R>(
		signal: AbortSignal | undefined,
		buildTask: (
			resolve: (value: R) => void,
			reject: (reason: unknown) => void,
		) => T,
	): Promise<R> => {
		if (signal?.aborted) {
			return Promise.reject(createAbortError());
		}
		return new Promise<R>((resolve, reject) => {
			const task = buildTask(resolve, reject);
			if (signal) {
				const onAbort = () => {
					const idx = pending.indexOf(task);
					if (idx !== -1) {
						pending.splice(idx, 1);
						emit();
						reject(createAbortError());
					}
				};
				signal.addEventListener("abort", onAbort, { once: true });
				task.cleanupAbort = () => signal.removeEventListener("abort", onAbort);
			}
			pending.push(task);
			emit();
			process();
		});
	};

	return {
		updateLimits(next) {
			currentLimits = next;
			bucket.update(next.tokensPerMinute);
			emit();
			process();
		},
		status,
		enqueueUnary(runner, estimatedTokens, signal) {
			return enqueueTask(signal, (resolve, reject) => ({
				kind: "unary",
				estimatedTokens,
				signal,
				run: runner as UnaryRunner<unknown>,
				resolve: resolve as (value: unknown) => void,
				reject,
			}));
		},
		enqueueStream(runner, estimatedTokens, signal) {
			return enqueueTask(signal, (resolve, reject) => ({
				kind: "stream",
				estimatedTokens,
				signal,
				run: runner,
				onReady: resolve,
				reject,
			}));
		},
	};
};
