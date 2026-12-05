import { RotateCcw } from "@lucide/solid";
import { createSignal, onSettled, Show } from "solid-js";
import { type Browser, browser } from "#imports";
import { Alert } from "~/components/Alert";
import { Button } from "~/components/Button";
import { useSettings } from "~/hooks/settings";
import { STORAGE_KEYS } from "~/utils/constants";
import { t } from "~/utils/i18n";
import { generateDefaultSettings } from "~/utils/settings/default";
import {
	clearSettingsMigrationError,
	getSettingsMigrationError,
	type SettingsMigrationErrorState,
} from "~/utils/settings/helper";

export interface SettingsRecoveryBannerProps {
	class?: string;
}

export const SettingsRecoveryBanner = (props: SettingsRecoveryBannerProps) => {
	const { replaceSettings } = useSettings();
	const [errorInfo, setErrorInfo] =
		createSignal<SettingsMigrationErrorState | null>(null);
	const [resetting, setResetting] = createSignal(false);
	const [resetError, setResetError] = createSignal<string | null>(null);

	onSettled(() => {
		let cancelled = false;

		void getSettingsMigrationError().then((info) => {
			if (!cancelled) {
				setErrorInfo(info ?? null);
			}
		});

		const handleChange = (
			changes: Record<string, Browser.storage.StorageChange>,
			area: Browser.storage.AreaName,
		) => {
			if (area !== "local") return;
			if (!(STORAGE_KEYS.settingsMigrationError in changes)) return;
			const next = changes[STORAGE_KEYS.settingsMigrationError]?.newValue as
				| SettingsMigrationErrorState
				| undefined;
			setErrorInfo(next ?? null);
		};

		browser.storage.onChanged.addListener(handleChange);
		return () => {
			cancelled = true;
			browser.storage.onChanged.removeListener(handleChange);
		};
	});

	const handleReset = async () => {
		if (!confirm(t("settings.advanced.resetSettingsConfirm"))) {
			return;
		}
		setResetting(true);
		setResetError(null);
		try {
			replaceSettings(generateDefaultSettings());
			await clearSettingsMigrationError();
			setErrorInfo(null);
		} catch (error) {
			console.error("Failed to reset corrupted settings:", error);
			setResetError(t("migrationError.resetFailed"));
		} finally {
			setResetting(false);
		}
	};

	return (
		<Show when={errorInfo()}>
			{(info) => (
				<Alert
					variant="warning"
					class={props.class}
					title={t("migrationError.title")}
					actions={
						<Button
							variant="warning"
							size="sm"
							loading={resetting()}
							onClick={handleReset}
						>
							<Show when={!resetting()}>
								<RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
							</Show>
							<span>
								{resetting()
									? t("settings.advanced.resettingSettings")
									: t("migrationError.resetButton")}
							</span>
						</Button>
					}
				>
					<div class="pt-stack pt-stack--xs">
						<p class="pt-text-sm">{t("migrationError.description")}</p>
						<p class="pt-text-xs pt-muted">
							{t("migrationError.detailsLabel")}: {info().message}
						</p>
						<Show when={resetError()}>
							<p class="pt-text-xs pt-danger-text">{resetError()}</p>
						</Show>
					</div>
				</Alert>
			)}
		</Show>
	);
};
