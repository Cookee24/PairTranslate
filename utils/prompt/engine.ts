import {
	isStringArrayOutput,
	resolveStringArrayDelimiter,
	splitWithDelimiter,
	splitWithDelimiterDetailed,
	stripOuterFence,
} from "~/utils/prompt/delimiter";
import {
	type Message,
	templateToTokens,
	tokensToString,
} from "~/utils/prompt/parser";
import type { PromptSettings } from "~/utils/settings";

export type TranslatePayload = string | string[];

export type CompiledStep = {
	messageTokens: ReturnType<typeof templateToTokens>;
	output: PromptSettings["steps"][number]["output"];
	stringArrayDelimiter?: string | RegExp;
};

export type CompiledPrompt = {
	input: PromptSettings["input"];
	systemTokens: ReturnType<typeof templateToTokens>;
	steps: CompiledStep[];
};

export const compilePrompt = (prompt: PromptSettings): CompiledPrompt => ({
	input: prompt.input,
	systemTokens: templateToTokens(prompt.systemPrompt),
	steps: prompt.steps.map((step) => ({
		output: step.output,
		messageTokens: templateToTokens(step.message),
		stringArrayDelimiter: isStringArrayOutput(step.output)
			? resolveStringArrayDelimiter(step.output)
			: undefined,
	})),
});

export const normalizePromptInput = (
	prompt: CompiledPrompt,
	text: TranslatePayload,
): TranslatePayload => {
	if (prompt.input === "stringArray") {
		if (Array.isArray(text)) return text;
		return text ? [text] : [];
	}
	if (Array.isArray(text)) {
		return text.join("\n\n");
	}
	return text;
};

export const toTextArray = (text: TranslatePayload): string[] =>
	Array.isArray(text) ? text : text ? [text] : [];

const INLINE_PLACEHOLDER_RULE =
	"Opaque placeholders such as `[[PT0]]` are not translatable text. Keep each placeholder exactly once, unchanged and in its original position. Never translate, remove, duplicate, or reorder them.";

function hasInlinePlaceholders(text: unknown): boolean {
	if (typeof text === "string") return text.includes("[[PT");
	if (Array.isArray(text)) {
		return text.some(
			(item) => typeof item === "string" && item.includes("[[PT"),
		);
	}
	return false;
}

export const initializeConversation = (
	prompt: CompiledPrompt,
	ctx: Parameters<typeof tokensToString>[0],
): Message[] => {
	const systemContent = tokensToString(ctx, prompt.systemTokens);
	// Custom and pre-existing saved prompts do not contain the placeholder
	// rule. Add it for this request instead of resetting every user's prompt.
	const content =
		systemContent &&
		prompt.input === "stringArray" &&
		hasInlinePlaceholders(ctx.text) &&
		!systemContent.includes("[[PT")
			? `${systemContent}\n\n${INLINE_PLACEHOLDER_RULE}`
			: systemContent;
	return content ? [{ role: "system", content }] : [];
};

export const snapshotConversation = (messages: Message[]): Message[] =>
	messages.map((message) => ({ ...message }));

export const normalizeLLMStepOutput = (
	step: CompiledStep,
	output: unknown,
): unknown => {
	if (typeof output !== "string") {
		return output;
	}
	if (!step.stringArrayDelimiter) {
		return output;
	}
	return splitWithDelimiter(stripOuterFence(output), step.stringArrayDelimiter);
};

/**
 * Detailed variant of normalizeLLMStepOutput for stringArray outputs: returns
 * the segments together with the index each delimiter carried, so callers can
 * align translations to input positions instead of relying on bare counts.
 * Returns undefined for outputs the plain normalizer would pass through.
 */
export const normalizeLLMStepOutputDetailed = (
	step: CompiledStep,
	output: unknown,
):
	| {
			texts: string[];
			indices: (number | undefined)[];
			corrupted: boolean[];
	  }
	| undefined => {
	if (typeof output !== "string" || !step.stringArrayDelimiter) {
		return undefined;
	}
	const segments = splitWithDelimiterDetailed(
		stripOuterFence(output),
		step.stringArrayDelimiter,
	);
	return {
		texts: segments.map((segment) => segment.text),
		indices: segments.map((segment) => segment.index),
		corrupted: segments.map((segment) => Boolean(segment.corrupted)),
	};
};

export const normalizeStreamAggregate = (
	step: CompiledStep | undefined,
	value: string,
): string | string[] => {
	if (!step?.stringArrayDelimiter) {
		return value;
	}
	return splitWithDelimiter(stripOuterFence(value), step.stringArrayDelimiter);
};

export type PromptPreviewStep = {
	index: number;
	label: string;
	message: string;
};

export const buildStepPreview = (
	prompt: CompiledPrompt,
	ctx: Parameters<typeof tokensToString>[0],
): { system?: string; steps: PromptPreviewStep[] } => {
	const steps: PromptPreviewStep[] = [];
	const outputs: unknown[] = [];
	ctx.output = outputs as unknown[];
	const system = tokensToString(ctx, prompt.systemTokens);

	prompt.steps.forEach((step, index) => {
		const message = tokensToString(ctx, step.messageTokens);
		steps.push({
			index,
			label: `Step ${index + 1}`,
			message,
		});
		outputs.push(`{{output:${index + 1}}}`);
	});

	return { system: system || undefined, steps };
};
