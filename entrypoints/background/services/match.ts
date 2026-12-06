import { makeDomainMatcher } from "~/utils/domain-matcher";
import { PARSER_PATTERNS, PATTERNS_IDX_TO_PARSER_IDX } from "~/utils/parser";

export const createMatchService = () => {
	const parserMatcher = makeDomainMatcher(PARSER_PATTERNS);

	return {
		matchParser: async (domain: string): Promise<number | null> => {
			const result = parserMatcher(domain);
			return result === null
				? null
				: (PATTERNS_IDX_TO_PARSER_IDX[result] ?? null);
		},
	};
};
