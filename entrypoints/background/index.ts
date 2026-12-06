import { browser, defineBackground } from "#imports";
import { OPEN_TRANSLATOR_POPUP_COMMAND } from "@/utils/constants";
import { cleanupDomainTimers } from "~/utils/domain-timers";
import {
	type PortRequest,
	type PortResponse,
	type RuntimeRequest,
	type RuntimeResponse,
	serializeError,
	TRANSLATE_PORT_NAME,
} from "~/utils/messaging";
import { openOptionsPage } from "~/utils/options-page";
import { initializeSettings } from "~/utils/settings/init";
import { openTranslatorPopup } from "~/utils/translator-window";
import { createDictionaryService } from "./services/dictionary";
import { createMatchService } from "./services/match";
import { createTranslateService } from "./services/translate";

const isObjectWithType = (
	msg: unknown,
): msg is { type: string; [key: string]: unknown } =>
	typeof msg === "object" &&
	msg !== null &&
	"type" in msg &&
	typeof (msg as { type: unknown }).type === "string";

export default defineBackground(() => {
	console.log("Pair Translate background script loaded", {
		id: browser.runtime.id,
	});

	let initPromise: Promise<{
		translateService: Awaited<ReturnType<typeof createTranslateService>>;
		matchService: ReturnType<typeof createMatchService>;
		dictionaryService: ReturnType<typeof createDictionaryService>;
	}> | null = null;

	const ensureReady = () => {
		if (!initPromise) {
			initPromise = (async () => {
				await initializeSettings();
				const translateService = await createTranslateService();
				const matchService = createMatchService();
				const dictionaryService = createDictionaryService();
				return { translateService, matchService, dictionaryService };
			})().catch((error) => {
				initPromise = null;
				throw error;
			});
		}
		return initPromise;
	};

	browser.runtime.onConnect.addListener((port) => {
		if (port.name !== TRANSLATE_PORT_NAME) return;

		const controller = new AbortController();
		let disconnected = false;
		let activeIterator: AsyncGenerator<unknown, void, unknown> | undefined;

		const safePost = (msg: PortResponse) => {
			if (disconnected) return;
			try {
				port.postMessage(msg);
			} catch {
				disconnected = true;
				controller.abort();
			}
		};

		port.onDisconnect.addListener(() => {
			disconnected = true;
			controller.abort();
			void activeIterator?.return?.(undefined);
		});

		port.onMessage.addListener((rawMsg) => {
			const msg = rawMsg as PortRequest;
			(async () => {
				try {
					const { translateService } = await ensureReady();
					if (controller.signal.aborted || disconnected) return;

					if (msg.op === "unary") {
						const data = await translateService.unary(
							msg.ctx,
							msg.options,
							msg.text,
							controller.signal,
						);
						safePost({ type: "end", data });
					} else if (msg.op === "stream") {
						const iter = translateService.stream(
							msg.ctx,
							msg.options,
							msg.text,
							controller.signal,
						);
						activeIterator = iter;
						for await (const chunk of iter) {
							if (controller.signal.aborted || disconnected) break;
							safePost({ type: "chunk", data: chunk });
						}
						safePost({ type: "end" });
					} else if (msg.op === "queueStatus") {
						const iter = translateService.queueStatus(msg.modelId);
						activeIterator = iter;
						for await (const status of iter) {
							if (controller.signal.aborted || disconnected) break;
							safePost({ type: "chunk", data: status });
						}
						safePost({ type: "end" });
					} else {
						safePost({
							type: "error",
							error: { message: "Unknown translate port operation" },
						});
					}
				} catch (error) {
					if (
						controller.signal.aborted ||
						disconnected ||
						(error instanceof Error && error.name === "AbortError")
					) {
						return;
					}
					safePost({ type: "error", error: serializeError(error) });
				} finally {
					activeIterator = undefined;
					if (!disconnected) {
						disconnected = true;
						try {
							port.disconnect();
						} catch {
							// Ignore already-disconnected port errors.
						}
					}
				}
			})();
		});
	});

	// If there is no active session, background scripts will be killed.
	// Handle ping + stateless requests synchronously returning `true` only when handled.
	browser.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
		if (msg === "ping") {
			void ensureReady()
				.then(() => sendResponse("pong"))
				.catch((error) => {
					console.error("Failed to initialize background on ping:", error);
					sendResponse(undefined);
				});
			return true;
		}

		if (!isObjectWithType(msg)) {
			return false;
		}

		if (msg.type === "openOptionsPage") {
			const route =
				typeof msg.route === "string"
					? (msg.route as Parameters<typeof openOptionsPage>[0])
					: undefined;
			void openOptionsPage(route)
				.then(() => sendResponse(true))
				.catch(() => sendResponse(false));
			return true;
		}

		if (
			msg.type === "clearCache" ||
			msg.type === "matchParser" ||
			msg.type === "lookupDictionary"
		) {
			const request = msg as RuntimeRequest;
			(async () => {
				try {
					const { translateService, matchService, dictionaryService } =
						await ensureReady();
					let data: unknown;
					if (request.type === "clearCache") {
						data = await translateService.clearCache();
					} else if (request.type === "matchParser") {
						data = await matchService.matchParser(request.domain);
					} else {
						data = await dictionaryService.lookup(request.word);
					}
					sendResponse({ ok: true, data } satisfies RuntimeResponse);
				} catch (error) {
					sendResponse({
						ok: false,
						error: serializeError(error),
					} satisfies RuntimeResponse);
				}
			})();
			return true;
		}

		return false;
	});

	// Firefox for Android has no commands API; throwing here would abort the
	// rest of the background script.
	browser.commands?.onCommand?.addListener((command) => {
		if (command === OPEN_TRANSLATOR_POPUP_COMMAND) {
			openTranslatorPopup().catch((error) => {
				console.error("Failed to open translator popup via command", {
					error,
				});
			});
		}
	});

	browser.runtime.onStartup.addListener(() => {
		cleanupDomainTimers();
	});
});
