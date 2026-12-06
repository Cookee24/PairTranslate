import { afterEach, beforeAll, describe, expect, mock, test } from "bun:test";
import type { TranslationConfig } from "./types";

mock.module("~/utils/i18n", () => ({
	t: (key: string) => key,
}));

let microsoftTranslate: typeof import("./microsoft").microsoftTranslate;

beforeAll(async () => {
	({ microsoftTranslate } = await import("./microsoft"));
});

const originalFetch = globalThis.fetch;

afterEach(() => {
	globalThis.fetch = originalFetch;
});

const makeConfig = (
	overrides: Partial<TranslationConfig> = {},
): TranslationConfig => ({
	name: "Microsoft Translator",
	type: "traditional",
	apiSpec: "microsoft",
	apiKey: "edge",
	...overrides,
});

const mockFetch = (
	handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
) => {
	globalThis.fetch = handler as unknown as typeof fetch;
};

describe("utils/translate/microsoft", () => {
	test("uses Edge translatetext endpoint without auth when apiKey is 'edge'", async () => {
		const calls: Array<{ url: string; init?: RequestInit }> = [];
		mockFetch(async (input, init) => {
			calls.push({ url: String(input), init });
			return new Response(
				JSON.stringify([
					{ translations: [{ text: "你好，世界", to: "zh-Hans" }] },
					{ translations: [{ text: "早上好", to: "zh-Hans" }] },
				]),
				{ status: 200, headers: { "Content-Type": "application/json" } },
			);
		});

		const result = await microsoftTranslate(makeConfig({ region: "eastus" }), {
			text: ["Hello world", "Good morning"],
			sourceLang: "auto",
			targetLang: "zh-CN",
		});

		expect(result).toEqual({ translatedText: ["你好，世界", "早上好"] });
		expect(calls).toHaveLength(1);
		const firstCall = calls[0];
		if (!firstCall) throw new Error("Expected fetch call");
		const url = new URL(firstCall.url);
		expect(url.origin + url.pathname).toBe(
			"https://edge.microsoft.com/translate/translatetext",
		);
		expect(url.searchParams.get("from")).toBe("");
		expect(url.searchParams.get("to")).toBe("zh-CN");
		expect(url.searchParams.get("isEnterpriseClient")).toBe("false");
		expect(firstCall.init?.method).toBe("POST");
		const headers = firstCall.init?.headers as Record<string, string>;
		expect(headers.Authorization).toBeUndefined();
		expect(headers["Ocp-Apim-Subscription-Key"]).toBeUndefined();
		expect(headers["Ocp-Apim-Subscription-Region"]).toBeUndefined();
		expect(firstCall.init?.body).toBe(
			JSON.stringify(["Hello world", "Good morning"]),
		);
	});

	test("passes explicit sourceLang on Edge translatetext endpoint", async () => {
		const calls: Array<{ url: string }> = [];
		mockFetch(async (input) => {
			calls.push({ url: String(input) });
			return new Response(
				JSON.stringify([{ translations: [{ text: "Hello", to: "en" }] }]),
				{ status: 200 },
			);
		});

		await microsoftTranslate(makeConfig(), {
			text: ["Bonjour"],
			sourceLang: "fr",
			targetLang: "en",
		});

		const firstCall = calls[0];
		if (!firstCall) throw new Error("Expected fetch call");
		const url = new URL(firstCall.url);
		expect(url.searchParams.get("from")).toBe("fr");
		expect(url.searchParams.get("to")).toBe("en");
	});

	test("uses Azure Cognitive Translator endpoint when custom apiKey is provided", async () => {
		const calls: Array<{ url: string; init?: RequestInit }> = [];
		mockFetch(async (input, init) => {
			calls.push({ url: String(input), init });
			return new Response(
				JSON.stringify([{ translations: [{ text: "Hola", to: "es" }] }]),
				{ status: 200 },
			);
		});

		const result = await microsoftTranslate(
			makeConfig({ apiKey: "azure-secret", region: "westus" }),
			{
				text: ["Hello"],
				sourceLang: "en",
				targetLang: "es",
			},
		);

		expect(result).toEqual({ translatedText: ["Hola"] });
		const firstCall = calls[0];
		if (!firstCall) throw new Error("Expected fetch call");
		const url = new URL(firstCall.url);
		expect(url.origin + url.pathname).toBe(
			"https://api.cognitive.microsofttranslator.com/translate",
		);
		expect(url.searchParams.get("api-version")).toBe("3.0");
		expect(url.searchParams.get("from")).toBe("en");
		expect(url.searchParams.get("to")).toBe("es");
		const headers = firstCall.init?.headers as Record<string, string>;
		expect(headers["Ocp-Apim-Subscription-Key"]).toBe("azure-secret");
		expect(headers["Ocp-Apim-Subscription-Region"]).toBe("westus");
		expect(firstCall.init?.body).toBe(JSON.stringify([{ Text: "Hello" }]));
	});

	test("maps HTTP 429 error to RATE_LIMIT_ERROR", async () => {
		mockFetch(
			async () =>
				new Response(
					JSON.stringify({ error: { message: "Too Many Requests" } }),
					{
						status: 429,
						statusText: "Too Many Requests",
					},
				),
		);

		await expect(
			microsoftTranslate(makeConfig(), {
				text: ["Hello"],
				sourceLang: "auto",
				targetLang: "zh-CN",
			}),
		).rejects.toMatchObject({
			type: "RATE_LIMIT_ERROR",
			service: "microsoft",
			statusCode: 429,
			message: "Too Many Requests",
		});
	});
});
