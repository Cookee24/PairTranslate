import type { QueueHub } from "~/utils/async/queue-hub";
import type { QueueLimits } from "~/utils/flow-control/model-queue";
import type { computeCacheKey } from "~/utils/hasher";
import type { ClientConfig, LLMClient, LLMProvider } from "~/utils/llm";
import type { ServiceSettings, SettingsSchema } from "~/utils/settings";
import type {
	TranslateClient,
	TranslateQueueStatus,
} from "~/utils/types";
import type {
	TranslationConfig,
	TranslationParams,
	TranslationResult,
} from "~/utils/translate";
import type { TranslateClient, TranslateQueueStatus } from "~/utils/types";

export type LLMServiceSettings = Extract<ServiceSettings, { type: "llm" }>;
export type TraditionalServiceSettings = Extract<
	ServiceSettings,
	{ type: "traditional" }
>;

export type CacheKey = Awaited<ReturnType<typeof computeCacheKey>>;

export interface CachedEntry<T = unknown> {
	output: T;
	reasoning?: string;
}

export interface TranslateCacheStorage {
	get(key: CacheKey): Promise<CachedEntry | undefined>;
	set(key: CacheKey, value: CachedEntry): Promise<void>;
	del(key: CacheKey): Promise<void>;
	clear(): Promise<void>;
	resize(newSize: number): Promise<void>;
}

export type RunTraditionalFn = (
	service: TraditionalServiceSettings["apiSpec"],
	config: TranslationConfig,
	params: TranslationParams,
) => Promise<TranslationResult>;

export interface TranslateDeps {
	getSettings: () => Promise<SettingsSchema | undefined>;
	listenSettings: (callback: (next: SettingsSchema) => void) => void;
	createCache: (maxSize: number) => TranslateCacheStorage;
	createQueueHub: (limits: (modelId: string) => QueueLimits) => QueueHub;
	createLLMClient: (provider: LLMProvider, config: ClientConfig) => LLMClient;
	runTraditional: RunTraditionalFn;
}

export interface TranslateService extends TranslateClient {
	clearCache(): Promise<void>;
	queueStatus(
		modelId: string,
	): AsyncGenerator<TranslateQueueStatus, void, unknown>;
}

export interface TranslateService extends TranslateClient {
	clearCache(): Promise<void>;
	queueStatus(modelId: string): AsyncGenerator<TranslateQueueStatus, void, unknown>;
}
