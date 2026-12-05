import { Menu } from "@lucide/solid";
import { createEffect, createSignal, Match, Switch } from "solid-js";
import { Button } from "~/components/Button";
import { SettingsRecoveryBanner } from "~/components/SettingsRecoveryBanner";
import { Spinner } from "~/components/Spinner";
import { createHashRoute, type OptionsRoute } from "~/hooks/hash-route";
import { SettingsProvider } from "~/hooks/settings";
import { createTheme } from "~/hooks/theme";
import { t } from "~/utils/i18n";
import Nav from "./components/Nav";
import General from "./pages/General";
import Interactions from "./pages/Interactions";
import Services from "./pages/Services";
import System from "./pages/System";
import Translation from "./pages/Translation";
import WebsiteRules from "./pages/WebsiteRules";

const OptionsShell = () => {
	const theme = createTheme();
	const { route, navigate } = createHashRoute();
	const [mobileNavOpen, setMobileNavOpen] = createSignal(false);

	createEffect(theme, (next) => {
		document.documentElement.setAttribute("data-theme", next);
	});

	const handleNavigate = (nextRoute: OptionsRoute) => {
		navigate(nextRoute);
		setMobileNavOpen(false);
	};

	return (
		<div class="pt-options-shell" data-theme={theme()}>
			<Nav
				activeRoute={route()}
				onNavigate={handleNavigate}
				mobileOpen={mobileNavOpen()}
				onCloseMobile={() => setMobileNavOpen(false)}
			/>

			<div class="pt-options-main">
				<header class="pt-options-topbar">
					<Button
						size="sm"
						variant="ghost"
						iconOnly
						aria-label={t("options.nav.openMenu")}
						aria-expanded={mobileNavOpen() ? "true" : "false"}
						onClick={() => setMobileNavOpen(true)}
					>
						<Menu size={18} strokeWidth={1.75} aria-hidden="true" />
					</Button>
					<span class="pt-sidebar__title">{t("meta.name")}</span>
					<span />
				</header>

				<main class="pt-options-content">
					<SettingsRecoveryBanner />

					<Switch
						fallback={<General navId="general" onNavigate={handleNavigate} />}
					>
						<Match when={route() === "general"}>
							<General navId="general" onNavigate={handleNavigate} />
						</Match>
						<Match when={route() === "translation"}>
							<Translation navId="translation" />
						</Match>
						<Match when={route() === "interactions"}>
							<Interactions navId="interactions" />
						</Match>
						<Match when={route() === "services"}>
							<Services navId="services" />
						</Match>
						<Match when={route() === "website-rules"}>
							<WebsiteRules navId="website-rules" />
						</Match>
						<Match when={route() === "system"}>
							<System navId="system" />
						</Match>
					</Switch>
				</main>
			</div>
		</div>
	);
};

export default () => (
	<SettingsProvider
		fallback={
			<div class="pt-fullscreen-loading">
				<Spinner size="lg" variant="accent" />
			</div>
		}
	>
		<OptionsShell />
	</SettingsProvider>
);
