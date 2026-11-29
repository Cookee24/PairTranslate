/** biome-ignore-all lint/suspicious/noExplicitAny: any type can be returned */

import type { DictionaryResponse } from "./dictionary";
import type { PromptId } from "./prompt/id";
import type { RpcService } from "./rpc/factory";
import type { TranslateContext, TranslateQueueStatus } from "./types";

export interface CoreService extends RpcService {
	ping(): Promise<string>;
}

export interface TranslateService extends RpcService {
	unary(
		ctx: TranslateContext,
		options: TranslateOptions,
		text?: string | string[],
	): Promise<any>;
	stream(
		ctx: TranslateContext,
		options: TranslateOptions,
		text?: string | string[],
	): AsyncGenerator<any, void, unknown>;
	queueStatus(modelId: string): AsyncGenerator<TranslateQueueStatus>;
	clearCache(): Promise<void>;
}

/** Token usage of one translate call, as reported by the LLM provider. */
export interface TranslateUsage {
	promptTokens: number;
	completionTokens: number;
	totalTokens: number;
	/** USD, when the provider reports it. */
	cost?: number;
}

export interface TranslateOptions {
	modelId: string;
	promptId: PromptId;
	cleanCache?: boolean;
	thinCache?: boolean;
	srcLang: string;
	dstLang: string;
}

export interface StyleService extends RpcService {
	getContentStyles(): Promise<[documentCss: string, shadowCss: string]>;
}

export interface MatchService extends RpcService {
	matchParser(domain: string): Promise<number | null>;
	matchWebsiteRule(domain: string): Promise<number | null>;
}

export interface DictionaryService extends RpcService {
	lookup(word: string): Promise<DictionaryResponse | null>;
}

export interface AllServices
	extends CoreService,
		TranslateService,
		StyleService,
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
