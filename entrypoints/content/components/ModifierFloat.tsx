import {
	createEffect,
	createMemo,
	createSignal,
	onCleanup,
	Show,
} from "solid-js";
import { createModifierKey } from "~/hooks/keyboard-shortcut";
import { useMousePosition } from "~/hooks/mouse";
import { useSettings } from "~/hooks/settings";
import { DATA_CONTAINER, DATA_PREVENT_SCROLL } from "~/utils/constants";
import { isInput } from "~/utils/is-input";
import { getBaseModifierKey, isTripleModifierKey } from "~/utils/modifier";
import type { DOMSection } from "~/utils/parser/types";
import {
	type SelectionBox,
	shouldIncludeElementAtPoint,
	shouldIncludeElementInSelectionBox,
} from "~/utils/selection";
import { getDomListener } from "../parser";

export interface ModifierFloatProps {
	onSelect?: (sections: DOMSection[]) => void;
}

const collectSectionsInBox = async (
	box: SelectionBox,
): Promise<DOMSection[]> => {
	const results: DOMSection[] = [];
	const listener = await getDomListener(window.location.hostname, {
		filterInteractive: false,
		listenNew: false,
	});
	const isPoint = box.width < 5 && box.height < 5;
	const point = { x: box.x, y: box.y };

	for await (const section of listener) {
		const targetEl =
			section[0] instanceof Element ? section[0] : section[0].parentElement;
		if (!targetEl) continue;
		const matched = isPoint
			? shouldIncludeElementAtPoint(targetEl, point)
			: shouldIncludeElementInSelectionBox(targetEl, box);
		if (matched) {
			results.push(section);
		}
	}
	return results;
};

export default (props: ModifierFloatProps) => {
	const { settings } = useSettings();
	const mousePos = useMousePosition();

	const modifierSetting = createMemo(
		() => settings.interactions.selectionTranslateModifier,
	);
	const isTripleMode = createMemo(() => isTripleModifierKey(modifierSetting()));
	const baseKey = createMemo(() => getBaseModifierKey(modifierSetting()));
	const isModifierHeld = createModifierKey(() =>
		isTripleMode() ? undefined : baseKey(),
	);

	const [tripleActive, setTripleActive] = createSignal(false);
	const [dragBox, setDragBox] = createSignal<SelectionBox | null>(null);

	createEffect(
		() => [isTripleMode(), baseKey()] as const,
		([triple, targetKey]) => {
			if (!triple || !targetKey) {
				setTripleActive(false);
				return;
			}

			let tapCount = 0;
			let timer: ReturnType<typeof setTimeout> | undefined;

			const onKeyDown = (e: KeyboardEvent) => {
				if (e.repeat) return;
				if (e.key === "Escape") {
					setTripleActive(false);
					tapCount = 0;
					return;
				}
				if (e.key !== targetKey) {
					tapCount = 0;
					return;
				}
				tapCount += 1;
				if (timer) clearTimeout(timer);
				timer = setTimeout(() => {
					tapCount = 0;
				}, 600);
				if (tapCount >= 3) {
					tapCount = 0;
					setTripleActive((prev) => !prev);
				}
			};

			document.addEventListener("keydown", onKeyDown);
			return () => {
				if (timer) clearTimeout(timer);
				document.removeEventListener("keydown", onKeyDown);
				setTripleActive(false);
			};
		},
	);

	const isActive = createMemo(() =>
		isTripleMode() ? tripleActive() : isModifierHeld(),
	);

	// Translate the text element under the cursor when a held modifier key is
	// released without any mouse button/wheel input or other key combos.
	createEffect(
		() => [isTripleMode(), baseKey()] as const,
		([triple, targetKey]) => {
			if (triple || !targetKey) return;

			let holding = false;
			let hadMouseInput = false;
			let hadOtherKey = false;

			const resetHold = () => {
				holding = false;
				hadMouseInput = false;
				hadOtherKey = false;
			};

			const onKeyDown = (e: KeyboardEvent) => {
				if (e.key === targetKey) {
					if (!holding && !e.repeat) {
						holding = true;
						hadMouseInput = false;
						hadOtherKey = false;
					}
					return;
				}
				if (holding) {
					hadOtherKey = true;
				}
			};

			const onMouseInput = () => {
				if (holding) {
					hadMouseInput = true;
				}
			};

			const onKeyUp = (e: KeyboardEvent) => {
				if (e.key !== targetKey) return;
				const shouldTranslate = holding && !hadMouseInput && !hadOtherKey;
				resetHold();
				if (!shouldTranslate) return;

				const pos = mousePos();
				if (!pos.known) return;

				const underCursor = document.elementFromPoint(pos.x, pos.y);
				if (
					underCursor instanceof Element &&
					(isInput(underCursor as HTMLElement) ||
						underCursor.closest(`[${DATA_CONTAINER}]`))
				) {
					return;
				}

				void collectSectionsInBox({
					x: pos.x + window.scrollX,
					y: pos.y + window.scrollY,
					width: 0,
					height: 0,
				}).then((sections) => {
					if (sections.length > 0) {
						props.onSelect?.(sections);
					}
				});
			};

			document.addEventListener("keydown", onKeyDown, true);
			document.addEventListener("keyup", onKeyUp, true);
			window.addEventListener("mousedown", onMouseInput, true);
			window.addEventListener("mouseup", onMouseInput, true);
			window.addEventListener("wheel", onMouseInput, {
				capture: true,
				passive: true,
			});
			window.addEventListener("contextmenu", onMouseInput, true);
			window.addEventListener("blur", resetHold);

			return () => {
				resetHold();
				document.removeEventListener("keydown", onKeyDown, true);
				document.removeEventListener("keyup", onKeyUp, true);
				window.removeEventListener("mousedown", onMouseInput, true);
				window.removeEventListener("mouseup", onMouseInput, true);
				window.removeEventListener("wheel", onMouseInput, true);
				window.removeEventListener("contextmenu", onMouseInput, true);
				window.removeEventListener("blur", resetHold);
			};
		},
	);

	let activeDragCleanup: (() => void) | undefined;
	onCleanup(() => activeDragCleanup?.());

	createEffect(isActive, (active) => {
		if (!active) {
			setDragBox(null);
			return;
		}

		const onMouseDown = (e: MouseEvent) => {
			if (e.button !== 0) return;
			const target = e.target as HTMLElement | null;
			if (!target) return;
			if (isInput(target) || target.closest(`[${DATA_CONTAINER}]`)) return;

			e.preventDefault();
			e.stopPropagation();

			const startX = e.clientX;
			const startY = e.clientY;
			document.documentElement.setAttribute(DATA_PREVENT_SCROLL, "");
			setDragBox({ x: startX, y: startY, width: 0, height: 0 });

			const onMouseMove = (ev: MouseEvent) => {
				const x = Math.min(startX, ev.clientX);
				const y = Math.min(startY, ev.clientY);
				const width = Math.abs(ev.clientX - startX);
				const height = Math.abs(ev.clientY - startY);
				setDragBox({ x, y, width, height });
			};

			const cleanup = () => {
				document.removeEventListener("mousemove", onMouseMove);
				document.removeEventListener("mouseup", onMouseUp, true);
				document.documentElement.removeAttribute(DATA_PREVENT_SCROLL);
				setDragBox(null);
				activeDragCleanup = undefined;
			};

			const onMouseUp = (ev: MouseEvent) => {
				ev.preventDefault();
				ev.stopPropagation();

				const x = Math.min(startX, ev.clientX) + window.scrollX;
				const y = Math.min(startY, ev.clientY) + window.scrollY;
				const width = Math.abs(ev.clientX - startX);
				const height = Math.abs(ev.clientY - startY);
				cleanup();

				if (isTripleMode()) {
					setTripleActive(false);
				}

				void collectSectionsInBox({ x, y, width, height }).then((sections) => {
					if (sections.length > 0) {
						props.onSelect?.(sections);
					}
				});
			};

			document.addEventListener("mousemove", onMouseMove);
			document.addEventListener("mouseup", onMouseUp, true);
			activeDragCleanup = cleanup;
		};

		document.addEventListener("mousedown", onMouseDown, true);
		return () => {
			document.removeEventListener("mousedown", onMouseDown, true);
			activeDragCleanup?.();
		};
	});

	return (
		<>
			<Show when={isActive() && mousePos().known}>
				<div
					class="pt-modifier-cursor"
					style={{
						left: `${mousePos().x - 13}px`,
						top: `${mousePos().y - 13}px`,
					}}
					aria-hidden="true"
				/>
			</Show>

			<Show when={dragBox()}>
				{(box) => (
					<div
						class="pt-selection-box"
						style={{
							left: `${box().x}px`,
							top: `${box().y}px`,
							width: `${box().width}px`,
							height: `${box().height}px`,
						}}
						aria-hidden="true"
					/>
				)}
			</Show>
		</>
	);
};
