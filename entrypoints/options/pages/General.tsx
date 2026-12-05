import { Palette, Power, Sparkles } from "@lucide/solid";
import { SegmentedControl } from "~/components/SegmentedControl";
import { FormField } from "~/components/settings/FormField";
import { FormGrid } from "~/components/settings/FormGrid";
import { SectionResetButton } from "~/components/settings/SectionResetButton";
import { SettingsCard } from "~/components/settings/SettingsCard";
import { SettingsToggle } from "~/components/settings/SettingsToggle";
import { TranslationStyleControls } from "~/components/settings/TranslationStyleControls";
import { useSettings } from "~/hooks/settings";
import { t } from "~/utils/i18n";
import { generateGeneralSettings } from "~/utils/settings";

export default (props: { navId: string }) => {
	const { settings, updateSettings } = useSettings();

	const handleReset = () => {
		updateSettings((draft) => {
			draft.general = generateGeneralSettings();
		});
	};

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
				<FormGrid>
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
					label={t("settings.translation.styleTitle")}
					helperText={t("settings.translation.styleBackgroundDesc")}
				>
					<TranslationStyleControls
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
