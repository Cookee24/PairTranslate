import { getOwner, onCleanup } from "solid-js";

export function createIdleDebounce(fn: () => void, delay = 200): () => void {
	let timeoutId: ReturnType<typeof setTimeout> | null = null;
	let idleId: number | null = null;
	let rafId: number | null = null;

	timeoutId = setTimeout(() => {
		if (typeof requestIdleCallback !== "undefined") {
			idleId = requestIdleCallback(
				() => {
					rafId = requestAnimationFrame(fn);
				},
				{ timeout: delay },
			);
		} else {
			rafId = requestAnimationFrame(fn);
		}
	}, delay);

	const cancel = () => {
		if (timeoutId) clearTimeout(timeoutId);
		if (idleId && typeof cancelIdleCallback !== "undefined") {
			cancelIdleCallback(idleId);
		}
		if (rafId) cancelAnimationFrame(rafId);

		timeoutId = null;
		idleId = null;
		rafId = null;
	};

	if (getOwner()) {
		onCleanup(cancel);
	}

	return cancel;
}

export function createRequestAnimationFrame(fn: () => void): () => void {
	const rafId = requestAnimationFrame(fn);
	const cancel = () => cancelAnimationFrame(rafId);

	if (getOwner()) {
		onCleanup(cancel);
	}

	return cancel;
}
