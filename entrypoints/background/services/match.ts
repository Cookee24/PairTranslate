import { makeDomainMatcher, matchWebsiteRule } from "~/utils/domain-matcher";
import { PARSER_PATTERNS, PATTERNS_IDX_TO_PARSER_IDX } from "~/utils/parser";
import type { MatchService } from "~/utils/rpc";
import type { WebsiteRuleSettings } from "~/utils/settings";
import { listenSettings } from "~/utils/settings/helper";

export const createMatchService = (): MatchService => {
	const parserMatcher = makeDomainMatcher(PARSER_PATTERNS);
	let rules: WebsiteRuleSettings[] = [];
	let ready = false;

	listenSettings((settings) => {
		rules = settings.websiteRules;
		ready = true;
	});

	return {
		matchParser: async (domain: string): Promise<number | null> => {
			const result = parserMatcher(domain);
			return result === null
				? null
				: (PATTERNS_IDX_TO_PARSER_IDX[result] ?? null);
		},
		matchWebsiteRule: async (domain: string): Promise<number | null> => {
			if (!ready) {
				throw "Matcher not ready yet";
			}
			return matchWebsiteRule(rules, domain);
		},
	};
};
