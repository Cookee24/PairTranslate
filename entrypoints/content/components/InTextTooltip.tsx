import { Check, Copy, RotateCcw, Trash2 } from "@lucide/solid";
import { createEffect, createSignal, Show } from "solid-js";
import { Button } from "~/components/Button";
import { Tooltip } from "~/components/Tooltip";
import { onElementEvent } from "~/hooks/interactions";
import { t } from "~/utils/i18n";
import type { Position } from "../types";

export interface InTextTooltipProps {
	pos?: Position;
	show: boolean;
	error?: string;
	ref?: (el: HTMLDivElement | undefined) => void;
	onCopy?: () => void;
	onRetry?: () => void;
	onDelete?: () => void;
	onMouseEnter?: () => void;
	onMouseLeave?: () => void;
}

export default (props: InTextTooltipProps) => {
	let menuEl: HTMLDivElement | undefined;
	const [copied, setCopied] = createSignal(false);
	const [clampedPos, setClampedPos] = createSignal<Position>({ x: 0, y: 0 });

	createEffect(
		() => [props.show, props.pos] as const,
		([visible, rawPos]) => {
			if (!visible || !rawPos) return;
			const rect = menuEl?.getBoundingClientRect();
			const width = rect?.width ?? 108;
			const height = rect?.height ?? 36;
			const x = Math.max(
				8,
				Math.min(rawPos.x - width / 2, window.innerWidth - width - 8),
			);
			const y =
				rawPos.y - height - 8 >= 8
					? rawPos.y - height - 8
					: Math.min(rawPos.y + 18, window.innerHeight - height - 8);
			setClampedPos({ x, y });
		},
	);

	const handleCopy = () => {
		props.onCopy?.();
		setCopied(true);
		window.setTimeout(() => setCopied(false), 1200);
	};

	const onEnter = onElementEvent("mouseenter", () => props.onMouseEnter?.());
	const onLeave = onElementEvent("mouseleave", () => props.onMouseLeave?.());

	return (
		<Show when={props.show && props.pos}>
			<div
				ref={[
					(el) => {
						menuEl = el;
						props.ref?.(el);
					},
					onEnter,
					onLeave,
				]}
				class="pt-intext-tooltip"
				style={{
					left: `${clampedPos().x}px`,
					top: `${clampedPos().y}px`,
				}}
			>
				<div class="pt-menu pt-menu--horizontal pt-menu--sm">
					<Tooltip tip={t("actions.copyAsMarkdown")} position="top">
						<Button
							size="xs"
							variant="ghost"
							iconOnly
							aria-label={t("actions.copyAsMarkdown")}
							onClick={handleCopy}
						>
							<Show
								when={copied()}
								fallback={
									<Copy size={13} strokeWidth={1.75} aria-hidden="true" />
								}
							>
								<Check size={13} strokeWidth={1.75} aria-hidden="true" />
							</Show>
						</Button>
					</Tooltip>

					<Tooltip tip={props.error ?? t("common.retry")} position="top">
						<Button
							size="xs"
							variant={props.error ? "danger" : "ghost"}
							iconOnly
							aria-label={t("common.retry")}
							onClick={() => props.onRetry?.()}
						>
							<RotateCcw size={13} strokeWidth={1.75} aria-hidden="true" />
						</Button>
					</Tooltip>

					<Tooltip tip={t("common.delete")} position="top">
						<Button
							size="xs"
							variant="ghost"
							iconOnly
							aria-label={t("common.delete")}
							onClick={() => props.onDelete?.()}
						>
							<Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
						</Button>
					</Tooltip>
				</div>
			</div>
		</Show>
	);
};
