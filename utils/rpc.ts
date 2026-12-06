import type { DictionaryResponse } from "./dictionary";
import type { PromptId, PromptOutput } from "./prompt/id";
import type { RpcService } from "./rpc/factory";
import type { TranslateContext, TranslateQueueStatus } from "./types";

export interface TranslateUnaryResult<Id extends PromptId = PromptId> {
	output: PromptOutput<Id>;
	reasoning?: string;
}

export interface TranslateStreamChunk {
	content?: string;
	reasoning?: string;
}

export interface TranslateService extends RpcService {
	unary(
		ctx: TranslateContext,
		options: TranslateOptions,
		text: string | string[],
	): Promise<TranslateUnaryResult>;
	stream(
		ctx: TranslateContext,
		options: TranslateOptions,
		text: string,
	): AsyncGenerator<TranslateStreamChunk, void, unknown>;
	queueStatus(modelId: string): AsyncGenerator<TranslateQueueStatus>;
	clearCache(): Promise<void>;
}

export interface TranslateOptions<Id extends PromptId = PromptId> {
	modelId: string;
	promptId: Id;
	cleanCache?: boolean;
	thinCache?: boolean;
	srcLang: string;
	dstLang: string;
}

export interface MatchService extends RpcService {
	matchParser(domain: string): Promise<number | null>;
}

export interface DictionaryService extends RpcService {
	lookup(word: string): Promise<DictionaryResponse | null>;
}

export interface AllServices
	extends TranslateService,
		MatchService,
		DictionaryService {}

export interface AudioService extends RpcService {
	play(url: string): Promise<void>;
	stop(): Promise<void>;
}

export interface IframeServices extends AudioService {}

export * from "./rpc/core";
export * from "./rpc/factory";
export * from "./rpc/iframe";
export * from "./rpc/iframe-def";
export * from "./rpc/logger";
export * from "./rpc/wxt";
export * from "./rpc/wxt-def";
