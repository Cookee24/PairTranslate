import type { PromptId, PromptOutput } from "./prompt/id";

export interface PageContext extends Record<string, string> {
	title: string;
	domain: string;
}

export interface TextContext {
	text: string;
	surr?: {
		before?: string;
		after?: string;
	};
}

export interface TranslateContext extends Record<string, unknown> {
	page?: PageContext;
	surr?: {
		before?: string;
		after?: string;
	};
}

export interface TranslateQueueStatus {
	modelId: string;
	queued: number;
	running: number;
	tokensAvailable: number;
	tokensPerMinute: number;
	requestConcurrency: number;
}

export interface TranslateOptions<Id extends PromptId = PromptId> {
	modelId: string;
	promptId: Id;
	cleanCache?: boolean;
	thinCache?: boolean;
	srcLang: string;
	dstLang: string;
}

export interface TranslateUnaryResult<Id extends PromptId = PromptId> {
	output: PromptOutput<Id>;
	reasoning?: string;
}

export interface TranslateStreamChunk {
	content?: string;
	reasoning?: string;
}

export interface TranslateClient {
	unary(
		ctx: TranslateContext,
		options: TranslateOptions,
		text: string | string[],
		signal?: AbortSignal,
	): Promise<TranslateUnaryResult>;
	stream(
		ctx: TranslateContext,
		options: TranslateOptions,
		text: string,
		signal?: AbortSignal,
	): AsyncGenerator<TranslateStreamChunk, void, unknown>;
}
