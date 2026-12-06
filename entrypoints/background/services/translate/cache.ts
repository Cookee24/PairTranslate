import { type CacheMode, computeCacheKey } from "~/utils/hasher";
import type { PromptId } from "~/utils/prompt/id";
import type { TranslateContext } from "~/utils/types";
import type { CachedEntry, CacheKey, TranslateCacheStorage } from "./types";

export interface ThinCacheResolution {
	keys: CacheKey[];
	values: (string | undefined)[];
	missing: number[];
}

export interface CacheLookupParams {
	mode: CacheMode;
	promptId: PromptId;
	modelId: string;
	text: string | string[];
	ctx: TranslateContext;
	srcLang: string;
	dstLang: string;
}

export const createTranslateCache = (storage: TranslateCacheStorage) => {
	const keyOf = (params: CacheLookupParams): Promise<CacheKey> =>
		computeCacheKey(
			params.promptId,
			params.modelId,
			params.text,
			params.ctx,
			params.srcLang,
			params.dstLang,
			params.mode,
		);

	return {
		keyOf,

		async get(key: CacheKey): Promise<CachedEntry | undefined> {
			return storage.get(key);
		},

		async set(key: CacheKey, entry: CachedEntry): Promise<void> {
			await storage.set(key, entry);
		},

		async del(key: CacheKey): Promise<void> {
			await storage.del(key);
		},

		async resolveThinBatch(
			params: Omit<CacheLookupParams, "mode" | "text">,
			entries: string[],
			cleanCache?: boolean,
		): Promise<ThinCacheResolution> {
			const keys = await Promise.all(
				entries.map((entry) =>
					keyOf({ ...params, mode: "unary", text: entry }),
				),
			);
			const values: (string | undefined)[] = new Array(entries.length);
			const missing: number[] = [];

			if (cleanCache) {
				await Promise.all(keys.map((k) => storage.del(k)));
				for (let i = 0; i < entries.length; i++) {
					missing.push(i);
				}
				return { keys, values, missing };
			}

			const cachedEntries = await Promise.all(
				keys.map((key) => storage.get(key)),
			);
			cachedEntries.forEach((entry, index) => {
				if (entry && typeof entry.output === "string") {
					values[index] = entry.output;
				} else {
					missing.push(index);
				}
			});
			return { keys, values, missing };
		},

		async commitThinBatch(
			resolution: ThinCacheResolution,
			translatedMissing: (string | undefined)[],
		): Promise<(string | undefined)[]> {
			const merged = resolution.values.slice();
			resolution.missing.forEach((origIndex, missingIdx) => {
				merged[origIndex] = translatedMissing[missingIdx];
			});

			await Promise.all(
				resolution.missing.map(async (origIndex) => {
					const value = merged[origIndex];
					const entryKey = resolution.keys[origIndex];
					if (typeof value === "string" && value && entryKey) {
						await storage.set(entryKey, { output: value });
					}
				}),
			);

			return merged;
		},

		async clear(): Promise<void> {
			await storage.clear();
		},

		async resize(newSize: number): Promise<void> {
			await storage.resize(newSize);
		},
	};
};

export type TranslateCache = ReturnType<typeof createTranslateCache>;
