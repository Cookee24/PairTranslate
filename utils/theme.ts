export type ResolvedTheme = "light" | "dark";

export const resolveTheme = (
	theme: "light" | "dark" | "system" | (string & {}),
): ResolvedTheme => {
	if (theme === "dark") return "dark";
	if (theme === "light") return "light";
	if (
		typeof window !== "undefined" &&
		typeof window.matchMedia === "function"
	) {
		return window.matchMedia("(prefers-color-scheme: dark)").matches
			? "dark"
			: "light";
	}
	return "light";
};

export const getThemeClass = (theme: string): ResolvedTheme =>
	resolveTheme(theme);
