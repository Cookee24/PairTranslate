import type { JSX } from "@solidjs/web";
import {
	type Accessor,
	createContext,
	createEffect,
	createSignal,
	onSettled,
	Show,
	useContext,
} from "solid-js";
import { browser } from "#imports";
import { useSettings } from "~/hooks/settings";
import { createTranslationStyle } from "~/hooks/translation-style";
import { useWebsiteRule } from "~/hooks/website-rule";
import {
	DATA_CONTAINER,
	DATA_HIDE,
	DATA_STYLE,
	DATA_TRANSLATED,
	DATA_TRANSLATION_ICON,
	DATA_TRANSLATION_TEXT,
} from "~/utils/constants";

interface PageStyleContextValue {
	acquire: () => () => void;
}

const PageStyleContext = createContext<PageStyleContextValue | null>(null);

/**
 * Mounts host-page translation stylesheets on demand only while at least one
 * in-text translation consumer is active.
 */
export const PageStyleProvider = (props: { children: JSX.Element }) => {
	const [demands, setDemands] = createSignal<symbol[]>([]);

	const acquire = () => {
		const token = Symbol();
		setDemands((prev) => [...prev, token]);
		return () => {
			setDemands((prev) => prev.filter((item) => item !== token));
		};
	};

	return (
		<PageStyleContext value={{ acquire }}>
			{props.children}
			<Show when={demands().length > 0}>
				<ContentStyle />
				<KatexStyle />
				<TranslationStyle />
			</Show>
		</PageStyleContext>
	);
};

export const usePageStyles = (active: Accessor<boolean> = () => true) => {
	const ctx = useContext(PageStyleContext);
	if (!ctx) return;

	createEffect(active, (isActive) => {
		if (!isActive) return;
		return ctx.acquire();
	});
};

export const ContentStyle = () => {
	onSettled(() => {
		const style = document.createElement("style");
		style.setAttribute(DATA_STYLE, "");
		style.textContent = `[${DATA_CONTAINER}] {
	display: contents; 
} 
[${DATA_TRANSLATED}] { 
	-webkit-line-clamp: unset !important; 
	max-height: unset !important; 
}
[${DATA_HIDE}] {
	display: none !important;
}
[${DATA_TRANSLATION_TEXT}] > p {
	margin: 0;
}
[${DATA_TRANSLATION_TEXT}] > p:last-child {
	display: contents !important;
}
[${DATA_TRANSLATION_ICON}] {
	all: unset;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	vertical-align: text-bottom;
	margin-left: 4px;
	padding: 1px;
	border-radius: 4px;
	color: inherit;
	opacity: 0;
	visibility: hidden;
	pointer-events: none;
	cursor: pointer;
	user-select: none;
	transition: opacity 0.15s ease, visibility 0.15s ease, background-color 0.15s ease;
}
[${DATA_TRANSLATION_ICON}][data-visible] {
	opacity: 0.7;
	visibility: visible;
	pointer-events: auto;
}
[${DATA_TRANSLATION_ICON}][data-visible]:hover,
[${DATA_TRANSLATION_ICON}][data-visible]:focus-visible {
	opacity: 1;
	background-color: color-mix(in srgb, currentColor 10%, transparent);
}
@media (prefers-reduced-motion: reduce) {
	[${DATA_TRANSLATION_ICON}] {
		transition: none;
	}
}`;

		document.head.appendChild(style);
		return () => style.remove();
	});

	return null;
};

export const KatexStyle = () => {
	onSettled(() => {
		const link = document.createElement("link");
		const url = browser.runtime.getURL("/katex/katex.min.css");
		link.setAttribute(DATA_STYLE, "");
		link.setAttribute("rel", "stylesheet");
		link.setAttribute("href", url);
		document.head.appendChild(link);
		return () => link.remove();
	});

	return null;
};

export const TranslationStyle = () => {
	const { settings } = useSettings();
	const websiteRule = useWebsiteRule();
	const style = document.createElement("style");
	style.setAttribute(DATA_STYLE, "");

	const css = createTranslationStyle(
		() => websiteRule.translationStyle ?? settings.general.translationStyle,
	);

	createEffect(css, (cssText) => {
		style.textContent = `[${DATA_TRANSLATION_TEXT}] { ${cssText} }`;
	});

	onSettled(() => {
		document.head.appendChild(style);
		return () => style.remove();
	});

	return null;
};
