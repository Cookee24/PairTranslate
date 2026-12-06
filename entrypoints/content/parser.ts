import { matchParser } from "~/utils/messaging";
import { DEFAULT_DOM_LISTENER, PARSER_LIST } from "~/utils/parser";
import type { Options, SectionGenerator } from "~/utils/parser/types";

let lstDomain: string | undefined;
let lstParser: ((options: Options) => SectionGenerator) | undefined;

export const getDomListener = async (
	domain: string,
	options: Options = {},
): Promise<SectionGenerator> => {
	if (domain === lstDomain && lstParser !== undefined)
		return lstParser(options);
	const idx = await matchParser(domain);
	const listener =
		(idx !== null ? PARSER_LIST[idx]?.domListener : undefined) ??
		DEFAULT_DOM_LISTENER;
	lstDomain = domain;
	lstParser = listener;
	return listener(options);
};
