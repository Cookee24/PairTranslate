import { browser } from "wxt/browser";
import { DATA_IFRAME } from "./constants";

export const IFRAME_AUDIO_CHANNEL = "pair-translate:iframe-audio";

export type AudioIframeRequest =
	| {
			channel: typeof IFRAME_AUDIO_CHANNEL;
			id: string;
			type: "play";
			url: string;
	  }
	| { channel: typeof IFRAME_AUDIO_CHANNEL; id: string; type: "stop" };

export type AudioIframeResponse =
	| { channel: typeof IFRAME_AUDIO_CHANNEL; id: string; ok: true }
	| {
			channel: typeof IFRAME_AUDIO_CHANNEL;
			id: string;
			ok: false;
			error: string;
	  };

let iframePromise: Promise<HTMLIFrameElement> | null = null;
let listenerAttached = false;
const pendingRequests = new Map<
	string,
	{ resolve: () => void; reject: (error: Error) => void }
>();

const ensureMessageListener = () => {
	if (listenerAttached || typeof window === "undefined") return;
	listenerAttached = true;

	window.addEventListener("message", (event) => {
		const raw = event.data as Record<string, unknown> | null;
		if (
			!raw ||
			typeof raw !== "object" ||
			raw.channel !== IFRAME_AUDIO_CHANNEL ||
			typeof raw.id !== "string"
		) {
			return;
		}
		const data = raw as AudioIframeResponse;
		const pending = pendingRequests.get(data.id);
		if (!pending) return;
		pendingRequests.delete(data.id);

		if (data.ok) {
			pending.resolve();
		} else {
			pending.reject(new Error(data.error || "Audio playback failed."));
		}
	});
};

const ensureIframe = (): Promise<HTMLIFrameElement> => {
	if (iframePromise) return iframePromise;
	if (typeof document === "undefined") {
		return Promise.reject(
			new Error("Audio iframe requires a DOM environment."),
		);
	}

	const src = browser.runtime.getURL("/iframe.html");
	const iframe = document.createElement("iframe");
	iframe.src = src;
	iframe.setAttribute("aria-hidden", "true");
	iframe.setAttribute("tabindex", "-1");
	iframe.setAttribute(DATA_IFRAME, src);
	iframe.setAttribute("allow", "autoplay");
	Object.assign(iframe.style, {
		position: "fixed",
		width: "0px",
		height: "0px",
		opacity: "0",
		pointerEvents: "none",
		border: "0",
	});

	const mountTarget = document.body ?? document.documentElement;
	if (!mountTarget) {
		return Promise.reject(
			new Error("Unable to mount audio iframe: no document element."),
		);
	}
	mountTarget.appendChild(iframe);

	iframePromise = new Promise<HTMLIFrameElement>((resolve, reject) => {
		const cleanup = () => {
			iframe.removeEventListener("load", onLoad);
			iframe.removeEventListener("error", onError);
		};
		const onLoad = () => {
			cleanup();
			resolve(iframe);
		};
		const onError = () => {
			cleanup();
			iframe.remove();
			iframePromise = null;
			reject(new Error(`Failed to load audio iframe at ${src}`));
		};
		iframe.addEventListener("load", onLoad, { once: true });
		iframe.addEventListener("error", onError, { once: true });
	});

	return iframePromise;
};

const postAudioCommand = async (
	command: { type: "play"; url: string } | { type: "stop" },
): Promise<void> => {
	ensureMessageListener();
	const iframe = await ensureIframe();
	const contentWindow = iframe.contentWindow;
	if (!contentWindow) {
		throw new Error("Audio iframe contentWindow is not available.");
	}

	const id = crypto.randomUUID();
	const targetOrigin = new URL(iframe.src).origin;

	return new Promise<void>((resolve, reject) => {
		pendingRequests.set(id, { resolve, reject });
		try {
			const payload: AudioIframeRequest = {
				channel: IFRAME_AUDIO_CHANNEL,
				id,
				...command,
			};
			contentWindow.postMessage(payload, targetOrigin);
		} catch (error) {
			pendingRequests.delete(id);
			reject(error instanceof Error ? error : new Error(String(error)));
		}
	});
};

export const playAudio = (url: string): Promise<void> =>
	postAudioCommand({ type: "play", url });

export const stopAudio = (): Promise<void> =>
	postAudioCommand({ type: "stop" });
