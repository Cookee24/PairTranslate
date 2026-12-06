import { createEffect } from "solid-js";
import { useSettings } from "~/hooks/settings";
import { useWebsiteRule } from "~/hooks/website-rule";
import type { DOMSection } from "~/utils/parser/types";
import {
	type SelectionPoint,
	shouldIncludeElementAtPoint,
} from "~/utils/selection";
import { getDomListener } from "../parser";

export interface TripleTouchProps {
	onSelect?: (sections: DOMSection[]) => void;
}

const findSectionsAtPoint = async (
	point: SelectionPoint,
): Promise<DOMSection[]> => {
	const results: DOMSection[] = [];
	const listener = await getDomListener(window.location.hostname, {
		filterInteractive: false,
		listenNew: false,
	});
	for await (const section of listener) {
		const targetEl =
			section[0] instanceof Element ? section[0] : section[0].parentElement;
		if (targetEl && shouldIncludeElementAtPoint(targetEl, point)) {
			results.push(section);
		}
	}
	return results;
};

export default (props: TripleTouchProps) => {
	const { settings } = useSettings();
	const websiteRule = useWebsiteRule();

	createEffect(
		() =>
			websiteRule.selectionTranslateEnabled ??
			settings.interactions.selectionTranslateEnabled,
		(enabled) => {
			if (!enabled) return;

			let tapCount = 0;
			let lastPos: SelectionPoint | undefined;
			let resetTimer: ReturnType<typeof setTimeout> | undefined;

			const onTouchEnd = (e: TouchEvent) => {
				if (e.changedTouches.length !== 1) {
					tapCount = 0;
					return;
				}
				const touch = e.changedTouches[0];
				if (!touch) return;
				const cur: SelectionPoint = {
					x: touch.clientX + window.scrollX,
					y: touch.clientY + window.scrollY,
				};

				if (lastPos && Math.hypot(cur.x - lastPos.x, cur.y - lastPos.y) <= 40) {
					tapCount += 1;
				} else {
					tapCount = 1;
				}
				lastPos = cur;

				if (resetTimer) clearTimeout(resetTimer);
				resetTimer = setTimeout(() => {
					tapCount = 0;
				}, 500);

				if (tapCount >= 3) {
					tapCount = 0;
					void findSectionsAtPoint(cur).then((sections) => {
						if (sections.length > 0) {
							props.onSelect?.(sections);
						}
					});
				}
			};

			document.addEventListener("touchend", onTouchEnd, { passive: true });
			return () => {
				if (resetTimer) clearTimeout(resetTimer);
				document.removeEventListener("touchend", onTouchEnd);
			};
		},
	);

	return null;
};
