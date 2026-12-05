import { Check, Loader } from "@lucide/solid";
import { createSignal, onCleanup, Show } from "solid-js";
import { browser } from "#imports";
import { Button } from "~/components/Button";
import { onElementEvent } from "~/hooks/interactions";
import { useProgressIndicator } from "~/hooks/progress-indicator";
import { useSettings } from "~/hooks/settings";
import { DATA_PREVENT_SCROLL } from "~/utils/constants";
import { t } from "~/utils/i18n";

export interface FloatingBallProps {
	translateEnabled: boolean;
	onSwitch: () => void;
}

const clampVh = (vh: number) => Math.max(5, Math.min(92, vh));

export default (props: FloatingBallProps) => {
	const { settings, updateSettings } = useSettings();
	const { counter } = useProgressIndicator();

	const [topVh, setTopVh] = createSignal(
		() => settings.interactions.floatingBallPosition.top,
	);
	const [sideOverride, setSideOverride] = createSignal<"left" | "right" | null>(
		null,
	);
	const [dragging, setDragging] = createSignal(false);

	const activeSide = () =>
		sideOverride() ?? settings.interactions.floatingBallPosition.side;

	let activeCleanup: (() => void) | undefined;
	onCleanup(() => activeCleanup?.());

	const beginDrag = (startX: number, startY: number) => {
		activeCleanup?.();
		const initialTopPx = (topVh() / 100) * window.innerHeight;
		let moved = false;

		const handleMove = (clientX: number, clientY: number) => {
			if (!moved) {
				const dist = Math.hypot(clientX - startX, clientY - startY);
				if (dist <= 4) return;
				moved = true;
				setDragging(true);
				document.documentElement.setAttribute(DATA_PREVENT_SCROLL, "");
			}

			const nextVh = clampVh(
				((initialTopPx + (clientY - startY)) / window.innerHeight) * 100,
			);
			const nextSide: "left" | "right" =
				clientX < window.innerWidth / 2 ? "left" : "right";
			setTopVh(nextVh);
			setSideOverride(nextSide);
		};

		const onMouseMove = (e: MouseEvent) => handleMove(e.clientX, e.clientY);
		const onTouchMove = (e: TouchEvent) => {
			const touch = e.touches[0];
			if (touch) handleMove(touch.clientX, touch.clientY);
		};

		const cleanup = () => {
			document.removeEventListener("mousemove", onMouseMove);
			document.removeEventListener("mouseup", finish);
			document.removeEventListener("touchmove", onTouchMove);
			document.removeEventListener("touchend", finish);
			document.documentElement.removeAttribute(DATA_PREVENT_SCROLL);
			activeCleanup = undefined;
		};

		const finish = () => {
			cleanup();
			if (moved) {
				const finalTop = clampVh(topVh());
				const finalSide = activeSide();
				setDragging(false);
				setSideOverride(null);
				updateSettings((draft) => {
					draft.interactions.floatingBallPosition.top = Math.round(finalTop);
					draft.interactions.floatingBallPosition.side = finalSide;
				});
			} else {
				props.onSwitch();
			}
		};

		document.addEventListener("mousemove", onMouseMove);
		document.addEventListener("mouseup", finish);
		document.addEventListener("touchmove", onTouchMove, { passive: true });
		document.addEventListener("touchend", finish);
		activeCleanup = cleanup;
	};

	const onMouseDown = onElementEvent("mousedown", (e) => {
		if (e.button !== 0) return;
		e.preventDefault();
		beginDrag(e.clientX, e.clientY);
	});

	const onTouchStart = onElementEvent(
		"touchstart",
		(e) => {
			const touch = e.touches[0];
			if (touch) beginDrag(touch.clientX, touch.clientY);
		},
		{ passive: true },
	);

	return (
		<div
			class={[
				"pt-floating-ball",
				`pt-floating-ball--${activeSide()}`,
				{ "pt-floating-ball--dragging": dragging() },
			]}
			style={{ top: `${topVh()}vh` }}
		>
			<Button
				ref={[onMouseDown, onTouchStart]}
				circle
				iconOnly
				aria-label={t("common.floatingBallIcon")}
				aria-pressed={props.translateEnabled ? "true" : "false"}
				class={[
					"pt-floating-ball__btn",
					{
						"pt-floating-ball__btn--active": props.translateEnabled,
						"pt-floating-ball__btn--dragging": dragging(),
					},
				]}
				onKeyDown={(e) => {
					if (e.key === "Enter" || e.key === " ") {
						e.preventDefault();
						props.onSwitch();
					}
				}}
			>
				<span class="pt-floating-ball__media">
					<img
						src={browser.runtime.getURL("/icons/48.png")}
						alt=""
						class="pt-floating-ball__icon"
					/>
				</span>
				<Show when={props.translateEnabled || counter() > 0}>
					<span
						class={[
							"pt-floating-ball__status",
							`pt-floating-ball__status--${activeSide()}`,
							{ "pt-floating-ball__status--loading": counter() > 0 },
						]}
						aria-hidden="true"
					>
						<Show
							when={counter() > 0}
							fallback={<Check size={9} strokeWidth={2.5} />}
						>
							<Loader
								size={9}
								strokeWidth={2.25}
								class="pt-floating-ball__spin"
							/>
						</Show>
					</span>
				</Show>
			</Button>
		</div>
	);
};
