import {
	getDelegatedRoot,
	insert,
	installHostTagging,
	type JSX,
	registerDelegatedContainer,
	unregisterDelegatedContainer,
} from "@solidjs/web";
import {
	createEffect,
	createMemo,
	createRoot,
	getOwner,
	runWithOwner,
} from "solid-js";
import { DATA_CONTAINER, DATA_HIDE, DATA_TRANSLATED } from "~/utils/constants";
import type { DOMSection } from "~/utils/parser/types";

export function TranslateNodePortal(props: {
	section: DOMSection;
	ref?: (el: HTMLDivElement) => void;
	hideOriginal?: boolean;
	children: JSX.Element;
}) {
	const marker = document.createTextNode("");
	const owner = getOwner();
	const content = createMemo(() => props.children);

	createEffect(
		() => [props.section, props.hideOriginal] as const,
		([section, hideOriginal]) => {
			const [start, end] = section;
			const parent = start.parentElement;
			if (!parent) return;

			const container = document.createElement("div");
			container.setAttribute(DATA_CONTAINER, "");

			const restoreOriginal = hideOriginal ? hideNodes(start, end) : undefined;

			const ownerRoot = getDelegatedRoot(marker);
			if (ownerRoot && !ownerRoot.contains(container)) {
				registerDelegatedContainer(container, ownerRoot);
			}

			const dispose = runWithOwner(owner, () =>
				createRoot((d) => {
					installHostTagging();
					insert(container, content, undefined, undefined, {
						host: () => marker.parentNode,
					});
					return d;
				}),
			);

			parent.setAttribute(DATA_TRANSLATED, "");
			parent.insertBefore(container, end.nextSibling);
			props.ref?.(container);

			return () => {
				dispose();
				restoreOriginal?.();
				if (ownerRoot && !ownerRoot.contains(container)) {
					unregisterDelegatedContainer(container, ownerRoot);
				}
				parent.removeAttribute(DATA_TRANSLATED);
				container.remove();
			};
		},
	);

	return marker;
}

function hideNodes(start: Node, end: Node | null) {
	let current: Node | null = start;
	const elements: Element[] = [];
	const texts: [Text, string][] = [];

	while (current) {
		if (current instanceof Element) {
			current.setAttribute(DATA_HIDE, "");
			elements.push(current);
		} else if (current instanceof Text) {
			const originalText = current.data;
			current.data = "";
			texts.push([current, originalText]);
		}

		if (current === end) break;
		current = current.nextSibling;
	}

	return () => {
		for (const el of elements) {
			el.removeAttribute(DATA_HIDE);
		}
		for (const [textNode, originalText] of texts) {
			textNode.data = originalText;
		}
	};
}
