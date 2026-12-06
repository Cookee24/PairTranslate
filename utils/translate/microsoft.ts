import { t } from "~/utils/i18n";
import type {
	TranslationConfig,
	TranslationError,
	TranslationParams,
	TranslationResult,
} from "./types";

const EDGE_TRANSLATE_URL = "https://edge.microsoft.com/translate/translatetext";
const AZURE_TRANSLATE_URL =
	"https://api.cognitive.microsofttranslator.com/translate";

export const microsoftTranslate = async (
	config: TranslationConfig,
	params: TranslationParams,
): Promise<TranslationResult> => {
	const isEdge = config.apiKey === "edge";
	const apiUrl =
		config.baseUrl || (isEdge ? EDGE_TRANSLATE_URL : AZURE_TRANSLATE_URL);
	const sourceLang =
		params.sourceLang && params.sourceLang !== "auto" ? params.sourceLang : "";

	const urlParams = isEdge
		? new URLSearchParams({
				from: sourceLang,
				to: params.targetLang,
				isEnterpriseClient: "false",
			})
		: new URLSearchParams({
				"api-version": "3.0",
				to: params.targetLang,
				...(sourceLang ? { from: sourceLang } : {}),
			});

	const url = `${apiUrl}?${urlParams.toString()}`;

	const headers: Record<string, string> = {
		"Content-Type": "application/json; charset=UTF-8",
	};

	if (!isEdge) {
		if (config.apiKey) {
			headers["Ocp-Apim-Subscription-Key"] = config.apiKey;
		}
		if (config.region) {
			headers["Ocp-Apim-Subscription-Region"] = config.region;
		}
	}

	const requestBody = isEdge
		? params.text
		: params.text.map((text) => ({ Text: text }));

	try {
		const response = await fetch(url, {
			method: "POST",
			headers,
			signal: params.signal,
			body: JSON.stringify(requestBody),
		});

		if (!response.ok) {
			const errorData = await response.text();
			let errorMessage = t("errors.additional.microsoftApiError", [
				response.statusText,
			]);

			try {
				const parsedError = JSON.parse(errorData);
				if (parsedError.error?.message) {
					errorMessage = parsedError.error.message;
				}
			} catch {
				// Use the original error message if JSON parsing fails
			}

			const error: TranslationError = {
				type:
					response.status === 401
						? "AUTHENTICATION_ERROR"
						: response.status === 429
							? "RATE_LIMIT_ERROR"
							: "API_ERROR",
				message: errorMessage,
				service: "microsoft",
				statusCode: response.status,
				details: errorData,
			};
			throw error;
		}

		const data = await response.json();

		if (!Array.isArray(data)) {
			throw new Error(t("errors.additional.microsoftInvalidResponse"));
		}

		const translatedText = data.map(
			// biome-ignore lint/suspicious/noExplicitAny: API response
			(item: any) => item.translations?.[0]?.text || "",
		);
		return { translatedText };
	} catch (error) {
		if (error instanceof Error && error.name === "AbortError") {
			throw error;
		}
		if (error instanceof Error && error.message.includes("Failed to fetch")) {
			const networkError: TranslationError = {
				type: "NETWORK_ERROR",
				message: t("errors.additional.microsoftNetworkError"),
				service: "microsoft",
			};
			throw networkError;
		}
		throw error;
	}
};
