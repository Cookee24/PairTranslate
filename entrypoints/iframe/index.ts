import {
	type AudioIframeRequest,
	type AudioIframeResponse,
	IFRAME_AUDIO_CHANNEL,
} from "~/utils/audio-iframe";

const audio = new Audio();
audio.preload = "auto";

type ListenerDisposer = () => void;

let resolvePromise: (() => void) | null = null;
let rejectPromise: ((error: Error) => void) | null = null;
let removeMediaListeners: ListenerDisposer | null = null;

const resetAudioElement = () => {
	audio.pause();
	audio.currentTime = 0;
};

const clearPlaybackState = () => {
	removeMediaListeners?.();
	removeMediaListeners = null;
	resolvePromise = null;
	rejectPromise = null;
};

const settlePlayback = (type: "resolve" | "reject", error?: Error) => {
	const resolve = resolvePromise;
	const reject = rejectPromise;
	clearPlaybackState();
	resetAudioElement();
	if (type === "resolve" && resolve) {
		resolve();
	} else if (type === "reject" && reject) {
		reject(error ?? new Error("Audio playback failed."));
	}
};

const stopPlayback = () => {
	if (resolvePromise) {
		settlePlayback("resolve");
	} else {
		resetAudioElement();
	}
};

const createPlaybackPromise = (url: string): Promise<void> => {
	return new Promise<void>((resolve, reject) => {
		resolvePromise = resolve;
		rejectPromise = reject;

		const handleEnded = () => {
			settlePlayback("resolve");
		};

		const handleError = () => {
			const mediaError = audio.error;
			const err =
				mediaError instanceof MediaError
					? new Error(mediaError.message)
					: new Error("Audio playback failed.");
			settlePlayback("reject", err);
		};

		removeMediaListeners = () => {
			audio.removeEventListener("ended", handleEnded);
			audio.removeEventListener("error", handleError);
		};

		audio.addEventListener("ended", handleEnded);
		audio.addEventListener("error", handleError);

		audio.src = url;
		audio.load();
		const playPromise = audio.play();
		if (playPromise && typeof playPromise.catch === "function") {
			playPromise.catch((error) => {
				const err =
					error instanceof Error
						? error
						: new Error("Audio playback could not start.");
				settlePlayback("reject", err);
			});
		}
	});
};

const reply = (
	source: MessageEventSource,
	origin: string,
	payload: AudioIframeResponse,
) => {
	const targetOrigin = origin && origin !== "null" ? origin : "*";
	(source as Window).postMessage(payload, targetOrigin);
};

window.addEventListener("message", (event) => {
	const data = event.data as Partial<AudioIframeRequest> | null;
	if (
		!data ||
		typeof data !== "object" ||
		data.channel !== IFRAME_AUDIO_CHANNEL ||
		typeof data.id !== "string"
	) {
		return;
	}
	if (event.source !== window.parent || !event.source) {
		return;
	}

	const { id } = data;
	const source = event.source;
	const origin = event.origin;

	if (data.type === "stop") {
		stopPlayback();
		reply(source, origin, { channel: IFRAME_AUDIO_CHANNEL, id, ok: true });
		return;
	}

	if (data.type === "play") {
		const url = data.url;
		if (!url) {
			reply(source, origin, {
				channel: IFRAME_AUDIO_CHANNEL,
				id,
				ok: false,
				error: "Audio source is required.",
			});
			return;
		}
		stopPlayback();
		createPlaybackPromise(url)
			.then(() => {
				reply(source, origin, { channel: IFRAME_AUDIO_CHANNEL, id, ok: true });
			})
			.catch((error) => {
				reply(source, origin, {
					channel: IFRAME_AUDIO_CHANNEL,
					id,
					ok: false,
					error:
						error instanceof Error ? error.message : "Audio playback failed.",
				});
			});
	}
});
