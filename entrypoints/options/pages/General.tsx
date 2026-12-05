import { ArrowRight, Palette, Power, Sparkles } from "@lucide/solid";
import { createMemo, Show } from "solid-js";
import { Alert } from "~/components/Alert";
import { Button } from "~/components/Button";
import { SegmentedControl } from "~/components/SegmentedControl";
import { FormField } from "~/components/settings/FormField";
import { FormGrid } from "~/components/settings/FormGrid";
import { SectionResetButton } from "~/components/settings/SectionResetButton";
import { SettingsCard } from "~/components/settings/SettingsCard";
import { SettingsToggle } from "~/components/settings/SettingsToggle";
import { TranslationStyleControls } from "~/components/settings/TranslationStyleControls";
import type { OptionsRoute } from "~/hooks/hash-route";
import { useSettings } from "~/hooks/settings";
import { t } from "~/utils/i18n";
import { generateGeneralSettings } from "~/utils/settings";
import { selectServicesByType } from "~/utils/settings/services";

export default (props: {
	navId: string;
	onNavigate?: (route: OptionsRoute) => void;
}) => {
	const { settings, updateSettings } = useSettings();

	const handleReset = () => {
		updateSettings((draft) => {
			draft.general = generateGeneralSettings();
		});
	};

	const hasLlmService = createMemo(
		() =>
			Object.keys(selectServicesByType(settings.services, "llm")).length > 0,
	);

	const getServiceName = (id?: string) =>
		(id ? settings.services[id]?.name : undefined) || t("common.notConfigured");

	return (
		<div class="pt-stack pt-stack--lg" data-section={props.navId}>
			<header class="pt-page-header">
				<div class="pt-page-header__text">
					<h1 class="pt-page-header__title">{t("settings.general.title")}</h1>
					<p class="pt-page-header__subtitle">
						{t("settings.general.description")}
					</p>
				</div>
				<div class="pt-page-header__actions">
					<SectionResetButton onReset={handleReset} />
				</div>
			</header>

			<SettingsCard
				title={t("settings.general.statusCardTitle")}
				subtitle={t("settings.general.statusCardDesc")}
				icon={<Power size={16} strokeWidth={1.75} aria-hidden="true" />}
				navId={props.navId}
			>
				<FormGrid gap="md">
					<SettingsToggle
						label={t("settings.basic.enableExtension")}
						helperText={t("settings.basic.enableExtensionDesc")}
						checked={settings.general.enabled}
						onChange={(e) => {
							const checked = e.currentTarget.checked;
							updateSettings((draft) => {
								draft.general.enabled = checked;
							});
						}}
					/>

					<div class="pt-overview-grid">
						<div class="pt-overview-item">
							<span class="pt-overview-item__label">
								{t("settings.translation.inTextTranslateModel")}
							</span>
							<span class="pt-overview-item__value">
								{getServiceName(settings.translate.inTextTranslateModel)}
							</span>
						</div>
						<div class="pt-overview-item">
							<span class="pt-overview-item__label">
								{t("settings.translation.floatingExplainModel")}
							</span>
							<span class="pt-overview-item__value">
								{getServiceName(settings.translate.floatingExplainModel)}
							</span>
						</div>
					</div>

					<Show
						when={!hasLlmService() || !settings.translate.floatingExplainModel}
					>
						<Alert
							variant="info"
							size="sm"
							description={t("settings.general.overviewMissingExplain")}
							actions={
								<Show when={props.onNavigate}>
									{(nav) => (
										<Button
											size="xs"
											variant="outline"
											onClick={() =>
												nav()(hasLlmService() ? "translation" : "services")
											}
										>
											<span>
												{hasLlmService()
													? t("settings.general.goToTranslation")
													: t("settings.general.goToServices")}
											</span>
											<ArrowRight
												size={12}
												strokeWidth={1.75}
												aria-hidden="true"
											/>
										</Button>
									)}
								</Show>
							}
						/>
					</Show>
				</FormGrid>
			</SettingsCard>

			<SettingsCard
				title={t("settings.general.appearanceCardTitle")}
				subtitle={t("settings.general.appearanceCardDesc")}
				icon={<Palette size={16} strokeWidth={1.75} aria-hidden="true" />}
			>
				<FormGrid gap="lg">
					<FormField
						isGroup
						label={t("settings.basic.theme")}
						helperText={t("settings.basic.themeDesc")}
					>
						{(ctx) => (
							<SegmentedControl
								size="sm"
								aria-labelledby={ctx.id}
								value={settings.general.theme}
								onChange={(theme) =>
									updateSettings((draft) => {
										draft.general.theme = theme;
									})
								}
								options={[
									{ value: "light", label: t("settings.basic.themeLight") },
									{ value: "dark", label: t("settings.basic.themeDark") },
									{ value: "system", label: t("settings.basic.themeSystem") },
								]}
							/>
						)}
					</FormField>

					<SettingsToggle
						label={t("settings.basic.progressIndicationEnabled")}
						helperText={t("settings.basic.progressIndicationEnabledDesc")}
						checked={settings.general.progressIndicationEnabled}
						onChange={(e) => {
							const checked = e.currentTarget.checked;
							updateSettings((draft) => {
								draft.general.progressIndicationEnabled = checked;
							});
						}}
					/>
				</FormGrid>
			</SettingsCard>

			<SettingsCard
				title={t("settings.translation.styleTitle")}
				subtitle={t("settings.translation.styleDescription")}
				icon={<Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />}
			>
				<FormField
					isGroup
					helperText={t("settings.translation.styleBackgroundDesc")}
				>
					<TranslationStyleControls
						showPreview
						value={settings.general.translationStyle}
						onChange={(style) => {
							if (!style) return;
							updateSettings((draft) => {
								draft.general.translationStyle = style;
							});
						}}
					/>
				</FormField>
			</SettingsCard>
		</div>
	);
};
