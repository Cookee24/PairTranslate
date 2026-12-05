import { createEffect, createMemo, createSignal } from "solid-js";
import { usePageStyles } from "~/components/Style";
import { createNodeObserver } from "~/hooks/observer";
import { useSettings } from "~/hooks/settings";
import { useWebsiteRule } from "~/hooks/website-rule";
import type { DOMSection } from "~/utils/parser/types";
import { BatchInTextTranslation } from "../native-components/InTextTranslate";
import { getDomListener } from "../parser";

export interface InTextTranslatorProps {
	enabled?: boolean;
}

export default (props: InTextTranslatorProps) => {
	const { settings } = useSettings();
	const websiteRule = useWebsiteRule();
	const [sections, setSections] = createSignal<DOMSection[]>([]);

	const isEnabled = createMemo(() => props.enabled ?? true);
	usePageStyles(isEnabled);
	const filterInteractive = createMemo(
		() => websiteRule.filterInteractive ?? settings.translate.filterInteractive,
	);
	const translateFullPage = createMemo(
		() => websiteRule.translateFullPage ?? settings.translate.translateFullPage,
	);

	const handleRemove = (section: DOMSection) => {
		setSections((prev) => prev.filter((item) => item !== section));
	};

	const handleAdd = (section: DOMSection) => {
		setSections((prev) => (prev.includes(section) ? prev : [...prev, section]));
	};

	createEffect(
		() => [isEnabled(), filterInteractive(), translateFullPage()] as const,
		([enabled, shouldFilter, fullPage]) => {
			if (!enabled) {
				setSections([]);
				return;
			}

			const abortController = new AbortController();
			const [listenIntersectionOrRemove, listenRemove, disconnect] =
				createNodeObserver();

			void (async () => {
				try {
					const listener = await getDomListener(window.location.hostname, {
						signal: abortController.signal,
						filterInteractive: shouldFilter,
						listenNew: true,
					});

					for await (const section of listener) {
						if (abortController.signal.aborted) break;
						if (fullPage) {
							handleAdd(section);
							listenRemove(section[0], () => handleRemove(section));
						} else {
							listenIntersectionOrRemove(section[0], (visible) => {
								if (visible) {
									handleAdd(section);
								} else {
									handleRemove(section);
								}
							});
						}
					}
				} catch (error) {
					if (!abortController.signal.aborted) {
						console.error("Failed to iterate DOM sections:", error);
					}
				}
			})();

			return () => {
				abortController.abort();
				disconnect();
				setSections([]);
			};
		},
	);

	return (
		<BatchInTextTranslation sections={sections()} onDelete={handleRemove} />
	);
};
