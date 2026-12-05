import { browser } from "#imports";
import { ContentStyle, KatexStyle, TranslationStyle } from "~/components/Style";
import { ProgressIndicatorProvider } from "~/hooks/progress-indicator";
import { SettingsProvider } from "~/hooks/settings";
import { createTheme } from "~/hooks/theme";
import { WebsiteRuleProvider } from "~/hooks/website-rule";
import { PopupProvider, PopupRenderer } from "./components/Popup";
import ProgressIndicator from "./components/ProgressIndicator";
import TipRenderer from "./components/TipRenderer";
import TranslatorHost from "./components/TranslatorHost";

const OverlayShell = () => {
	const theme = createTheme();

	return (
		<div class="pt-overlay-root" data-theme={theme()}>
			<link
				rel="stylesheet"
				href={browser.runtime.getURL("/katex/katex.min.css")}
			/>
			<ContentStyle />
			<KatexStyle />
			<TranslationStyle />
			<ProgressIndicatorProvider>
				<PopupProvider>
					<TranslatorHost />
					<TipRenderer />
					<PopupRenderer />
					<ProgressIndicator />
				</PopupProvider>
			</ProgressIndicatorProvider>
		</div>
	);
};

export default () => (
	<SettingsProvider>
		<WebsiteRuleProvider>
			<OverlayShell />
		</WebsiteRuleProvider>
	</SettingsProvider>
);
