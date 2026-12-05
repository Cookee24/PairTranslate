import { createMemo } from "solid-js";
import type { DictionaryResponse } from "~/utils/dictionary";

export const createDictionary = (
	word: () => string,
	lookupFn: (word: string) => Promise<DictionaryResponse | null> = (w) =>
		window.rpc.lookup(w),
) =>
	createMemo(async () => {
		const trimmed = word().trim();
		if (!trimmed || trimmed.split(/\s+/).length > 3) return null;
		return await lookupFn(trimmed);
	});
