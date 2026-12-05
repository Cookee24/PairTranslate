import { type Accessor, createEffect } from "solid-js";
import {
	DATA_GRABBING_CONTAINER,
	DATA_PREVENT_SCROLL,
} from "~/utils/constants";

interface SavedStyleProperty {
	value: string;
	priority: string;
}

const dragLockState = {
	preventScrollCount: 0,
	grabbingCount: 0,
	savedOverflow: null as SavedStyleProperty | null,
	savedCursor: null as SavedStyleProperty | null,
	savedUserSelect: null as SavedStyleProperty | null,
};

function saveAndSetImportant(
	style: CSSStyleDeclaration,
	prop: string,
	value: string,
): SavedStyleProperty {
	const saved: SavedStyleProperty = {
		value: style.getPropertyValue(prop),
		priority: style.getPropertyPriority(prop),
	};
	style.setProperty(prop, value, "important");
	return saved;
}

function restoreStyleProperty(
	style: CSSStyleDeclaration,
	prop: string,
	saved: SavedStyleProperty | null,
) {
	if (saved?.value) {
		style.setProperty(prop, saved.value, saved.priority);
	} else {
		style.removeProperty(prop);
	}
}

/**
 * Acquires reference-counted document drag styles without leaving persistent
 * stylesheets in the host page head before translation is enabled.
 */
export function acquireDragLock(options: {
	preventScroll?: boolean;
	grabbing?: boolean;
}): () => void {
	const root = document.documentElement;
	const { preventScroll = false, grabbing = false } = options;

	if (preventScroll) {
		if (dragLockState.preventScrollCount === 0) {
			dragLockState.savedOverflow = saveAndSetImportant(
				root.style,
				"overflow",
				"hidden",
			);
			root.setAttribute(DATA_PREVENT_SCROLL, "");
		}
		dragLockState.preventScrollCount += 1;
	}

	if (grabbing) {
		if (dragLockState.grabbingCount === 0) {
			dragLockState.savedCursor = saveAndSetImportant(
				root.style,
				"cursor",
				"grabbing",
			);
			dragLockState.savedUserSelect = saveAndSetImportant(
				root.style,
				"user-select",
				"none",
			);
			root.setAttribute(DATA_GRABBING_CONTAINER, "");
		}
		dragLockState.grabbingCount += 1;
	}

	let released = false;
	return () => {
		if (released) return;
		released = true;

		if (preventScroll) {
			dragLockState.preventScrollCount = Math.max(
				0,
				dragLockState.preventScrollCount - 1,
			);
			if (dragLockState.preventScrollCount === 0) {
				root.removeAttribute(DATA_PREVENT_SCROLL);
				restoreStyleProperty(
					root.style,
					"overflow",
					dragLockState.savedOverflow,
				);
				dragLockState.savedOverflow = null;
			}
		}

		if (grabbing) {
			dragLockState.grabbingCount = Math.max(
				0,
				dragLockState.grabbingCount - 1,
			);
			if (dragLockState.grabbingCount === 0) {
				root.removeAttribute(DATA_GRABBING_CONTAINER);
				restoreStyleProperty(root.style, "cursor", dragLockState.savedCursor);
				restoreStyleProperty(
					root.style,
					"user-select",
					dragLockState.savedUserSelect,
				);
				dragLockState.savedCursor = null;
				dragLockState.savedUserSelect = null;
			}
		}
	};
}

export function clickOutside(
	handler: () => void,
	enabled: Accessor<boolean> = () => true,
): (el: Element) => void {
	let el: Element | undefined;

	createEffect(enabled, (isEnabled) => {
		if (!isEnabled) return;

		const onPointerDown = (event: MouseEvent | TouchEvent) => {
			if (el?.isConnected && !event.composedPath().includes(el)) {
				handler();
			}
		};

		document.addEventListener("mousedown", onPointerDown, { passive: true });
		document.addEventListener("touchstart", onPointerDown, { passive: true });
		return () => {
			document.removeEventListener("mousedown", onPointerDown);
			document.removeEventListener("touchstart", onPointerDown);
		};
	});

	return (nextEl: Element) => {
		el = nextEl;
	};
}

export function onElementEvent<K extends keyof HTMLElementEventMap>(
	type: K,
	handler: (event: HTMLElementEventMap[K]) => void,
	options?: AddEventListenerOptions,
): (el: Element) => void {
	return (el: Element) => {
		el.addEventListener(type, handler as EventListener, options);
	};
}

const FOCUSABLE_SELECTOR = [
	"a[href]",
	"button:not([disabled])",
	"input:not([disabled])",
	"select:not([disabled])",
	"textarea:not([disabled])",
	"[tabindex]:not([tabindex='-1'])",
].join(", ");

export function focusTrap(
	enabled: Accessor<boolean> = () => true,
): (el: HTMLElement) => void {
	return (el: HTMLElement) => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (!enabled() || event.key !== "Tab") return;

			const focusables = Array.from(
				el.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
			).filter((node) => node.offsetParent !== null);
			if (focusables.length === 0) return;

			const first = focusables[0];
			const last = focusables[focusables.length - 1];
			if (!first || !last) return;

			const root = el.getRootNode();
			const active =
				root instanceof ShadowRoot
					? (root.activeElement as HTMLElement | null)
					: (document.activeElement as HTMLElement | null);

			if (event.shiftKey && (active === first || !el.contains(active))) {
				event.preventDefault();
				last.focus();
			} else if (!event.shiftKey && (active === last || !el.contains(active))) {
				event.preventDefault();
				first.focus();
			}
		};

		el.addEventListener("keydown", handleKeyDown);
	};
}

export function blinkHighlight(element: Element, times = 1): void {
	if (
		typeof window !== "undefined" &&
		window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
	) {
		return;
	}
	if (typeof element.animate !== "function") return;

	element.animate(
		[
			{ backgroundColor: "rgba(61, 77, 183, 0.22)" },
			{ backgroundColor: "transparent" },
		],
		{
			duration: 420,
			iterations: times,
			easing: "ease-out",
		},
	);
}
