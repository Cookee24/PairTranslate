import { createQueueHub } from "~/utils/async/queue-hub";
import { STORAGE_KEYS } from "~/utils/constants";
import { createLLMClient } from "~/utils/llm";
import type { TranslateService } from "~/utils/rpc";
import { getSettings, listenSettings } from "~/utils/settings/helper";
import { createLRUStorage } from "~/utils/storage";
import { translate as runTraditionalService } from "~/utils/translate";
import { buildTranslateService } from "./translate/service";
import type { CachedEntry } from "./translate/types";

export const createTranslateService = (): Promise<TranslateService> =>
	buildTranslateService({
		getSettings,
		listenSettings,
		createCache: (maxSize) =>
			createLRUStorage<CachedEntry>(
				"translate-cache",
				STORAGE_KEYS.cache,
				maxSize,
			),
		createQueueHub: (limits) => createQueueHub(limits),
		createLLMClient,
		runTraditional: runTraditionalService,
	});
