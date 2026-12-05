import { Gauge, Hash, Layers, Timer, Zap } from "@lucide/solid";
import { createMemo, For, Show } from "solid-js";
import { Badge } from "~/components/Badge";
import { Tooltip } from "~/components/Tooltip";
import { t } from "~/utils/i18n";
import type { QueueControlSettings, QueueOverride } from "~/utils/settings/def";

export interface QueueSummaryProps {
	queue?: QueueOverride;
	defaults: QueueControlSettings;
	class?: string;
}

const QUEUE_FIELDS = [
	{
		key: "requestConcurrency",
		labelKey: "settings.flowControl.requestConcurrency",
		icon: () => <Zap size={11} strokeWidth={1.75} aria-hidden="true" />,
	},
	{
		key: "tokensPerMinute",
		labelKey: "settings.flowControl.tokensPerMinute",
		icon: () => <Timer size={11} strokeWidth={1.75} aria-hidden="true" />,
	},
	{
		key: "maxBatchSize",
		labelKey: "settings.flowControl.maxBatchSize",
		icon: () => <Layers size={11} strokeWidth={1.75} aria-hidden="true" />,
	},
	{
		key: "maxTokensPerBatch",
		labelKey: "settings.flowControl.maxTokensPerBatch",
		icon: () => <Hash size={11} strokeWidth={1.75} aria-hidden="true" />,
	},
] as const;

export const QueueSummary = (props: QueueSummaryProps) => {
	const overrideCount = createMemo(() => {
		const queue = props.queue;
		if (!queue) return 0;
		return QUEUE_FIELDS.filter((field) => queue[field.key] !== undefined)
			.length;
	});

	return (
		<div class={["pt-row", props.class]}>
			<Show
				when={overrideCount() > 0}
				fallback={
					<Tooltip tip={t("settings.services.flowControl.usingGlobal")}>
						<Badge variant="neutral" size="xs">
							<Gauge size={11} strokeWidth={1.75} aria-hidden="true" />
							<span>{t("settings.services.flowControl.inheritedBadge")}</span>
						</Badge>
					</Tooltip>
				}
			>
				<Tooltip
					tip={t("settings.services.flowControl.overrideCount", [
						String(overrideCount()),
					])}
				>
					<span
						class="pt-queue-summary__icon"
						role="img"
						aria-label={t("settings.services.flowControl.title")}
					>
						<Gauge size={13} strokeWidth={1.75} aria-hidden="true" />
					</span>
				</Tooltip>

				<For each={QUEUE_FIELDS} keyed={false}>
					{(field) => {
						const overrideVal = () => props.queue?.[field().key];
						const fallbackVal = () => props.defaults[field().key];
						const isCustom = () => overrideVal() !== undefined;
						const displayVal = () =>
							(overrideVal() ?? fallbackVal()).toLocaleString();
						const tip = () => `${t(field().labelKey)}: ${displayVal()}`;
						return (
							<Tooltip tip={tip()}>
								<Badge
									variant={isCustom() ? "accent" : "neutral"}
									outline={!isCustom()}
									size="xs"
									aria-label={tip()}
								>
									{field().icon()}
									<span class="pt-tabular">{displayVal()}</span>
								</Badge>
							</Tooltip>
						);
					}}
				</For>
			</Show>
		</div>
	);
};
