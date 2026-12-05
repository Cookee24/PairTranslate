import { describe, expect, test } from "bun:test";
import { createRoot, flush } from "solid-js";
import { createHashRoute, parseHashRoute } from "./hash-route";

function createMockWindow(initialHash = "") {
	const listeners = new Set<() => void>();
	return {
		location: { hash: initialHash } as Location,
		addEventListener(type: string, fn: EventListenerOrEventListenerObject) {
			if (type === "hashchange" && typeof fn === "function") {
				listeners.add(fn as () => void);
			}
		},
		removeEventListener(type: string, fn: EventListenerOrEventListenerObject) {
			if (type === "hashchange" && typeof fn === "function") {
				listeners.delete(fn as () => void);
			}
		},
		emitHashChange(nextHash: string) {
			this.location.hash = nextHash;
			for (const fn of listeners) fn();
		},
		listenerCount: () => listeners.size,
	};
}

describe("hooks/hash-route", () => {
	test("parses valid hash routes, maps legacy routes, and falls back unknown hashes to general", () => {
		expect(parseHashRoute("")).toBe("general");
		expect(parseHashRoute("#/")).toBe("general");
		expect(parseHashRoute("#/interactions")).toBe("interactions");
		expect(parseHashRoute("#/services")).toBe("services");
		expect(parseHashRoute("#/website-rules")).toBe("website-rules");
		expect(parseHashRoute("#/system")).toBe("system");
		// Legacy routes map to the reorganized routes
		expect(parseHashRoute("#/basic")).toBe("general");
		expect(parseHashRoute("#/llm")).toBe("services");
		expect(parseHashRoute("#/traditional")).toBe("services");
		expect(parseHashRoute("#/flow-control")).toBe("services");
		expect(parseHashRoute("#/advanced")).toBe("system");
		expect(parseHashRoute("#/about")).toBe("system");
		expect(parseHashRoute("#/unknown")).toBe("general");
	});

	test("navigates, synchronizes hashchange events, and cleans up listener", () => {
		const mockWin = createMockWindow("#/translation");
		let ctrl!: ReturnType<typeof createHashRoute>;

		const dispose = createRoot((d) => {
			ctrl = createHashRoute(mockWin);
			return d;
		});

		flush();
		expect(ctrl.route()).toBe("translation");
		expect(mockWin.listenerCount()).toBe(1);

		ctrl.navigate("services");
		flush();
		expect(mockWin.location.hash).toBe("#/services");
		expect(ctrl.route()).toBe("services");

		mockWin.emitHashChange("#/about");
		flush();
		expect(ctrl.route()).toBe("system");

		mockWin.emitHashChange("#/invalid");
		flush();
		expect(ctrl.route()).toBe("general");

		dispose();
		expect(mockWin.listenerCount()).toBe(0);
	});
});
