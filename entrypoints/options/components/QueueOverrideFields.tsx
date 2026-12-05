import { Gauge, RotateCcw } from "@lucide/solid";
import { createMemo, For, Show } from "solid-js";
import { Badge } from "~/components/Badge";
import { Button } from "~/components/Button";
import { FormGrid } from "~/components/settings/FormGrid";
import { NumberInput } from "~/components/settings/NumberInput";
import { t } from "~/utils/i18n";
import type { QueueControlSettings, QueueOverride } from "~/utils/settings/def";

export interface QueueOverrideFieldsProps {
	value?: QueueOverride;
	defaults: QueueControlSettings;
	errors?: Partial<Record<keyof QueueOverride, string>>;
	onChange: (next: QueueOverride | undefined) => void;
}

const OVERRIDE_FIELDS = [
	{
		key: "requestConcurrency" as const,
		labelKey: "settings.flowControl.requestConcurrency",
		min: 1,
		max: 100,
	},
	{
		key: "tokensPerMinute" as const,
		labelKey: "settings.flowControl.tokensPerMinute",
		min: 1,
		max: 10000000,
	},
	{
		key: "maxBatchSize" as const,
		labelKey: "settings.flowControl.maxBatchSize",
		min: 1,
		max: 100,
	},
	{
		key: "maxTokensPerBatch" as const,
		labelKey: "settings.flowControl.maxTokensPerBatch",
		min: 1,
		max: 200000,
	},
] as const;

export const QueueOverrideFields = (props: QueueOverrideFieldsProps) => {
	const hasAnyOverride = createMemo(() => {
		const q = props.value;
		if (!q) return false;
		return OVERRIDE_FIELDS.some((f) => q[f.key] !== undefined);
	});

	const updateField = (key: keyof QueueOverride, rawValue: string) => {
		const trimmed = rawValue.trim();
		const current: QueueOverride = { ...(props.value ?? {}) };

		if (trimmed === "") {
			delete current[key];
		} else {
			const parsed = Number(trimmed);
			if (Number.isNaN(parsed)) return;
			current[key] = parsed;
		}

		const remainingKeys = Object.keys(current).filter(
			(k) => current[k as keyof QueueOverride] !== undefined,
		);
		props.onChange(remainingKeys.length > 0 ? current : undefined);
	};

	return (
		<div class="pt-queue-box">
			<div class="pt-queue-box__head">
				<div class="pt-stack pt-stack--xs">
					<span class="pt-queue-box__title">
						<Gauge size={14} strokeWidth={1.75} aria-hidden="true" />
						<span>{t("settings.services.flowControl.title")}</span>
					</span>
					<span class="pt-text-xs pt-muted">
						{t("settings.services.flowControl.description")}
					</span>
				</div>

				<div class="pt-row">
					<Show
						when={hasAnyOverride()}
						fallback={
							<Badge size="xs" variant="neutral">
								{t("settings.services.flowControl.usingGlobal")}
							</Badge>
						}
					>
						<Button
							size="xs"
							variant="ghost"
							onClick={() => props.onChange(undefined)}
						>
							<RotateCcw size={12} strokeWidth={1.75} aria-hidden="true" />
							<span>{t("settings.services.flowControl.reset")}</span>
						</Button>
					</Show>
				</div>
			</div>

			<FormGrid cols={2}>
				<For each={OVERRIDE_FIELDS} keyed={false}>
					{(field) => (
						<NumberInput
							size="sm"
							label={t(field().labelKey)}
							min={field().min}
							max={field().max}
							placeholder={`${t("common.globalDefault")}: ${props.defaults[field().key]}`}
							value={props.value?.[field().key] ?? ""}
							error={props.errors?.[field().key]}
							onInput={(e) => updateField(field().key, e.currentTarget.value)}
						/>
					)}
				</For>
			</FormGrid>
		</div>
	);
};
