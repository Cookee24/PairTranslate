import {
	type Accessor,
	createEffect,
	createMemo,
	createSignal,
} from "solid-js";
import { useSettings } from "~/hooks/settings";

export type ResolvedTheme = "light" | "dark";
export type ThemePreference = "light" | "dark" | "system";

export const createTheme = (
	themePreference?: () => ThemePreference,
	win: Pick<Window, "matchMedia"> | undefined = typeof window !== "undefined"
		? window
		: undefined,
): Accessor<ResolvedTheme> => {
	const getPreference =
		themePreference ??
		(() => {
			const { settings } = useSettings();
			return () => settings.general.theme;
		})();

	const readSystemDark = () =>
		typeof win?.matchMedia === "function"
			? win.matchMedia("(prefers-color-scheme: dark)").matches
			: false;

	const [systemTheme, setSystemTheme] = createSignal<ResolvedTheme>(
		readSystemDark() ? "dark" : "light",
	);

	createEffect(
		() => getPreference() === "system",
		(isSystem) => {
			if (!isSystem || typeof win?.matchMedia !== "function") return;
			const mediaQuery = win.matchMedia("(prefers-color-scheme: dark)");
			const updateSystemTheme = (e: MediaQueryListEvent | MediaQueryList) => {
				setSystemTheme(e.matches ? "dark" : "light");
			};
			updateSystemTheme(mediaQuery);
			mediaQuery.addEventListener("change", updateSystemTheme);
			return () => {
				mediaQuery.removeEventListener("change", updateSystemTheme);
			};
		},
	);

	return createMemo(() => {
		const pref = getPreference();
		return pref === "system" ? systemTheme() : pref;
	});
};
