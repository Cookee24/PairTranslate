import { createEffect, createSignal } from "solid-js";
import { useSettings } from "~/hooks/settings";
import { useWebsiteRule } from "~/hooks/website-rule";
import { selectionListener } from "../selection";
import type { SelectEvent } from "../types";
import Tip from "./Tip";

export default () => {
	const { settings } = useSettings();
	const websiteRule = useWebsiteRule();
	const [selectEvent, setSelectionEvent] = createSignal<SelectEvent>();

	createEffect(
		() =>
			settings.general.enabled &&
			(websiteRule.selectionPopupEnabled ??
				settings.interactions.selectionPopupEnabled),
		(active) => {
			if (!active) {
				setSelectionEvent(undefined);
				return;
			}

			const listener = selectionListener();
			let cancelled = false;

			void (async () => {
				try {
					for await (const event of listener) {
						if (cancelled) break;
						setSelectionEvent(event);
					}
				} catch (error) {
					if (!cancelled) {
						console.debug("Selection listener stopped:", error);
					}
				}
			})();

			return () => {
				cancelled = true;
				void listener.return?.();
			};
		},
	);

	return (
		<Tip event={selectEvent()} onDismiss={() => setSelectionEvent(undefined)} />
	);
};
