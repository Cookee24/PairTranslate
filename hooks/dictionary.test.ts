import { describe, expect, test } from "bun:test";
import { createRoot, createSignal, flush, resolve } from "solid-js";
import type { DictionaryResponse } from "~/utils/dictionary";
import { createDictionary } from "./dictionary";

describe("hooks/dictionary", () => {
	test("looks up single words, skips >3 words, and updates on query change", async () => {
		const calls: string[] = [];
		const mockLookup = async (
			word: string,
		): Promise<DictionaryResponse | null> => {
			calls.push(word);
			return [
				{
					word,
					meanings: [],
					phonetics: [],
					license: { name: "CC BY-SA", url: "https://example.com" },
					sourceUrls: [],
				},
			];
		};

		let setWord!: (w: string) => void;
		let dict!: ReturnType<typeof createDictionary>;

		const dispose = createRoot((d) => {
			const [word, _setWord] = createSignal("  ephemeral  ");
			setWord = _setWord;
			dict = createDictionary(word, mockLookup);
			return d;
		});

		const first = await resolve(() => dict());
		expect(calls).toEqual(["ephemeral"]);
		expect(first?.[0]?.word).toBe("ephemeral");

		// Multi-word phrases > 3 words are skipped
		setWord("one two three four");
		flush();
		const skipped = await resolve(() => dict());
		expect(skipped).toBeNull();
		expect(calls).toEqual(["ephemeral"]);

		// New valid word triggers lookup
		setWord("lucid");
		flush();
		const second = await resolve(() => dict());
		expect(second?.[0]?.word).toBe("lucid");
		expect(calls).toEqual(["ephemeral", "lucid"]);

		dispose();
	});
});
