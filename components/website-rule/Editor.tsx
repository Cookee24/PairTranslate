import { ChevronDown, Plus, Trash2 } from "@lucide/solid";
import { createMemo, createSignal, For, Show, snapshot } from "solid-js";
import { Button } from "~/components/Button";
import { Input } from "~/components/Input";
import { SegmentedControl } from "~/components/SegmentedControl";
import { FormField } from "~/components/settings/FormField";
import { FormGrid } from "~/components/settings/FormGrid";
import {
	OptionSelect,
	type SelectOption,
} from "~/components/settings/OptionSelect";
import { TranslationStyleControls } from "~/components/settings/TranslationStyleControls";
import { useSettings } from "~/hooks/settings";
import { SUPPORTED_LANGUAGES } from "~/utils/constants";
import { normalizeDomainPattern } from "~/utils/domain-matcher";
import { t } from "~/utils/i18n";
import type { WebsiteRuleSettings } from "~/utils/settings/def";
import { selectServicesByType } from "~/utils/settings/services";

interface WebsiteRuleEditorProps {
	s: WebsiteRuleSettings;
	onSave: (s: WebsiteRuleSettings) => void;
	patternRequiredError?: string;
}

const cloneRule = (rule: WebsiteRuleSettings): WebsiteRuleSettings => {
	const raw = snapshot(rule);
	return {
		...raw,
		urlPatterns: [...raw.urlPatterns],
		translationStyle: raw.translationStyle
			? { ...raw.translationStyle }
			: undefined,
	};
};

const GLOBAL_DEFAULT_SENTINEL = "default";

const toTriState = (val: boolean | undefined): "default" | "true" | "false" =>
	val === undefined ? "default" : val ? "true" : "false";

const fromTriState = (val: string): boolean | undefined =>
	val === "default" ? undefined : val === "true";

export const WebsiteRuleEditor = (props: WebsiteRuleEditorProps) => {
	const { settings } = useSettings();
	const [patternInput, setPatternInput] = createSignal("");
	const [patternError, setPatternError] = createSignal("");
	const [advancedOpen, setAdvancedOpen] = createSignal(
		() =>
			props.s.translateFullPage !== undefined ||
			props.s.filterInteractive !== undefined ||
			props.s.translationStyle !== undefined ||
			props.s.selectionPopupEnabled !== undefined ||
			props.s.selectionTranslateEnabled !== undefined ||
			props.s.inputTranslateEnabled !== undefined,
	);

	const commit = (mutator: (draft: WebsiteRuleSettings) => void) => {
		const next = cloneRule(props.s);
		mutator(next);
		props.onSave(next);
	};

	const modelOptions = createMemo<SelectOption[]>(() => {
		const llmServices = selectServicesByType(settings.services, "llm");
		const traditionalServices = selectServicesByType(
			settings.services,
			"traditional",
		);
		return [
			{ value: GLOBAL_DEFAULT_SENTINEL, label: t("common.globalDefault") },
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
		{ value: GLOBAL_DEFAULT_SENTINEL, label: t("common.globalDefault") },
		{ value: "auto", label: t("settings.translation.autoDetect") },
		...SUPPORTED_LANGUAGES.map((lang) => ({
			value: lang.code,
			label: `${lang.nativeName} (${lang.name})`,
		})),
	]);

	const targetLangOptions = createMemo<SelectOption[]>(() => [
		{ value: GLOBAL_DEFAULT_SENTINEL, label: t("common.globalDefault") },
		...SUPPORTED_LANGUAGES.map((lang) => ({
			value: lang.code,
			label: `${lang.nativeName} (${lang.name})`,
		})),
	]);

	const handleAddPattern = () => {
		const raw = patternInput().trim();
		if (!raw) {
			setPatternError(t("websiteRule.errorPatternRequired"));
			return;
		}
		const pattern = normalizeDomainPattern(raw);
		if (!pattern) {
			setPatternError(t("websiteRule.errorPatternInvalid"));
			return;
		}
		if (props.s.urlPatterns.includes(pattern)) {
			setPatternError(t("websiteRule.errorPatternExists"));
			return;
		}
		commit((draft) => {
			draft.urlPatterns.push(pattern);
		});
		setPatternInput("");
		setPatternError("");
	};

	return (
		<div class="pt-stack pt-stack--lg">
			<div class="pt-stack">
				<div>
					<h3 class="pt-card__title">{t("websiteRule.urlPatterns")}</h3>
					<p class="pt-text-sm pt-secondary">
						{t("websiteRule.urlPatternsDesc")}
					</p>
				</div>

				<div class="pt-inline-row">
					<div class="pt-inline-row__grow">
						<Input
							size="sm"
							value={patternInput()}
							error={Boolean(patternError())}
							placeholder={t("websiteRule.patternPlaceholder")}
							aria-label={t("websiteRule.urlPatterns")}
							onInput={(e) => {
								setPatternInput(e.currentTarget.value);
								if (patternError()) setPatternError("");
							}}
							onKeyDown={(e) => {
								if (e.key === "Enter") {
									e.preventDefault();
									handleAddPattern();
								}
							}}
						/>
					</div>
					<Button variant="primary" size="sm" onClick={handleAddPattern}>
						<Plus size={14} strokeWidth={1.75} aria-hidden="true" />
						<span>{t("common.add")}</span>
					</Button>
				</div>

				<Show when={patternError() || props.patternRequiredError}>
					<p class="pt-field__error" role="alert">
						{patternError() || props.patternRequiredError}
					</p>
				</Show>

				<Show
					when={props.s.urlPatterns.length > 0}
					fallback={
						<p class="pt-text-sm pt-muted">{t("websiteRule.noPatterns")}</p>
					}
				>
					<div class="pt-stack pt-stack--sm">
						<div class="pt-between">
							<span class="pt-text-xs pt-muted">
								{props.s.urlPatterns.length} {t("websiteRule.patternsCount")}
							</span>
							<Show when={props.s.urlPatterns.length > 1}>
								<Button
									size="xs"
									variant="danger"
									onClick={() =>
										commit((draft) => {
											draft.urlPatterns = [];
										})
									}
								>
									<Trash2 size={12} strokeWidth={1.75} aria-hidden="true" />
									<span>{t("websiteRule.deleteAllPatterns")}</span>
								</Button>
							</Show>
						</div>

						<div class="pt-pattern-list">
							<For each={props.s.urlPatterns} keyed={false}>
								{(pattern, idx) => (
									<div class="pt-pattern-item">
										<span class="pt-truncate">{pattern()}</span>
										<Button
											size="xs"
											variant="ghost"
											iconOnly
											aria-label={`${t("common.delete")}: ${pattern()}`}
											onClick={() =>
												commit((draft) => {
													draft.urlPatterns.splice(idx, 1);
												})
											}
										>
											<Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
										</Button>
									</div>
								)}
							</For>
						</div>
					</div>
				</Show>

				<div class="pt-stack pt-stack--xs pt-text-xs pt-muted">
					<strong>{t("websiteRule.patternExamples")}</strong>
					<span>
						<code>example.com</code> — {t("websiteRule.patternExact")}
					</span>
					<span>
						<code>*.example.com</code> — {t("websiteRule.patternSubdomains")}
					</span>
					<span>
						<code>*.github.com</code> — {t("websiteRule.patternExample")}
					</span>
				</div>
			</div>

			<div class="pt-stack">
				<h3 class="pt-card__title">{t("websiteRule.translationSettings")}</h3>
				<FormGrid cols={2}>
					<FormField
						isGroup
						label={t("websiteRule.enableTranslation")}
						helperText={t("websiteRule.enableTranslationDesc")}
					>
						{(ctx) => (
							<SegmentedControl
								size="sm"
								full
								aria-labelledby={ctx.id}
								value={toTriState(props.s.enableTranslation)}
								onChange={(val) =>
									commit((draft) => {
										draft.enableTranslation = fromTriState(val);
									})
								}
								options={[
									{ value: "default", label: t("common.globalDefault") },
									{ value: "true", label: t("common.yes") },
									{ value: "false", label: t("common.no") },
								]}
							/>
						)}
					</FormField>

					<FormField
						isGroup
						label={t("websiteRule.translationMode")}
						helperText={t("websiteRule.translationModeDesc")}
					>
						{(ctx) => (
							<SegmentedControl
								size="sm"
								full
								aria-labelledby={ctx.id}
								value={props.s.translateMode ?? GLOBAL_DEFAULT_SENTINEL}
								onChange={(val) =>
									commit((draft) => {
										draft.translateMode =
											val === GLOBAL_DEFAULT_SENTINEL
												? undefined
												: (val as "parallel" | "replace");
									})
								}
								options={[
									{ value: "default", label: t("common.globalDefault") },
									{ value: "parallel", label: t("websiteRule.modeParallel") },
									{ value: "replace", label: t("websiteRule.modeReplace") },
								]}
							/>
						)}
					</FormField>

					<OptionSelect
						label={t("settings.translation.sourceLanguage")}
						options={sourceLangOptions()}
						value={props.s.sourceLang ?? GLOBAL_DEFAULT_SENTINEL}
						onChange={(e) => {
							const val = e.currentTarget.value;
							commit((draft) => {
								draft.sourceLang =
									val === GLOBAL_DEFAULT_SENTINEL ? undefined : val;
							});
						}}
					/>

					<OptionSelect
						label={t("settings.translation.targetLanguage")}
						options={targetLangOptions()}
						value={props.s.targetLang ?? GLOBAL_DEFAULT_SENTINEL}
						onChange={(e) => {
							const val = e.currentTarget.value;
							commit((draft) => {
								draft.targetLang =
									val === GLOBAL_DEFAULT_SENTINEL ? undefined : val;
							});
						}}
					/>

					<OptionSelect
						label={t("settings.translation.inTextTranslateModel")}
						options={modelOptions()}
						value={
							props.s.inTextTranslateModel &&
							settings.services[props.s.inTextTranslateModel]
								? props.s.inTextTranslateModel
								: GLOBAL_DEFAULT_SENTINEL
						}
						onChange={(e) => {
							const val = e.currentTarget.value;
							commit((draft) => {
								draft.inTextTranslateModel =
									val === GLOBAL_DEFAULT_SENTINEL ? undefined : val;
							});
						}}
					/>

					<FormField
						isGroup
						label={t("settings.basic.floatingBallEnabled")}
						helperText={t("websiteRule.floatingBallToggleDesc")}
					>
						{(ctx) => (
							<SegmentedControl
								size="sm"
								full
								aria-labelledby={ctx.id}
								value={toTriState(props.s.floatingBallEnabled)}
								onChange={(val) =>
									commit((draft) => {
										draft.floatingBallEnabled = fromTriState(val);
									})
								}
								options={[
									{ value: "default", label: t("common.globalDefault") },
									{ value: "true", label: t("common.yes") },
									{ value: "false", label: t("common.no") },
								]}
							/>
						)}
					</FormField>
				</FormGrid>
			</div>

			<div class={["pt-disclosure", { "pt-disclosure--open": advancedOpen() }]}>
				<button
					type="button"
					class="pt-disclosure__trigger"
					aria-expanded={advancedOpen() ? "true" : "false"}
					onClick={() => setAdvancedOpen((prev) => !prev)}
				>
					<span>{t("websiteRule.advancedSettings")}</span>
					<ChevronDown
						size={15}
						strokeWidth={1.75}
						class="pt-disclosure__chevron"
						aria-hidden="true"
					/>
				</button>

				<Show when={advancedOpen()}>
					<div class="pt-disclosure__body">
						<FormField
							isGroup
							label={t("settings.translation.styleTitle")}
							helperText={t("settings.translation.styleBackgroundDesc")}
						>
							<TranslationStyleControls
								allowUnset
								showPreview
								value={props.s.translationStyle}
								onChange={(style) =>
									commit((draft) => {
										draft.translationStyle = style;
									})
								}
							/>
						</FormField>

						<FormGrid cols={2}>
							<FormField
								isGroup
								label={t("settings.translation.translateFullPage")}
								helperText={t("settings.translation.translateFullPageDesc")}
							>
								{(ctx) => (
									<SegmentedControl
										size="sm"
										full
										aria-labelledby={ctx.id}
										value={toTriState(props.s.translateFullPage)}
										onChange={(val) =>
											commit((draft) => {
												draft.translateFullPage = fromTriState(val);
											})
										}
										options={[
											{ value: "default", label: t("common.globalDefault") },
											{
												value: "true",
												label: t("settings.translation.fullPage"),
											},
											{
												value: "false",
												label: t("settings.translation.visible"),
											},
										]}
									/>
								)}
							</FormField>

							<FormField
								isGroup
								label={t("settings.translation.filterInteractive")}
								helperText={t("settings.translation.filterInteractiveDesc")}
							>
								{(ctx) => (
									<SegmentedControl
										size="sm"
										full
										aria-labelledby={ctx.id}
										value={toTriState(props.s.filterInteractive)}
										onChange={(val) =>
											commit((draft) => {
												draft.filterInteractive = fromTriState(val);
											})
										}
										options={[
											{ value: "default", label: t("common.globalDefault") },
											{ value: "true", label: t("common.yes") },
											{ value: "false", label: t("common.no") },
										]}
									/>
								)}
							</FormField>

							<For
								each={
									[
										{
											key: "selectionPopupEnabled",
											label: t("settings.basic.selectionPopupEnabled"),
											helper: t("settings.basic.selectionPopupEnabledDesc"),
										},
										{
											key: "selectionTranslateEnabled",
											label: t("settings.basic.selectionTranslateEnabled"),
											helper: t("settings.basic.selectionTranslateEnabledDesc"),
										},
										{
											key: "inputTranslateEnabled",
											label: t("settings.basic.inputTranslateEnabled"),
											helper: t("settings.basic.inputTranslateEnabledDesc"),
										},
									] as const
								}
							>
								{(field) => (
									<FormField
										isGroup
										label={field.label}
										helperText={field.helper}
									>
										{(ctx) => (
											<SegmentedControl
												size="sm"
												full
												aria-labelledby={ctx.id}
												value={toTriState(props.s[field.key])}
												onChange={(val) =>
													commit((draft) => {
														draft[field.key] = fromTriState(val);
													})
												}
												options={[
													{
														value: "default",
														label: t("common.globalDefault"),
													},
													{ value: "true", label: t("common.yes") },
													{ value: "false", label: t("common.no") },
												]}
											/>
										)}
									</FormField>
								)}
							</For>
						</FormGrid>
					</div>
				</Show>
			</div>
		</div>
	);
};
