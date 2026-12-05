import { Gauge } from "@lucide/solid";
import { createMemo, For, Show } from "solid-js";
import { Badge } from "~/components/Badge";
import { MetricGrid, MetricItem } from "~/components/MetricGrid";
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
	},
	{
		key: "tokensPerMinute",
		labelKey: "settings.flowControl.tokensPerMinute",
	},
	{
		key: "maxBatchSize",
		labelKey: "settings.flowControl.maxBatchSize",
	},
	{
		key: "maxTokensPerBatch",
		labelKey: "settings.flowControl.maxTokensPerBatch",
	},
] as const;

export const QueueSummary = (props: QueueSummaryProps) => {
	const hasOverride = createMemo(() => {
		const queue = props.queue;
		if (!queue) return false;
		return QUEUE_FIELDS.some((field) => queue[field.key] !== undefined);
	});

	return (
		<div
			class={[
				"pt-queue-box",
				{ "pt-queue-box--compact": !hasOverride() },
				props.class,
			]}
		>
			<div class="pt-queue-box__head">
				<span class="pt-queue-box__title">
					<Gauge size={14} strokeWidth={1.75} aria-hidden="true" />
					<span>{t("settings.services.flowControl.title")}</span>
				</span>
				<Badge variant={hasOverride() ? "accent" : "neutral"} size="xs">
					{hasOverride()
						? t("settings.llmModal.customService")
						: t("settings.services.flowControl.usingGlobal")}
				</Badge>
			</div>

			<Show when={hasOverride()}>
				<MetricGrid>
					<For each={QUEUE_FIELDS} keyed={false}>
						{(field) => {
							const overrideVal = () => props.queue?.[field().key];
							const fallbackVal = () => props.defaults[field().key];
							const isCustom = () => overrideVal() !== undefined;
							return (
								<MetricItem
									label={t(field().labelKey)}
									value={String(overrideVal() ?? fallbackVal())}
									hint={
										isCustom()
											? `${t("common.globalDefault")}: ${fallbackVal()}`
											: t("common.globalDefault")
									}
									override={isCustom()}
								/>
							);
						}}
					</For>
				</MetricGrid>
			</Show>
		</div>
	);
};
