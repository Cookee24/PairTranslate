import { describe, expect, test } from "bun:test";
import { createRoot, createSignal, flush } from "solid-js";
import { createTheme, type ThemePreference } from "./theme";

function createMockMediaWindow(initialDark: boolean) {
	const listeners = new Set<(e: MediaQueryListEvent) => void>();
	const mql = {
		matches: initialDark,
		addEventListener(type: string, fn: (e: MediaQueryListEvent) => void) {
			if (type === "change") listeners.add(fn);
		},
		removeEventListener(type: string, fn: (e: MediaQueryListEvent) => void) {
			if (type === "change") listeners.delete(fn);
		},
	} as unknown as MediaQueryList;

	return {
		matchMedia: () => mql,
		setMatches(next: boolean) {
			(mql as { matches: boolean }).matches = next;
			for (const fn of listeners) {
				fn({ matches: next } as MediaQueryListEvent);
			}
		},
		listenerCount: () => listeners.size,
	};
}

describe("hooks/theme", () => {
	test("tracks explicit light/dark preferences and system media query changes", () => {
		const mockWin = createMockMediaWindow(true);
		let setPref!: (next: ThemePreference) => void;
		let resolved!: () => "light" | "dark";

		const dispose = createRoot((d) => {
			const [pref, _setPref] = createSignal<ThemePreference>("system");
			setPref = _setPref;
			resolved = createTheme(pref, mockWin);
			return d;
		});

		flush();
		expect(resolved()).toBe("dark");
		expect(mockWin.listenerCount()).toBe(1);

		mockWin.setMatches(false);
		flush();
		expect(resolved()).toBe("light");

		// Switching to explicit theme unsubscribes from media query
		setPref("dark");
		flush();
		expect(resolved()).toBe("dark");
		expect(mockWin.listenerCount()).toBe(0);

		setPref("light");
		flush();
		expect(resolved()).toBe("light");

		setPref("system");
		flush();
		expect(mockWin.listenerCount()).toBe(1);

		dispose();
		expect(mockWin.listenerCount()).toBe(0);
	});
});
