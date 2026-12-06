import { fetchDictionary } from "~/utils/dictionary";

export const createDictionaryService = () => {
	return {
		lookup: async (word: string) => {
			return await fetchDictionary(word);
		},
	};
};
