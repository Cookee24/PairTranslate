import { GripHorizontal, Pin, PinOff, X } from "@lucide/solid";
import type { JSX } from "@solidjs/web";
import {
	createContext,
	createEffect,
	createSignal,
	createStore,
	For,
	onCleanup,
	onSettled,
	useContext,
} from "solid-js";
import { Button } from "~/components/Button";
import { clickOutside, onElementEvent } from "~/hooks/interactions";
import {
	DATA_GRABBING_CONTAINER,
	DATA_PREVENT_SCROLL,
} from "~/utils/constants";
import { t } from "~/utils/i18n";
import type { PopupInstance } from "../types";

export interface PopupState extends PopupInstance {
	content: () => JSX.Element;
	zIndex: number;
}

export interface PopupActions {
	close: () => void;
	pin: () => void;
	unpin: () => void;
	setPosition: (x: number, y: number) => void;
	setSize: (width: number, height: number) => void;
}

export interface PopupContextValue {
	addPopup: (
		state?: Partial<Omit<PopupState, "id" | "zIndex">>,
	) => PopupActions;
	popups: PopupState[];
	removePopup: (id: string) => void;
	bringToFront: (id: string) => void;
	togglePin: (id: string) => void;
	movePopup: (id: string, x: number, y: number) => void;
	resizePopup: (id: string, width: number, height: number) => void;
}

const PopupContext = createContext<PopupContextValue>();

let nextZIndex = 10;

const clampPopup = (x: number, y: number, width: number, height: number) => {
	const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
	const vh = typeof window !== "undefined" ? window.innerHeight : 800;
	return {
		x: Math.max(12, Math.min(x, Math.max(12, vw - width - 12))),
		y: Math.max(12, Math.min(y, Math.max(12, vh - height - 12))),
	};
};

export const PopupProvider = (props: { children: JSX.Element }) => {
	const [popups, setPopups] = createStore<PopupState[]>([]);

	const removePopup = (id: string) => {
		setPopups((prev) => prev.filter((p) => p.id !== id));
	};

	const bringToFront = (id: string) => {
		setPopups((draft) => {
			const target = draft.find((p) => p.id === id);
			if (target) {
				target.zIndex = ++nextZIndex;
			}
		});
	};

	const togglePin = (id: string) => {
		setPopups((draft) => {
			const target = draft.find((p) => p.id === id);
			if (target) {
				target.pinned = !target.pinned;
			}
		});
	};

	const movePopup = (id: string, x: number, y: number) => {
		setPopups((draft) => {
			const target = draft.find((p) => p.id === id);
			if (target) {
				const c = clampPopup(x, y, target.width, target.height);
				target.x = c.x;
				target.y = c.y;
			}
		});
	};

	const resizePopup = (id: string, width: number, height: number) => {
		setPopups((draft) => {
			const target = draft.find((p) => p.id === id);
			if (target) {
				target.width = Math.max(280, width);
				target.height = Math.max(180, height);
			}
		});
	};

	const addPopup: PopupContextValue["addPopup"] = (input) => {
		const id = crypto.randomUUID();
		const width = input?.width ?? 400;
		const height = input?.height ?? 360;
		const clamped = clampPopup(input?.x ?? 24, input?.y ?? 24, width, height);

		const entry: PopupState = {
			id,
			x: clamped.x,
			y: clamped.y,
			width,
			height,
			pinned: input?.pinned ?? false,
			visible: input?.visible ?? true,
			zIndex: ++nextZIndex,
			content: input?.content ?? (() => null),
		};

		setPopups((draft) => {
			draft.push(entry);
		});

		return {
			close: () => removePopup(id),
			pin: () => {
				setPopups((draft) => {
					const target = draft.find((p) => p.id === id);
					if (target) target.pinned = true;
				});
			},
			unpin: () => {
				setPopups((draft) => {
					const target = draft.find((p) => p.id === id);
					if (target) target.pinned = false;
				});
			},
			setPosition: (x, y) => movePopup(id, x, y),
			setSize: (w, h) => resizePopup(id, w, h),
		};
	};

	return (
		<PopupContext
			value={{
				addPopup,
				popups,
				removePopup,
				bringToFront,
				togglePin,
				movePopup,
				resizePopup,
			}}
		>
			{props.children}
		</PopupContext>
	);
};

export const usePopup = (): PopupContextValue => {
	const ctx = useContext(PopupContext);
	if (!ctx) {
		throw new Error("usePopup must be used within a PopupProvider");
	}
	return ctx;
};

const PopupCard = (props: {
	popup: PopupState;
	onClose: () => void;
	onTogglePin: () => void;
	onMove: (x: number, y: number) => void;
	onResize: (w: number, h: number) => void;
	onFocus: () => void;
}) => {
	const [dragging, setDragging] = createSignal(false);
	const [resizing, setResizing] = createSignal(false);

	createEffect(
		() => dragging() || resizing(),
		(active) => {
			if (!active) return;
			document.documentElement.setAttribute(DATA_PREVENT_SCROLL, "");
			document.documentElement.setAttribute(DATA_GRABBING_CONTAINER, "");
			return () => {
				document.documentElement.removeAttribute(DATA_PREVENT_SCROLL);
				document.documentElement.removeAttribute(DATA_GRABBING_CONTAINER);
			};
		},
	);

	onSettled(() => {
		const handleEscape = (e: KeyboardEvent) => {
			if (e.key === "Escape" && !props.popup.pinned) {
				props.onClose();
			}
		};
		document.addEventListener("keydown", handleEscape);
		return () => document.removeEventListener("keydown", handleEscape);
	});

	const outsideRef = clickOutside(
		() => {
			if (!props.popup.pinned && !dragging() && !resizing()) {
				props.onClose();
			}
		},
		() => !props.popup.pinned,
	);

	let activeCleanup: (() => void) | undefined;
	onCleanup(() => activeCleanup?.());

	const startDrag = (startX: number, startY: number) => {
		activeCleanup?.();
		const initX = props.popup.x;
		const initY = props.popup.y;
		setDragging(true);

		const onMove = (cx: number, cy: number) => {
			props.onMove(initX + (cx - startX), initY + (cy - startY));
		};
		const onMouseMove = (ev: MouseEvent) => onMove(ev.clientX, ev.clientY);
		const onTouchMove = (ev: TouchEvent) => {
			const touch = ev.touches[0];
			if (touch) onMove(touch.clientX, touch.clientY);
		};
		const end = () => {
			setDragging(false);
			cleanup();
		};
		const cleanup = () => {
			document.removeEventListener("mousemove", onMouseMove);
			document.removeEventListener("mouseup", end);
			document.removeEventListener("touchmove", onTouchMove);
			document.removeEventListener("touchend", end);
			activeCleanup = undefined;
		};

		document.addEventListener("mousemove", onMouseMove);
		document.addEventListener("mouseup", end);
		document.addEventListener("touchmove", onTouchMove, { passive: true });
		document.addEventListener("touchend", end);
		activeCleanup = cleanup;
	};

	const startResize = (startX: number, startY: number) => {
		activeCleanup?.();
		const initW = props.popup.width;
		const initH = props.popup.height;
		setResizing(true);

		const onMove = (cx: number, cy: number) => {
			props.onResize(initW + (cx - startX), initH + (cy - startY));
		};
		const onMouseMove = (ev: MouseEvent) => onMove(ev.clientX, ev.clientY);
		const onTouchMove = (ev: TouchEvent) => {
			const touch = ev.touches[0];
			if (touch) onMove(touch.clientX, touch.clientY);
		};
		const end = () => {
			setResizing(false);
			cleanup();
		};
		const cleanup = () => {
			document.removeEventListener("mousemove", onMouseMove);
			document.removeEventListener("mouseup", end);
			document.removeEventListener("touchmove", onTouchMove);
			document.removeEventListener("touchend", end);
			activeCleanup = undefined;
		};

		document.addEventListener("mousemove", onMouseMove);
		document.addEventListener("mouseup", end);
		document.addEventListener("touchmove", onTouchMove, { passive: true });
		document.addEventListener("touchend", end);
		activeCleanup = cleanup;
	};

	const gripMouseDown = onElementEvent("mousedown", (e) => {
		e.preventDefault();
		startDrag(e.clientX, e.clientY);
	});
	const gripTouchStart = onElementEvent(
		"touchstart",
		(e) => {
			const touch = e.touches[0];
			if (touch) startDrag(touch.clientX, touch.clientY);
		},
		{ passive: true },
	);

	const resizeMouseDown = onElementEvent("mousedown", (e) => {
		e.preventDefault();
		startResize(e.clientX, e.clientY);
	});
	const resizeTouchStart = onElementEvent(
		"touchstart",
		(e) => {
			const touch = e.touches[0];
			if (touch) startResize(touch.clientX, touch.clientY);
		},
		{ passive: true },
	);

	const focusRef = onElementEvent("mousedown", () => props.onFocus());

	return (
		<div
			ref={[outsideRef, focusRef]}
			class="pt-float-popup"
			role="dialog"
			aria-label={t("meta.name")}
			style={{
				left: `${props.popup.x}px`,
				top: `${props.popup.y}px`,
				width: `${props.popup.width}px`,
				height: `${props.popup.height}px`,
				"z-index": String(props.popup.zIndex),
			}}
		>
			<div class="pt-float-popup__bar">
				<div class="pt-float-popup__ctrl">
					<Button
						size="xs"
						iconOnly
						variant={props.popup.pinned ? "primary" : "ghost"}
						aria-pressed={props.popup.pinned ? "true" : "false"}
						aria-label={
							props.popup.pinned ? t("actions.unpin") : t("actions.pin")
						}
						title={props.popup.pinned ? t("actions.unpin") : t("actions.pin")}
						onClick={props.onTogglePin}
					>
						{props.popup.pinned ? (
							<Pin size={13} strokeWidth={1.75} aria-hidden="true" />
						) : (
							<PinOff size={13} strokeWidth={1.75} aria-hidden="true" />
						)}
					</Button>
				</div>

				<div
					ref={[gripMouseDown, gripTouchStart]}
					aria-hidden="true"
					class={[
						"pt-float-popup__grip",
						{ "pt-float-popup__grip--dragging": dragging() },
					]}
				>
					<GripHorizontal size={14} strokeWidth={1.75} />
				</div>

				<div class="pt-float-popup__ctrl">
					<Button
						size="xs"
						iconOnly
						variant="ghost"
						aria-label={t("common.close")}
						title={t("common.close")}
						onClick={props.onClose}
					>
						<X size={13} strokeWidth={1.75} aria-hidden="true" />
					</Button>
				</div>
			</div>

			<div class="pt-float-popup__body">{props.popup.content()}</div>

			<div
				ref={[resizeMouseDown, resizeTouchStart]}
				aria-hidden="true"
				class="pt-float-popup__resize"
			>
				<svg
					width="10"
					height="10"
					viewBox="0 0 10 10"
					fill="none"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
				>
					<title>{t("common.resize")}</title>
					<path d="M9 1L1 9M9 5L5 9" />
				</svg>
			</div>
		</div>
	);
};

export const PopupRenderer = () => {
	const {
		popups,
		removePopup,
		bringToFront,
		togglePin,
		movePopup,
		resizePopup,
	} = usePopup();

	return (
		<For each={popups}>
			{(popup) => (
				<PopupCard
					popup={popup}
					onClose={() => removePopup(popup.id)}
					onFocus={() => bringToFront(popup.id)}
					onTogglePin={() => togglePin(popup.id)}
					onMove={(x, y) => movePopup(popup.id, x, y)}
					onResize={(w, h) => resizePopup(popup.id, w, h)}
				/>
			)}
		</For>
	);
};
