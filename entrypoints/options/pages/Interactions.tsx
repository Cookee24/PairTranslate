import {
	CircleDot,
	Keyboard,
	MousePointerClick,
	TextCursorInput,
} from "@lucide/solid";
import { createMemo } from "solid-js";
import { browser } from "#imports";
import { Button } from "~/components/Button";
import { SegmentedControl } from "~/components/SegmentedControl";
import { FormField } from "~/components/settings/FormField";
import { FormGrid } from "~/components/settings/FormGrid";
import { OptionSelect } from "~/components/settings/OptionSelect";
import { SectionResetButton } from "~/components/settings/SectionResetButton";
import { SettingsCard } from "~/components/settings/SettingsCard";
import { SettingsToggle } from "~/components/settings/SettingsToggle";
import { useSettings } from "~/hooks/settings";
import { t } from "~/utils/i18n";
import {
	getModifierOptions,
	type SelectionTranslateModifier,
} from "~/utils/modifier";
import { generateInteractionsSettings } from "~/utils/settings";
import ShortcutInput from "../components/ShortcutInput";

export default (props: { navId: string }) => {
	const { settings, updateSettings } = useSettings();

	const handleReset = () => {
		updateSettings((draft) => {
			draft.interactions = generateInteractionsSettings();
		});
	};

	const openShortcutSettings = () => {
		const userAgent = navigator.userAgent.toLowerCase();
		const targetUrl = userAgent.includes("firefox")
			? "about:addons#/shortcuts"
			: "chrome://extensions/shortcuts";

		if (browser.tabs?.create) {
			void browser.tabs.create({ url: targetUrl }).catch(() => {
				window.open(targetUrl, "_blank", "noopener,noreferrer");
			});
		} else {
			window.open(targetUrl, "_blank", "noopener,noreferrer");
		}
	};

	const modifierOptions = createMemo(() => getModifierOptions());

	return (
		<div class="pt-stack pt-stack--lg" data-section={props.navId}>
			<header class="pt-page-header">
				<div class="pt-page-header__text">
					<h1 class="pt-page-header__title">
						{t("settings.interactions.title")}
					</h1>
					<p class="pt-page-header__subtitle">
						{t("settings.interactions.description")}
					</p>
				</div>
				<div class="pt-page-header__actions">
					<SectionResetButton onReset={handleReset} />
				</div>
			</header>

			<SettingsCard
				title={t("settings.interactions.floatingBallCardTitle")}
				subtitle={t("settings.interactions.floatingBallCardDesc")}
				icon={<CircleDot size={16} strokeWidth={1.75} aria-hidden="true" />}
				navId={props.navId}
			>
				<FormGrid gap="lg">
					<SettingsToggle
						label={t("settings.basic.floatingBallEnabled")}
						helperText={t("settings.basic.floatingBallEnabledDesc")}
						checked={settings.interactions.floatingBallEnabled}
						onChange={(e) => {
							const checked = e.currentTarget.checked;
							updateSettings((draft) => {
								draft.interactions.floatingBallEnabled = checked;
							});
						}}
					/>

					<FormField
						isGroup
						disabled={!settings.interactions.floatingBallEnabled}
						label={t("settings.basic.floatingBallPosition")}
						helperText={t("settings.basic.floatingBallPositionDesc")}
					>
						{(ctx) => (
							<SegmentedControl
								size="sm"
								aria-labelledby={ctx.id}
								value={settings.interactions.floatingBallPosition.side}
								onChange={(side) =>
									updateSettings((draft) => {
										draft.interactions.floatingBallPosition.side = side;
									})
								}
								options={[
									{
										value: "left",
										label: t("settings.basic.positionLeft"),
										disabled: !settings.interactions.floatingBallEnabled,
									},
									{
										value: "right",
										label: t("settings.basic.positionRight"),
										disabled: !settings.interactions.floatingBallEnabled,
									},
								]}
							/>
						)}
					</FormField>
				</FormGrid>
			</SettingsCard>

			<SettingsCard
				title={t("settings.interactions.selectionCardTitle")}
				subtitle={t("settings.interactions.selectionCardDesc")}
				icon={
					<MousePointerClick size={16} strokeWidth={1.75} aria-hidden="true" />
				}
			>
				<FormGrid gap="lg">
					<SettingsToggle
						label={t("settings.basic.selectionPopupEnabled")}
						helperText={t("settings.basic.selectionPopupEnabledDesc")}
						checked={settings.interactions.selectionPopupEnabled}
						onChange={(e) => {
							const checked = e.currentTarget.checked;
							updateSettings((draft) => {
								draft.interactions.selectionPopupEnabled = checked;
							});
						}}
					/>

					<SettingsToggle
						label={t("settings.basic.autoPin")}
						helperText={t("settings.basic.autoPinDesc")}
						disabled={!settings.interactions.selectionPopupEnabled}
						checked={settings.interactions.autoPin}
						onChange={(e) => {
							const checked = e.currentTarget.checked;
							updateSettings((draft) => {
								draft.interactions.autoPin = checked;
							});
						}}
					/>

					<hr class="pt-divider" />

					<SettingsToggle
						label={t("settings.basic.selectionTranslateEnabled")}
						helperText={t("settings.basic.selectionTranslateEnabledDesc")}
						checked={settings.interactions.selectionTranslateEnabled}
						onChange={(e) => {
							const checked = e.currentTarget.checked;
							updateSettings((draft) => {
								draft.interactions.selectionTranslateEnabled = checked;
							});
						}}
					/>

					<OptionSelect
						label={t("settings.basic.selectionTranslateModifier")}
						helperText={t("settings.basic.selectionTranslateModifierDesc")}
						disabled={!settings.interactions.selectionTranslateEnabled}
						options={modifierOptions()}
						value={settings.interactions.selectionTranslateModifier}
						onChange={(e) => {
							const val = e.currentTarget.value as SelectionTranslateModifier;
							updateSettings((draft) => {
								draft.interactions.selectionTranslateModifier = val;
							});
						}}
					/>
				</FormGrid>
			</SettingsCard>

			<SettingsCard
				title={t("settings.interactions.triggersCardTitle")}
				subtitle={t("settings.interactions.triggersCardDesc")}
				icon={
					<TextCursorInput size={16} strokeWidth={1.75} aria-hidden="true" />
				}
			>
				<FormGrid gap="lg">
					<SettingsToggle
						label={t("settings.basic.inputTranslateEnabled")}
						helperText={t("settings.basic.inputTranslateEnabledDesc")}
						checked={settings.interactions.inputTranslateEnabled}
						onChange={(e) => {
							const checked = e.currentTarget.checked;
							updateSettings((draft) => {
								draft.interactions.inputTranslateEnabled = checked;
							});
						}}
					/>
				</FormGrid>
			</SettingsCard>

			<SettingsCard
				title={t("settings.interactions.shortcutsCardTitle")}
				subtitle={t("settings.interactions.shortcutsCardDesc")}
				icon={<Keyboard size={16} strokeWidth={1.75} aria-hidden="true" />}
			>
				<FormGrid gap="lg">
					<ShortcutInput
						value={settings.interactions.keyboardShortcut}
						enabled={settings.interactions.keyboardShortcutEnabled}
						onChange={(shortcut) =>
							updateSettings((draft) => {
								draft.interactions.keyboardShortcut = shortcut;
							})
						}
						onEnabledChange={(enabled) =>
							updateSettings((draft) => {
								draft.interactions.keyboardShortcutEnabled = enabled;
							})
						}
					/>

					<FormField
						isGroup
						label={t("settings.basic.keyboardShortcutConfigure")}
						helperText={t("settings.basic.keyboardShortcutConfigureDesc")}
					>
						<div>
							<Button
								variant="outline"
								size="sm"
								onClick={openShortcutSettings}
							>
								{t("common.configure")}
							</Button>
						</div>
					</FormField>
				</FormGrid>
			</SettingsCard>
		</div>
	);
};
