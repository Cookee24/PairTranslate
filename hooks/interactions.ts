import { type Accessor, createEffect, createSignal } from "solid-js";

export function clickOutside(
	handler: () => void,
	enabled: Accessor<boolean> = () => true,
): (el: Element) => void {
	const [element, setElement] = createSignal<Element>();

	createEffect(
		() => [element(), enabled()] as const,
		([el, isEnabled]) => {
			if (!el || !isEnabled) return;

			const onPointerDown = (event: MouseEvent | TouchEvent) => {
				if (!event.composedPath().includes(el)) {
					handler();
				}
			};

			document.addEventListener("mousedown", onPointerDown, { passive: true });
			document.addEventListener("touchstart", onPointerDown, { passive: true });
			return () => {
				document.removeEventListener("mousedown", onPointerDown);
				document.removeEventListener("touchstart", onPointerDown);
			};
		},
	);

	return (el: Element) => setElement(el);
}

export function onElementEvent<K extends keyof HTMLElementEventMap>(
	type: K,
	handler: (event: HTMLElementEventMap[K]) => void,
	options?: AddEventListenerOptions,
): (el: Element) => void {
	const [element, setElement] = createSignal<Element>();

	createEffect(
		() => element(),
		(el) => {
			if (!el) return;
			const listener = handler as EventListener;
			el.addEventListener(type, listener, options);
			return () => {
				el.removeEventListener(type, listener, options);
			};
		},
	);

	return (el: Element) => setElement(el);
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
	const [element, setElement] = createSignal<HTMLElement>();

	createEffect(
		() => [element(), enabled()] as const,
		([el, isEnabled]) => {
			if (!el || !isEnabled) return;

			const handleKeyDown = (event: KeyboardEvent) => {
				if (event.key !== "Tab") return;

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
				} else if (
					!event.shiftKey &&
					(active === last || !el.contains(active))
				) {
					event.preventDefault();
					first.focus();
				}
			};

			el.addEventListener("keydown", handleKeyDown);
			return () => el.removeEventListener("keydown", handleKeyDown);
		},
	);

	return (el: HTMLElement) => setElement(el);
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
