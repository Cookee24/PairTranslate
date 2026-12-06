import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	type BrowserContext,
	test as base,
	chromium,
	type Page,
	type Worker,
} from "@playwright/test";
import type { GeneratedI18nStructure } from "../../.wxt/i18n/structure";
import type { SettingsSchema } from "../../utils/settings/def";
import {
	createMockServer,
	type MockServerController,
} from "../server/mock-server";

const EXTENSION_PATH = path.resolve(process.cwd(), ".output/chrome-mv3");

type ChromeGlobal = {
	i18n: {
		getUILanguage: () => string;
	};
	storage: {
		local: {
			get: (
				keys?: string | string[] | null,
			) => Promise<Record<string, unknown>>;
			set: (items: Record<string, unknown>) => Promise<void>;
		};
	};
};

type MessagesMap = Record<string, { message: string }>;

export type I18nKey = keyof GeneratedI18nStructure;
export type TranslateFn = (key: I18nKey, substitutions?: string[]) => string;

type DeepPartial<T> = {
	[K in keyof T]?: T[K] extends Record<string, unknown>
		? DeepPartial<T[K]>
		: T[K];
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const mergeDeep = (
	baseObj: Record<string, unknown>,
	patchObj: Record<string, unknown>,
): Record<string, unknown> => {
	const result: Record<string, unknown> = { ...baseObj };
	for (const [key, patchValue] of Object.entries(patchObj)) {
		if (patchValue === undefined) {
			delete result[key];
			continue;
		}
		const baseValue = result[key];
		if (isPlainObject(baseValue) && isPlainObject(patchValue)) {
			result[key] = mergeDeep(baseValue, patchValue);
		} else {
			result[key] = patchValue;
		}
	}
	return result;
};

const loadLocaleMessages = async (uiLang: string): Promise<MessagesMap> => {
	const localesDir = path.join(EXTENSION_PATH, "_locales");
	const normalized = uiLang.replaceAll("-", "_");
	const primary = normalized.split("_")[0] || normalized;
	const candidates = Array.from(new Set(["en", primary, normalized]));

	const merged: MessagesMap = {};
	for (const candidate of candidates) {
		const filePath = path.join(localesDir, candidate, "messages.json");
		if (existsSync(filePath)) {
			const data = JSON.parse(await readFile(filePath, "utf8")) as MessagesMap;
			Object.assign(merged, data);
		}
	}
	return merged;
};

export interface ExtensionFixtures {
	mockServer: MockServerController;
	context: BrowserContext;
	serviceWorker: Worker;
	extensionId: string;
	t: TranslateFn;
	openOptionsPage: () => Promise<Page>;
	openTranslatorPage: () => Promise<Page>;
	openPopupPage: (activeUrl?: string) => Promise<Page>;
	readStorage: <T = Record<string, unknown>>(keys?: string[]) => Promise<T>;
	readSettings: () => Promise<SettingsSchema>;
	seedSettings: (patch: DeepPartial<SettingsSchema>) => Promise<SettingsSchema>;
	setMockRevision: (rev: number) => void;
}

export const test = base.extend<ExtensionFixtures>({
	// biome-ignore lint/correctness/noEmptyPattern: Playwright fixture signature requires object destructuring
	mockServer: async ({}, use) => {
		const server = await createMockServer();
		await use(server);
		await server.close();
	},

	context: async ({ hasTouch, mockServer }, use) => {
		const userDataDir = await mkdtemp(
			path.join(tmpdir(), "pairtranslate-e2e-"),
		);
		const headless = process.env.PW_HEADLESS !== "0";

		const context = await chromium.launchPersistentContext(userDataDir, {
			channel: "chromium",
			headless,
			hasTouch,
			locale: "en-US",
			viewport: { width: 1280, height: 800 },
			args: [
				`--disable-extensions-except=${EXTENSION_PATH}`,
				`--load-extension=${EXTENSION_PATH}`,
				"--lang=en-US",
			],
		});

		const forwardMicrosoftTranslate = async (route: {
			request: () => {
				url: () => string;
				postDataJSON: () => unknown;
			};
			fulfill: (options: {
				status: number;
				contentType: string;
				body: string;
			}) => Promise<void>;
		}) => {
			const request = route.request();
			const requestUrl = new URL(request.url());
			const to = requestUrl.searchParams.get("to") || "en";
			const body = request.postDataJSON();
			const items = Array.isArray(body) ? body : [];
			const targetUrl = new URL("/microsoft/translate", mockServer.url);
			targetUrl.search = requestUrl.search;

			const response = await fetch(targetUrl, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(items),
			});
			const json = await response.text();
			await route.fulfill({
				status: response.status,
				contentType: "application/json",
				body:
					json ||
					JSON.stringify(
						items.map(() => ({ translations: [{ text: "", to }] })),
					),
			});
		};

		await context.route(
			"https://edge.microsoft.com/translate/translatetext**",
			forwardMicrosoftTranslate,
		);

		await context.route(
			"https://api.cognitive.microsofttranslator.com/**",
			forwardMicrosoftTranslate,
		);

		await context.route(
			"https://api.dictionaryapi.dev/api/v2/entries/en/**",
			async (route) => {
				const requestUrl = new URL(route.request().url());
				const word = decodeURIComponent(
					requestUrl.pathname.split("/").pop() || "word",
				);
				await route.fulfill({
					status: 200,
					contentType: "application/json",
					body: JSON.stringify([
						{
							word,
							phonetic: "/ɪˈfɛm.ər.əl/",
							phonetics: [
								{
									text: "/ɪˈfɛm.ər.əl/",
									sourceUrl: "https://en.wiktionary.org/wiki/ephemeral",
								},
							],
							meanings: [
								{
									partOfSpeech: "adjective",
									definitions: [
										{
											definition: "Lasting for a very short time.",
											synonyms: ["transient", "fleeting"],
											antonyms: ["permanent"],
											example: "Ephemeral state is cleared after reload.",
										},
									],
									synonyms: ["short-lived"],
									antonyms: ["enduring"],
								},
							],
							license: {
								name: "CC BY-SA 3.0",
								url: "https://creativecommons.org/licenses/by-sa/3.0",
							},
							sourceUrls: ["https://en.wiktionary.org/wiki/ephemeral"],
						},
					]),
				});
			},
		);

		await use(context);
		await context.close();
		await rm(userDataDir, { recursive: true, force: true });
	},

	serviceWorker: async ({ context }, use) => {
		let worker = context.serviceWorkers()[0];
		if (!worker) {
			worker = await context.waitForEvent("serviceworker");
		}
		await use(worker);
	},

	extensionId: async ({ serviceWorker }, use) => {
		const id = new URL(serviceWorker.url()).host;
		await use(id);
	},

	t: async ({ serviceWorker }, use) => {
		const uiLang = await serviceWorker.evaluate(() => {
			const extChrome = (globalThis as unknown as { chrome: ChromeGlobal })
				.chrome;
			return extChrome.i18n.getUILanguage();
		});
		const messages = await loadLocaleMessages(uiLang);

		const translate: TranslateFn = (key, substitutions = []) => {
			const chromeKey = String(key).replaceAll(".", "_");
			const template = messages[chromeKey]?.message ?? String(key);
			return substitutions.reduce(
				(acc, val, index) => acc.replaceAll(`$${index + 1}`, val),
				template,
			);
		};

		await use(translate);
	},

	openOptionsPage: async ({ context, extensionId }, use) => {
		await use(async () => {
			const page = await context.newPage();
			await page.goto(`chrome-extension://${extensionId}/options.html`);
			await page
				.getByRole("main")
				.locator('[data-section="general"]')
				.waitFor({ state: "visible" });
			return page;
		});
	},

	openTranslatorPage: async ({ context, extensionId }, use) => {
		await use(async () => {
			const page = await context.newPage();
			await page.goto(`chrome-extension://${extensionId}/translator.html`);
			await page.locator("textarea").waitFor({ state: "visible" });
			return page;
		});
	},

	openPopupPage: async ({ context, extensionId }, use) => {
		await use(async (activeUrl?: string) => {
			const page = await context.newPage();
			if (activeUrl) {
				await page.addInitScript((targetUrl: string) => {
					const tabs = (
						globalThis as unknown as {
							chrome?: {
								tabs?: {
									query: (
										queryInfo: unknown,
										callback?: (result: Array<{ url?: string }>) => void,
									) => Promise<Array<{ url?: string }>> | undefined;
								};
							};
						}
					).chrome?.tabs;
					if (!tabs) return;
					const originalQuery = tabs.query.bind(tabs);
					tabs.query = ((
						queryInfo: Record<string, unknown>,
						callback?: (result: Array<{ url?: string }>) => void,
					) => {
						if (queryInfo?.active && queryInfo?.currentWindow) {
							const mocked = [{ url: targetUrl, active: true }];
							if (typeof callback === "function") {
								callback(mocked);
								return;
							}
							return Promise.resolve(mocked);
						}
						return originalQuery(queryInfo, callback);
					}) as typeof tabs.query;
				}, activeUrl);
			}
			await page.goto(`chrome-extension://${extensionId}/popup.html`);
			await page.getByRole("button").first().waitFor({ state: "visible" });
			return page;
		});
	},

	readStorage: async ({ serviceWorker }, use) => {
		await use(async <T = Record<string, unknown>>(keys?: string[]) => {
			return await serviceWorker.evaluate(async (k) => {
				const extChrome = (globalThis as unknown as { chrome: ChromeGlobal })
					.chrome;
				return (await extChrome.storage.local.get(k ?? null)) as T;
			}, keys);
		});
	},

	readSettings: async ({ context, extensionId, serviceWorker }, use) => {
		await use(async () => {
			const current = await serviceWorker.evaluate(async () => {
				const extChrome = (globalThis as unknown as { chrome: ChromeGlobal })
					.chrome;
				const data = await extChrome.storage.local.get([
					"pair-translate:settings",
				]);
				return data["pair-translate:settings"];
			});
			if (current) return current as SettingsSchema;

			// Trigger background lazy initializeSettings() via a lightweight extension ping
			const helperPage = await context.newPage();
			await helperPage.goto(`chrome-extension://${extensionId}/options.html`);
			await helperPage
				.getByRole("main")
				.locator('[data-section="general"]')
				.waitFor();
			await helperPage.close();

			return (await serviceWorker.evaluate(async () => {
				const extChrome = (globalThis as unknown as { chrome: ChromeGlobal })
					.chrome;
				const data = await extChrome.storage.local.get([
					"pair-translate:settings",
				]);
				return data["pair-translate:settings"];
			})) as SettingsSchema;
		});
	},

	seedSettings: async ({ readSettings, serviceWorker }, use) => {
		await use(async (patch: DeepPartial<SettingsSchema>) => {
			const current = await readSettings();
			const updated = mergeDeep(
				current as unknown as Record<string, unknown>,
				patch as Record<string, unknown>,
			) as unknown as SettingsSchema;
			await serviceWorker.evaluate(async (nextSettings) => {
				const extChrome = (globalThis as unknown as { chrome: ChromeGlobal })
					.chrome;
				await extChrome.storage.local.set({
					"pair-translate:settings": nextSettings,
				});
			}, updated);
			return updated;
		});
	},

	setMockRevision: async ({ mockServer }, use) => {
		await use((rev: number) => {
			mockServer.setRevision(rev);
		});
	},
});

export const expect = test.expect;
