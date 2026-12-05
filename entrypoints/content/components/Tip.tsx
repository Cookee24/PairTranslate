import { Languages, Lightbulb } from "@lucide/solid";
import { createEffect, createSignal, Show } from "solid-js";
import { Button } from "~/components/Button";
import { Tooltip } from "~/components/Tooltip";
import { clickOutside } from "~/hooks/interactions";
import { useSettings } from "~/hooks/settings";
import { t } from "~/utils/i18n";
import { extractContextFromSelection } from "../context/select";
import type { Position, SelectEvent } from "../types";
import FloatTranslation from "./FloatTranslation";
import { usePopup } from "./Popup";

export interface TipProps {
	event?: SelectEvent;
	onDismiss?: () => void;
}

export default (props: TipProps) => {
	const { addPopup } = usePopup();
	const { settings } = useSettings();

	const [visible, setVisible] = createSignal(false);
	const [pos, setPos] = createSignal<Position>({ x: 0, y: 0 });
	let barEl: HTMLDivElement | undefined;

	const clampPosition = (raw: Position): Position => {
		const width = barEl?.getBoundingClientRect().width || 72;
		const height = barEl?.getBoundingClientRect().height || 34;
		return {
			x: Math.max(8, Math.min(raw.x + 8, window.innerWidth - width - 8)),
			y: Math.max(8, Math.min(raw.y + 8, window.innerHeight - height - 8)),
		};
	};

	createEffect(
		() => props.event,
		(ev) => {
			if (!ev) {
				setVisible(false);
				return;
			}
			setVisible(true);
			requestAnimationFrame(() => {
				setPos(clampPosition(ev.position));
			});
		},
	);

	const dismiss = () => {
		setVisible(false);
		props.onDismiss?.();
	};

	const outsideRef = clickOutside(dismiss, visible);

	const handleAction = (mode: "translate" | "explain") => {
		const ev = props.event;
		if (!ev) return;
		const textContext = extractContextFromSelection(ev.selection);
		const launchPos = pos();
		dismiss();
		if (!textContext?.text) return;

		addPopup({
			x: launchPos.x,
			y: launchPos.y,
			pinned: settings.interactions.autoPin,
			content: () => <FloatTranslation mode={mode} textContext={textContext} />,
		});
	};

	return (
		<Show when={visible()}>
			<div
				ref={[(el) => (barEl = el), outsideRef]}
				class="pt-tip-bar"
				style={{
					left: `${pos().x}px`,
					top: `${pos().y}px`,
					"z-index": "2147483640",
				}}
			>
				<Tooltip tip={t("actions.translate")} position="bottom">
					<Button
						size="xs"
						variant="ghost"
						iconOnly
						circle
						aria-label={t("actions.translate")}
						onClick={() => handleAction("translate")}
					>
						<Languages size={14} strokeWidth={1.75} aria-hidden="true" />
					</Button>
				</Tooltip>

				<Tooltip tip={t("actions.explain")} position="bottom">
					<Button
						size="xs"
						variant="ghost"
						iconOnly
						circle
						aria-label={t("actions.explain")}
						onClick={() => handleAction("explain")}
					>
						<Lightbulb size={14} strokeWidth={1.75} aria-hidden="true" />
					</Button>
				</Tooltip>
			</div>
		</Show>
	);
};
