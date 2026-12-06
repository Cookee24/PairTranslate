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

// Expand intersection bounds (top 25%, bottom 50%) to pre-translate sections before they enter the viewport.
const PRELOAD_ROOT_MARGIN = "25% 0px 50% 0px";

export default (props: InTextTranslatorProps) => {
	const { settings } = useSettings();
	const websiteRule = useWebsiteRule();
	const [sections, setSections] = createSignal<DOMSection[]>([]);
	const sectionSet = new Set<DOMSection>();

	const isEnabled = createMemo(() => props.enabled ?? true);
	usePageStyles(isEnabled);
	const filterInteractive = createMemo(
		() => websiteRule.filterInteractive ?? settings.translate.filterInteractive,
	);
	const translateFullPage = createMemo(
		() => websiteRule.translateFullPage ?? settings.translate.translateFullPage,
	);

	const handleClear = () => {
		sectionSet.clear();
		setSections([]);
	};

	const handleRemove = (section: DOMSection) => {
		if (!sectionSet.delete(section)) return;
		setSections((prev) => prev.filter((item) => item !== section));
	};

	const handleAdd = (section: DOMSection) => {
		if (sectionSet.has(section)) return;
		sectionSet.add(section);
		setSections((prev) => [...prev, section]);
	};

	createEffect(
		() => [isEnabled(), filterInteractive(), translateFullPage()] as const,
		([enabled, shouldFilter, fullPage]) => {
			if (!enabled) {
				handleClear();
				return;
			}

			const abortController = new AbortController();
			const [listenIntersectionOrRemove, listenRemove, disconnect] =
				createNodeObserver(
					fullPage ? undefined : { rootMargin: PRELOAD_ROOT_MARGIN },
				);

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
				handleClear();
			};
		},
	);

	return (
		<BatchInTextTranslation sections={sections()} onDelete={handleRemove} />
	);
};
