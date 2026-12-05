import type { JSX } from "@solidjs/web";
import {
	createContext,
	createMemo,
	createProjection,
	deep,
	type Store,
	useContext,
} from "solid-js";
import { useSettings } from "~/hooks/settings";
import { matchWebsiteRule } from "~/utils/domain-matcher";
import type { WebsiteRuleSettings } from "~/utils/settings/def";

const EMPTY_RULE: WebsiteRuleSettings = {
	urlPatterns: [],
};

const WebsiteRuleContext = createContext<Store<WebsiteRuleSettings>>();

export function WebsiteRuleProvider(props: {
	children: JSX.Element;
	domain?: () => string;
}) {
	const { settings } = useSettings();
	const getDomain = props.domain ?? (() => window.location.hostname);

	const matchedIndex = createMemo(() =>
		matchWebsiteRule(settings.websiteRules, getDomain()),
	);

	const websiteRule = createProjection<WebsiteRuleSettings>(
		() => {
			const idx = matchedIndex();
			const source = idx === null ? undefined : settings.websiteRules[idx];
			return source ? deep(source) : EMPTY_RULE;
		},
		EMPTY_RULE,
		{ key: null },
	);

	return (
		<WebsiteRuleContext value={websiteRule}>
			{props.children}
		</WebsiteRuleContext>
	);
}

export function useWebsiteRule(): Store<WebsiteRuleSettings> {
	return useContext(WebsiteRuleContext);
}
