import { beforeAll, describe, expect, mock, test } from "bun:test";
import { createEffect, createRoot, flush, snapshot } from "solid-js";
import type { SettingsSchema } from "~/utils/settings/def";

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

let SettingsProvider: typeof import("./settings").SettingsProvider;
let useSettings: typeof import("./settings").useSettings;
let generateDefaultSettings: typeof import("~/utils/settings/default").generateDefaultSettings;

beforeAll(async () => {
	({ SettingsProvider, useSettings } = await import("./settings"));
	({ generateDefaultSettings } = await import("~/utils/settings/default"));
});

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("hooks/settings", () => {
	test("loads initial settings asynchronously inside <Loading> and handles draft updates", async () => {
		const initial = generateDefaultSettings();
		const savedSnapshots: SettingsSchema[] = [];
		let ctx!: ReturnType<typeof useSettings>;
		let listenerCb: ((next: SettingsSchema) => void) | undefined;

		const Consumer = () => {
			ctx = useSettings();
			return null;
		};

		const dispose = createRoot((d) => {
			SettingsProvider({
				loader: async () => initial,
				saver: async (next) => {
					savedSnapshots.push(next);
				},
				listener: (cb) => {
					listenerCb = cb;
					return () => {
						listenerCb = undefined;
					};
				},
				get children() {
					return Consumer();
				},
			});
			return d;
		});

		await tick();
		flush();
		await tick();
		flush();

		expect(ctx).toBeDefined();
		expect(ctx.settings.general.enabled).toBe(true);
		expect(ctx.saving()).toBe(false);
		expect(ctx.error()).toBeNull();

		ctx.updateSettings((draft) => {
			draft.general.enabled = false;
			draft.queue.requestConcurrency = 8;
		});
		flush();
		await tick();
		flush();

		expect(ctx.settings.general.enabled).toBe(false);
		expect(ctx.settings.queue.requestConcurrency).toBe(8);
		expect(savedSnapshots.length).toBe(1);
		expect(savedSnapshots[0]?.general.enabled).toBe(false);
		expect(savedSnapshots[0]?.queue.requestConcurrency).toBe(8);

		// External storage change reconciles cleanly
		const external = structuredClone(snapshot(ctx.settings));
		external.general.theme = "dark";
		listenerCb?.(external);
		flush();

		expect(ctx.settings.general.theme).toBe("dark");

		dispose();
		expect(listenerCb).toBeUndefined();
	});

	test("captures save errors and supports replaceSettings", async () => {
		const initial = generateDefaultSettings();
		let shouldFail = true;
		let ctx!: ReturnType<typeof useSettings>;
		const observedErrors: Array<string | null> = [];

		const Consumer = () => {
			ctx = useSettings();
			createEffect(
				() => ctx.error(),
				(err) => {
					observedErrors.push(err);
				},
			);
			return null;
		};

		const dispose = createRoot((d) => {
			SettingsProvider({
				loader: async () => initial,
				saver: async () => {
					if (shouldFail) {
						throw new Error("quota exceeded");
					}
				},
				listener: () => () => {},
				get children() {
					return Consumer();
				},
			});
			return d;
		});

		await tick();
		flush();
		await tick();
		flush();

		ctx.updateSettings((draft) => {
			draft.interactions.autoPin = true;
		});
		flush();
		await tick();
		flush();

		expect(ctx.error()).toBe("quota exceeded");
		expect(ctx.saving()).toBe(false);
		expect(observedErrors).toContain("quota exceeded");

		shouldFail = false;
		const replacement = generateDefaultSettings();
		replacement.translate.targetLang = "ja";
		ctx.replaceSettings(replacement);
		flush();
		await tick();
		flush();

		expect(ctx.error()).toBeNull();
		expect(ctx.settings.translate.targetLang).toBe("ja");

		dispose();
	});
});
