import { beforeAll, describe, expect, mock, test } from "bun:test";
import { createEffect, createRoot, createSignal, flush } from "solid-js";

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
let WebsiteRuleProvider: typeof import("./website-rule").WebsiteRuleProvider;
let useWebsiteRule: typeof import("./website-rule").useWebsiteRule;
let generateDefaultSettings: typeof import("~/utils/settings/default").generateDefaultSettings;

beforeAll(async () => {
	({ SettingsProvider, useSettings } = await import("./settings"));
	({ WebsiteRuleProvider, useWebsiteRule } = await import("./website-rule"));
	({ generateDefaultSettings } = await import("~/utils/settings/default"));
});

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("hooks/website-rule", () => {
	test("reactively matches hostname and tracks rule edits, additions, and deletions", async () => {
		const initial = generateDefaultSettings();
		initial.websiteRules = [
			{
				urlPatterns: ["example.com", "*.example.com"],
				enableTranslation: true,
				translateMode: "parallel",
			},
		];

		const [domain, setDomain] = createSignal("docs.example.com");
		let settingsCtx!: ReturnType<typeof useSettings>;
		let ruleStore!: ReturnType<typeof useWebsiteRule>;
		const seenModes: Array<string | undefined> = [];

		const Consumer = () => {
			settingsCtx = useSettings();
			ruleStore = useWebsiteRule();
			createEffect(
				() => ruleStore.translateMode,
				(mode) => {
					seenModes.push(mode);
				},
			);
			return null;
		};

		const dispose = createRoot((d) => {
			SettingsProvider({
				loader: async () => initial,
				saver: async () => {},
				listener: () => () => {},
				get children() {
					return WebsiteRuleProvider({
						domain,
						get children() {
							return Consumer();
						},
					});
				},
			});
			return d;
		});

		await tick();
		flush();
		await tick();
		flush();

		expect(ruleStore.enableTranslation).toBe(true);
		expect(ruleStore.translateMode).toBe("parallel");
		expect(seenModes).toEqual(["parallel"]);

		// Mutating matched rule updates projection immediately without delay
		settingsCtx.updateSettings((draft) => {
			if (draft.websiteRules[0]) {
				draft.websiteRules[0].translateMode = "replace";
			}
		});
		flush();
		expect(ruleStore.translateMode).toBe("replace");
		expect(seenModes).toEqual(["parallel", "replace"]);

		// Changing domain to non-matching host resets to empty rule
		setDomain("unmatched.org");
		flush();
		expect(ruleStore.enableTranslation).toBeUndefined();
		expect(ruleStore.translateMode).toBeUndefined();
		expect(ruleStore.urlPatterns).toEqual([]);

		// Adding a new rule for unmatched.org activates match reactively
		settingsCtx.updateSettings((draft) => {
			draft.websiteRules.push({
				urlPatterns: ["unmatched.org"],
				floatingBallEnabled: false,
				translateMode: "parallel",
			});
		});
		flush();
		expect(ruleStore.floatingBallEnabled).toBe(false);
		expect(ruleStore.translateMode).toBe("parallel");

		// Deleting the rule falls back to empty rule
		settingsCtx.updateSettings((draft) => {
			draft.websiteRules.splice(1, 1);
		});
		flush();
		expect(ruleStore.floatingBallEnabled).toBeUndefined();
		expect(ruleStore.translateMode).toBeUndefined();

		// More specific rule added later beats earlier wildcard rule
		setDomain("gist.example.com");
		flush();
		expect(ruleStore.enableTranslation).toBe(true);
		expect(ruleStore.selectionPopupEnabled).toBeUndefined();

		settingsCtx.updateSettings((draft) => {
			draft.websiteRules.push({
				urlPatterns: ["gist.example.com"],
				enableTranslation: false,
				selectionPopupEnabled: false,
				selectionTranslateEnabled: false,
				inputTranslateEnabled: false,
			});
		});
		flush();
		expect(ruleStore.enableTranslation).toBe(false);
		expect(ruleStore.selectionPopupEnabled).toBe(false);
		expect(ruleStore.selectionTranslateEnabled).toBe(false);
		expect(ruleStore.inputTranslateEnabled).toBe(false);

		dispose();
	});
});
