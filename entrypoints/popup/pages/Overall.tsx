import { Clock, Trash2 } from "@lucide/solid";
import { createMemo, Show } from "solid-js";
import { Button } from "~/components/Button";
import { SegmentedControl } from "~/components/SegmentedControl";
import { Select } from "~/components/Select";
import { TranslationStyleControls } from "~/components/settings/TranslationStyleControls";
import { Toggle } from "~/components/Toggle";
import { createDomainEnabledTimer } from "~/hooks/domain-timer";
import { useSettings } from "~/hooks/settings";
import { DOMAIN_TIMER_UNTIL_CLOSE } from "~/utils/constants";
import { t } from "~/utils/i18n";
import {
	getModifierOptions,
	type SelectionTranslateModifier,
} from "~/utils/modifier";
import { selectServicesByType } from "~/utils/settings/services";

interface OverallProps {
	domain: string;
}

const formatRemaining = (seconds: number): string => {
	if (!Number.isFinite(seconds)) {
		return t("popup.domainTimer.untilClose");
	}
	if (seconds < 60) {
		return t("popup.domainTimer.remainingSeconds", [
			String(Math.max(1, Math.ceil(seconds))),
		]);
	}
	if (seconds < 3600) {
		return t("popup.domainTimer.remainingMinutes", [
			String(Math.ceil(seconds / 60)),
		]);
	}
	return t("popup.domainTimer.remainingHours", [
		String(Math.ceil(seconds / 3600)),
	]);
};

export default (props: OverallProps) => {
	const { settings, updateSettings } = useSettings();
	const [remaining, setDomainTimer] = createDomainEnabledTimer(
		() => props.domain,
	);

	const modelOptions = createMemo(() => {
		const llmServices = selectServicesByType(settings.services, "llm");
		const traditionalServices = selectServicesByType(
			settings.services,
			"traditional",
		);
		return [
			{ value: "", label: t("settings.translation.noModel") },
			...Object.entries(llmServices).map(([id, service]) => ({
				value: id,
				label: `${service.name} (LLM)`,
			})),
			...Object.entries(traditionalServices).map(([id, service]) => ({
				value: id,
				label: service.name,
			})),
		];
	});

	const timerOptions = [
		{
			value: DOMAIN_TIMER_UNTIL_CLOSE,
			label: t("popup.domainTimer.closeBrowser"),
		},
		{ value: "300", label: t("popup.domainTimer.afterMinutes", ["5"]) },
		{ value: "900", label: t("popup.domainTimer.afterMinutes", ["15"]) },
		{ value: "1800", label: t("popup.domainTimer.afterMinutes", ["30"]) },
		{ value: "3600", label: t("popup.domainTimer.afterHours", ["1"]) },
		{ value: "10800", label: t("popup.domainTimer.afterHours", ["3"]) },
	];

	const handleTimerSelect = (raw: string) => {
		if (!raw) return;
		if (raw === DOMAIN_TIMER_UNTIL_CLOSE) {
			void setDomainTimer(DOMAIN_TIMER_UNTIL_CLOSE);
			return;
		}
		const seconds = Number(raw);
		if (!Number.isNaN(seconds) && seconds > 0) {
			void setDomainTimer(seconds);
		}
	};

	const modifierOptions = createMemo(() => getModifierOptions());

	return (
		<div class="pt-stack pt-stack--sm">
			<section class="pt-popup-card">
				<span class="pt-popup-card__title">
					{t("settings.translation.modelSettings")}
				</span>

				<div class="pt-popup-row">
					<span class="pt-popup-row__label">
						{t("settings.translation.inTextTranslateModel")}
					</span>
					<div class="pt-popup-row__control pt-popup-row__control--stretch">
						<Select
							size="sm"
							aria-label={t("settings.translation.inTextTranslateModel")}
							options={modelOptions()}
							value={settings.translate.inTextTranslateModel ?? ""}
							onChange={(e) => {
								const val = e.currentTarget.value;
								updateSettings((draft) => {
									draft.translate.inTextTranslateModel = val || undefined;
								});
							}}
						/>
					</div>
				</div>

				<div class="pt-popup-row">
					<span class="pt-popup-row__label">
						{t("settings.translation.floatingTranslateModel")}
					</span>
					<div class="pt-popup-row__control pt-popup-row__control--stretch">
						<Select
							size="sm"
							aria-label={t("settings.translation.floatingTranslateModel")}
							options={modelOptions()}
							value={settings.translate.floatingTranslateModel ?? ""}
							onChange={(e) => {
								const val = e.currentTarget.value;
								updateSettings((draft) => {
									draft.translate.floatingTranslateModel = val || undefined;
								});
							}}
						/>
					</div>
				</div>
			</section>

			<section class="pt-popup-card">
				<span class="pt-popup-card__title">
					{t("settings.translation.translationSettings")}
				</span>

				<div class="pt-popup-row">
					<span class="pt-popup-row__label">
						{t("settings.translation.translationMode")}
					</span>
					<div class="pt-popup-row__control pt-popup-row__control--stretch">
						<SegmentedControl
							size="sm"
							full
							aria-label={t("settings.translation.translationMode")}
							value={settings.translate.translationMode}
							onChange={(val) =>
								updateSettings((draft) => {
									draft.translate.translationMode = val;
								})
							}
							options={[
								{
									value: "parallel",
									label: t("settings.translation.modeParallel"),
								},
								{
									value: "replace",
									label: t("settings.translation.modeReplace"),
								},
							]}
						/>
					</div>
				</div>

				<div class="pt-popup-row">
					<span class="pt-popup-row__label">
						{t("settings.translation.scopeCardLabel")}
					</span>
					<div class="pt-popup-row__control pt-popup-row__control--stretch">
						<SegmentedControl
							size="sm"
							full
							aria-label={t("settings.translation.translateFullPage")}
							value={settings.translate.translateFullPage ? "full" : "visible"}
							onChange={(val) =>
								updateSettings((draft) => {
									draft.translate.translateFullPage = val === "full";
								})
							}
							options={[
								{
									value: "visible",
									label: t("settings.translation.visible"),
								},
								{
									value: "full",
									label: t("settings.translation.fullPage"),
								},
							]}
						/>
					</div>
				</div>

				<div class="pt-popup-control-row">
					<div class="pt-row pt-grow">
						<Select
							size="xs"
							aria-label={t("settings.basic.selectionTranslateModifier")}
							options={modifierOptions()}
							value={settings.interactions.selectionTranslateModifier}
							onChange={(e) => {
								const val = e.currentTarget.value as SelectionTranslateModifier;
								updateSettings((draft) => {
									draft.interactions.selectionTranslateModifier = val;
								});
							}}
							style={{ width: "auto" }}
						/>
						<span class="pt-text-xs pt-muted pt-truncate">
							{t("settings.translation.selectionTranslateHintSuffix")}
						</span>
					</div>
					<Toggle
						size="sm"
						aria-label={t("settings.basic.selectionTranslateEnabled")}
						checked={settings.interactions.selectionTranslateEnabled}
						onChange={(e) => {
							const checked = e.currentTarget.checked;
							updateSettings((draft) => {
								draft.interactions.selectionTranslateEnabled = checked;
							});
						}}
					/>
				</div>
			</section>

			<Show when={props.domain}>
				<section class="pt-popup-card">
					<div class="pt-between">
						<span class="pt-popup-card__title">
							{t("popup.domainTimer.keepUntil")}
						</span>
						<span class="pt-text-xs pt-mono pt-muted pt-truncate">
							{props.domain}
						</span>
					</div>

					<div class="pt-popup-timer-row">
						<Clock
							size={14}
							strokeWidth={1.75}
							class="pt-muted"
							aria-hidden="true"
						/>
						<Select
							size="sm"
							aria-label={t("popup.domainTimer.keepUntil")}
							value=""
							onChange={(e) => {
								handleTimerSelect(e.currentTarget.value);
								e.currentTarget.value = "";
							}}
						>
							<option value="" disabled>
								{(() => {
									const rem = remaining();
									return rem !== undefined
										? formatRemaining(rem)
										: t("popup.domainTimer.selectPlaceholder");
								})()}
							</option>
							{timerOptions.map((opt) => (
								<option value={opt.value}>{opt.label}</option>
							))}
						</Select>
						<Button
							size="sm"
							variant="danger"
							iconOnly
							disabled={remaining() === undefined}
							aria-label={t("popup.domainTimer.clear")}
							title={t("popup.domainTimer.clear")}
							onClick={() => void setDomainTimer(0)}
						>
							<Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
						</Button>
					</div>
				</section>
			</Show>

			<section class="pt-popup-card">
				<div class="pt-popup-style-row">
					<span class="pt-popup-row__label">
						{t("popup.global.quickStyle")}
					</span>
					<TranslationStyleControls
						value={settings.general.translationStyle}
						onChange={(style) => {
							if (!style) return;
							updateSettings((draft) => {
								draft.general.translationStyle = style;
							});
						}}
					/>
					<span
						class="pt-popup-style-chip"
						style={{
							"font-weight": settings.general.translationStyle.bold
								? "600"
								: undefined,
							"font-style": settings.general.translationStyle.italic
								? "italic"
								: undefined,
							"text-decoration": settings.general.translationStyle.underline
								? "underline"
								: undefined,
							"background-color":
								settings.general.translationStyle.background || undefined,
						}}
					>
						Abc
					</span>
				</div>
			</section>
		</div>
	);
};
