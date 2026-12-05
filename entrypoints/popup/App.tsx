import { ExternalLink, Power, Settings } from "@lucide/solid";
import {
	createEffect,
	createMemo,
	createSignal,
	Loading,
	Match,
	Switch,
} from "solid-js";
import { Button } from "~/components/Button";
import { SegmentedControl } from "~/components/SegmentedControl";
import { Spinner } from "~/components/Spinner";
import { Tooltip } from "~/components/Tooltip";
import { SettingsProvider, useSettings } from "~/hooks/settings";
import { createTheme } from "~/hooks/theme";
import { matchWebsiteRule } from "~/utils/domain-matcher";
import { t } from "~/utils/i18n";
import { openOptionsPage } from "~/utils/options-page";
import { openTranslatorPopup } from "~/utils/translator-window";
import { getCurrentDomain } from "./get-current";
import Overall from "./pages/Overall";
import Website from "./pages/Website";

type PopupTab = "global" | "website";

const PopupContent = () => {
	const { settings, updateSettings } = useSettings();
	const domain = createMemo(getCurrentDomain);
	const [selectedTab, setSelectedTab] = createSignal<PopupTab | null>(null);

	const activeTab = createMemo<PopupTab>(() => {
		const explicit = selectedTab();
		if (explicit) return explicit;
		const host = domain();
		if (!host) return "global";
		return matchWebsiteRule(settings.websiteRules, host) !== null
			? "website"
			: "global";
	});

	const handleToggleEnabled = () => {
		updateSettings((draft) => {
			draft.general.enabled = !draft.general.enabled;
		});
	};

	const handleOpenTranslator = async () => {
		await openTranslatorPopup();
		window.close();
	};

	const handleOpenOptions = async () => {
		await openOptionsPage();
		window.close();
	};

	return (
		<>
			<header class="pt-popup-header">
				<div class="pt-popup-brand">
					<span
						class={[
							"pt-popup-brand__dot",
							{ "pt-popup-brand__dot--active": settings.general.enabled },
						]}
						aria-hidden="true"
					/>
					<span class="pt-popup-brand__title">{t("meta.name")}</span>
				</div>

				<div class="pt-popup-header__actions">
					<Tooltip
						tip={
							settings.general.enabled
								? t("common.enabled")
								: t("common.disabled")
						}
						position="bottom"
					>
						<Button
							size="sm"
							iconOnly
							variant={settings.general.enabled ? "primary" : "ghost"}
							aria-pressed={settings.general.enabled ? "true" : "false"}
							aria-label={
								settings.general.enabled
									? t("common.enabled")
									: t("common.disabled")
							}
							onClick={handleToggleEnabled}
						>
							<Power size={15} strokeWidth={1.75} aria-hidden="true" />
						</Button>
					</Tooltip>

					<Tooltip
						tip={t("popup.navigation.openTranslatorWindow")}
						position="bottom"
					>
						<Button
							size="sm"
							iconOnly
							variant="ghost"
							aria-label={t("popup.navigation.openTranslatorWindow")}
							onClick={() => void handleOpenTranslator()}
						>
							<ExternalLink size={15} strokeWidth={1.75} aria-hidden="true" />
						</Button>
					</Tooltip>

					<Tooltip tip={t("popup.navigation.openOptions")} position="bottom">
						<Button
							size="sm"
							iconOnly
							variant="ghost"
							aria-label={t("popup.navigation.openOptions")}
							onClick={() => void handleOpenOptions()}
						>
							<Settings size={15} strokeWidth={1.75} aria-hidden="true" />
						</Button>
					</Tooltip>
				</div>
			</header>

			<Loading
				fallback={
					<div class="pt-popup-body">
						<div class="pt-between">
							<Spinner size="md" variant="accent" />
						</div>
					</div>
				}
			>
				<div class="pt-popup-switcher">
					<SegmentedControl
						role="tablist"
						full
						size="sm"
						value={activeTab()}
						onChange={(tab) => setSelectedTab(tab)}
						options={[
							{ value: "global", label: t("popup.tabs.global") },
							{ value: "website", label: t("popup.tabs.website") },
						]}
					/>
				</div>

				<main class="pt-popup-body">
					<Switch>
						<Match when={activeTab() === "global"}>
							<Overall domain={domain() ?? ""} />
						</Match>
						<Match when={activeTab() === "website"}>
							<Website domain={domain() ?? ""} />
						</Match>
					</Switch>
				</main>
			</Loading>
		</>
	);
};

const ThemedShell = () => {
	const theme = createTheme();

	createEffect(theme, (next) => {
		document.documentElement.setAttribute("data-theme", next);
	});

	return (
		<div class="pt-popup-shell" data-theme={theme()}>
			<PopupContent />
		</div>
	);
};

export default () => {
	return (
		<SettingsProvider
			fallback={
				<div class="pt-popup-shell">
					<div class="pt-fullscreen-loading">
						<Spinner size="lg" variant="accent" />
					</div>
				</div>
			}
		>
			<ThemedShell />
		</SettingsProvider>
	);
};
