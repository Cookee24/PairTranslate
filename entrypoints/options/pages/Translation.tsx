import { ArrowRight, Bot, Languages, Sliders } from "@lucide/solid";
import { createMemo, createSignal, snapshot } from "solid-js";
import type { z } from "zod";
import { SegmentedControl } from "~/components/SegmentedControl";
import { FormField } from "~/components/settings/FormField";
import { FormGrid } from "~/components/settings/FormGrid";
import {
	OptionSelect,
	type SelectOption,
} from "~/components/settings/OptionSelect";
import { SectionResetButton } from "~/components/settings/SectionResetButton";
import { SettingsCard } from "~/components/settings/SettingsCard";
import { SettingsToggle } from "~/components/settings/SettingsToggle";
import { useSettings } from "~/hooks/settings";
import { SUPPORTED_LANGUAGES } from "~/utils/constants";
import { t } from "~/utils/i18n";
import { generateTranslateSettings } from "~/utils/settings";
import * as s from "~/utils/settings/def";
import { selectServicesByType } from "~/utils/settings/services";

export default (props: { navId: string }) => {
	const { settings, updateSettings } = useSettings();
	const [invalidDraft, setInvalidDraft] =
		createSignal<s.TranslateSettings | null>(null);
	const [validationErrors, setValidationErrors] =
		createSignal<z.ZodError | null>(null);

	const current = createMemo(() => invalidDraft() ?? settings.translate);

	const commitChange = (mutator: (draft: s.TranslateSettings) => void) => {
		const candidate = structuredClone(snapshot(current()));
		mutator(candidate);
		const parsed = s.TranslateSettings.safeParse(candidate);
		if (!parsed.success) {
			setInvalidDraft(candidate);
			setValidationErrors(parsed.error);
			return;
		}
		setInvalidDraft(null);
		setValidationErrors(null);
		updateSettings((draft) => {
			draft.translate = parsed.data;
		});
	};

	const getFieldError = (fieldPath: string[]) => {
		const errs = validationErrors();
		if (!errs) return undefined;
		return errs.issues.find(
			(i) =>
				i.path.length === fieldPath.length &&
				i.path.every((seg, idx) => seg === fieldPath[idx]),
		)?.message;
	};

	const handleReset = () => {
		setInvalidDraft(null);
		setValidationErrors(null);
		updateSettings((draft) => {
			draft.translate = generateTranslateSettings();
		});
	};

	const llmOptions = createMemo<SelectOption[]>(() => {
		const llmServices = selectServicesByType(settings.services, "llm");
		return [
			{ value: "", label: t("settings.translation.noModel") },
			...Object.entries(llmServices).map(([id, service]) => ({
				value: id,
				label: service.name,
			})),
		];
	});

	const allModelOptions = createMemo<SelectOption[]>(() => {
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

	const sourceLangOptions = createMemo<SelectOption[]>(() => [
		{ value: "auto", label: t("settings.translation.autoDetect") },
		...SUPPORTED_LANGUAGES.map((lang) => ({
			value: lang.code,
			label: `${lang.nativeName} (${lang.name})`,
		})),
	]);

	const targetLangOptions = createMemo<SelectOption[]>(() =>
		SUPPORTED_LANGUAGES.map((lang) => ({
			value: lang.code,
			label: `${lang.nativeName} (${lang.name})`,
		})),
	);

	return (
		<div class="pt-stack pt-stack--lg" data-section={props.navId}>
			<header class="pt-page-header">
				<div class="pt-page-header__text">
					<h1 class="pt-page-header__title">
						{t("settings.translation.title")}
					</h1>
					<p class="pt-page-header__subtitle">
						{t("settings.translation.description")}
					</p>
				</div>
				<div class="pt-page-header__actions">
					<SectionResetButton onReset={handleReset} />
				</div>
			</header>

			<SettingsCard
				title={t("settings.translation.languagesCardTitle")}
				subtitle={t("settings.translation.languagesCardDesc")}
				icon={<Languages size={16} strokeWidth={1.75} aria-hidden="true" />}
				navId={props.navId}
			>
				<FormGrid gap="lg">
					<div class="pt-lang-pair">
						<div class="pt-lang-pair__row">
							<OptionSelect
								label={t("settings.translation.sourceLanguage")}
								options={sourceLangOptions()}
								value={current().sourceLang}
								error={getFieldError(["sourceLang"])}
								onChange={(e) => {
									const val = e.currentTarget.value;
									commitChange((draft) => {
										draft.sourceLang = val;
									});
								}}
							/>

							<div class="pt-lang-pair__arrow" aria-hidden="true">
								<ArrowRight size={15} strokeWidth={1.75} />
							</div>

							<OptionSelect
								label={t("settings.translation.targetLanguage")}
								options={targetLangOptions()}
								value={current().targetLang}
								error={getFieldError(["targetLang"])}
								onChange={(e) => {
									const val = e.currentTarget.value;
									commitChange((draft) => {
										draft.targetLang = val;
									});
								}}
							/>
						</div>
					</div>

					<OptionSelect
						label={t("settings.translation.inputTargetLanguage")}
						helperText={t("settings.translation.inputTargetLanguageDesc")}
						options={targetLangOptions()}
						value={current().inputTranslateLang}
						error={getFieldError(["inputTranslateLang"])}
						onChange={(e) => {
							const val = e.currentTarget.value;
							commitChange((draft) => {
								draft.inputTranslateLang = val;
							});
						}}
					/>
				</FormGrid>
			</SettingsCard>

			<SettingsCard
				title={t("settings.translation.behaviorCardTitle")}
				subtitle={t("settings.translation.behaviorCardDesc")}
				icon={<Sliders size={16} strokeWidth={1.75} aria-hidden="true" />}
			>
				<FormGrid gap="lg">
					<FormField
						isGroup
						label={t("settings.translation.translationMode")}
						helperText={t("settings.translation.translationModeDesc")}
						error={getFieldError(["translationMode"])}
					>
						{(ctx) => (
							<SegmentedControl
								size="sm"
								aria-labelledby={ctx.id}
								value={current().translationMode}
								onChange={(mode) =>
									commitChange((draft) => {
										draft.translationMode = mode;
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
						)}
					</FormField>

					<SettingsToggle
						label={t("settings.translation.filterInteractive")}
						helperText={t("settings.translation.filterInteractiveDesc")}
						checked={current().filterInteractive}
						onChange={(e) => {
							const checked = e.currentTarget.checked;
							commitChange((draft) => {
								draft.filterInteractive = checked;
							});
						}}
					/>

					<SettingsToggle
						label={t("settings.translation.translateFullPage")}
						helperText={t("settings.translation.translateFullPageDesc")}
						checked={current().translateFullPage}
						onChange={(e) => {
							const checked = e.currentTarget.checked;
							commitChange((draft) => {
								draft.translateFullPage = checked;
							});
						}}
					/>
				</FormGrid>
			</SettingsCard>

			<SettingsCard
				title={t("settings.translation.modelsCardTitle")}
				subtitle={t("settings.translation.modelsCardDesc")}
				icon={<Bot size={16} strokeWidth={1.75} aria-hidden="true" />}
			>
				<FormGrid cols={2}>
					<OptionSelect
						label={t("settings.translation.inTextTranslateModel")}
						options={allModelOptions()}
						value={current().inTextTranslateModel ?? ""}
						error={getFieldError(["inTextTranslateModel"])}
						onChange={(e) => {
							const val = e.currentTarget.value;
							commitChange((draft) => {
								draft.inTextTranslateModel = val || undefined;
							});
						}}
					/>

					<OptionSelect
						label={t("settings.translation.floatingTranslateModel")}
						options={allModelOptions()}
						value={current().floatingTranslateModel ?? ""}
						error={getFieldError(["floatingTranslateModel"])}
						onChange={(e) => {
							const val = e.currentTarget.value;
							commitChange((draft) => {
								draft.floatingTranslateModel = val || undefined;
							});
						}}
					/>

					<OptionSelect
						label={t("settings.translation.floatingExplainModel")}
						helperText={t("settings.translation.explainRequiresLlm")}
						options={llmOptions()}
						value={current().floatingExplainModel ?? ""}
						error={getFieldError(["floatingExplainModel"])}
						onChange={(e) => {
							const val = e.currentTarget.value;
							commitChange((draft) => {
								draft.floatingExplainModel = val || undefined;
							});
						}}
					/>

					<OptionSelect
						label={t("settings.translation.inputTranslateModel")}
						options={allModelOptions()}
						value={current().inputTranslateModel ?? ""}
						error={getFieldError(["inputTranslateModel"])}
						onChange={(e) => {
							const val = e.currentTarget.value;
							commitChange((draft) => {
								draft.inputTranslateModel = val || undefined;
							});
						}}
					/>
				</FormGrid>
			</SettingsCard>
		</div>
	);
};
