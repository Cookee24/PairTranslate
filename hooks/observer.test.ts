import { afterEach, describe, expect, test } from "bun:test";
import { createRoot } from "solid-js";
import { createNodeObserver } from "./observer";

class FakeNode {
	parentElement: FakeElement | null = null;
}

class FakeElement extends FakeNode {
	isConnected = true;
	children: FakeElement[] = [];

	get firstElementChild(): FakeElement | null {
		return this.children[0] ?? null;
	}

	appendChild(child: FakeElement) {
		child.parentElement = this;
		this.children.push(child);
		return child;
	}
}

describe("hooks/observer", () => {
	const originalGlobals = {
		Element: globalThis.Element,
		IntersectionObserver: globalThis.IntersectionObserver,
		MutationObserver: globalThis.MutationObserver,
		NodeFilter: globalThis.NodeFilter,
		document: globalThis.document,
	};

	afterEach(() => {
		Object.assign(globalThis, originalGlobals);
	});

	function setupDomMocks() {
		const observed = new Set<Element>();
		let capturedOptions: IntersectionObserverInit | undefined;
		let intersectionCb: IntersectionObserverCallback | undefined;
		let mutationCb: MutationCallback | undefined;
		let intersectionDisconnected = false;
		let mutationDisconnected = false;

		class MockIntersectionObserver {
			constructor(
				cb: IntersectionObserverCallback,
				options?: IntersectionObserverInit,
			) {
				intersectionCb = cb;
				capturedOptions = options;
			}

			observe(el: Element) {
				observed.add(el);
			}

			unobserve(el: Element) {
				observed.delete(el);
			}

			disconnect() {
				intersectionDisconnected = true;
				observed.clear();
			}
		}

		class MockMutationObserver {
			constructor(cb: MutationCallback) {
				mutationCb = cb;
			}

			observe() {}

			disconnect() {
				mutationDisconnected = true;
			}
		}

		const collectElements = (root: FakeElement): FakeElement[] => {
			const list: FakeElement[] = [];
			for (const child of root.children) {
				list.push(child, ...collectElements(child));
			}
			return list;
		};

		Object.assign(globalThis, {
			Element: FakeElement,
			IntersectionObserver: MockIntersectionObserver,
			MutationObserver: MockMutationObserver,
			NodeFilter: { SHOW_ELEMENT: 1 },
			document: {
				body: new FakeElement(),
				createTreeWalker(root: FakeElement) {
					const nodes = collectElements(root);
					let idx = 0;
					return {
						nextNode: () => (idx < nodes.length ? nodes[idx++] : null),
					};
				},
			},
		});

		return {
			observed,
			getOptions: () => capturedOptions,
			isDisconnected: () => intersectionDisconnected && mutationDisconnected,
			emitIntersect(element: FakeElement, isIntersecting = true) {
				intersectionCb?.(
					[
						{
							target: element as unknown as Element,
							isIntersecting,
						} as IntersectionObserverEntry,
					],
					{} as IntersectionObserver,
				);
			},
			emitRemove(...nodes: FakeElement[]) {
				mutationCb?.(
					[
						{
							removedNodes: nodes as unknown as NodeList,
						} as MutationRecord,
					],
					{} as MutationObserver,
				);
			},
		};
	}

	test("passes options, unobserves after intersection, and still tracks removal", () => {
		const env = setupDomMocks();
		const el = new FakeElement();
		const events: boolean[] = [];

		const [listenIntersectionOrRemove, , disconnect] = createNodeObserver({
			rootMargin: "25% 0px 50% 0px",
		});

		expect(env.getOptions()).toEqual({ rootMargin: "25% 0px 50% 0px" });

		listenIntersectionOrRemove(el as unknown as Node, (v) => events.push(v));
		expect(env.observed.has(el as unknown as Element)).toBe(true);

		// Non-intersecting callback does nothing
		env.emitIntersect(el, false);
		expect(events).toEqual([]);
		expect(env.observed.has(el as unknown as Element)).toBe(true);

		// First intersection notifies once and unobserves intersection
		env.emitIntersect(el, true);
		expect(events).toEqual([true]);
		expect(env.observed.has(el as unknown as Element)).toBe(false);

		// Removal still fires false even after intersection unobserve
		el.isConnected = false;
		env.emitRemove(el);
		expect(events).toEqual([true, false]);

		disconnect();
		expect(env.isDisconnected()).toBe(true);
	});

	test("handles shared parent elements without re-triggering already-notified listeners", () => {
		const env = setupDomMocks();
		const parent = new FakeElement();
		const text1 = new FakeNode();
		text1.parentElement = parent;
		const text2 = new FakeNode();
		text2.parentElement = parent;

		const events1: boolean[] = [];
		const events2: boolean[] = [];

		const [listenIntersectionOrRemove] = createNodeObserver();

		listenIntersectionOrRemove(text1 as unknown as Node, (v) =>
			events1.push(v),
		);
		env.emitIntersect(parent, true);
		expect(events1).toEqual([true]);

		listenIntersectionOrRemove(text2 as unknown as Node, (v) =>
			events2.push(v),
		);
		env.emitIntersect(parent, true);
		expect(events1).toEqual([true]);
		expect(events2).toEqual([true]);

		parent.isConnected = false;
		env.emitRemove(parent);
		expect(events1).toEqual([true, false]);
		expect(events2).toEqual([true, false]);
	});

	test("notifies descendant listeners when an ancestor is removed, and skips moved nodes", () => {
		const env = setupDomMocks();
		const container = new FakeElement();
		const childA = new FakeElement();
		const childB = new FakeElement();
		container.appendChild(childA);
		container.appendChild(childB);

		let removedA = 0;
		let removedB = 0;
		const [listenIntersectionOrRemove, listenRemove] = createNodeObserver();

		listenIntersectionOrRemove(childA as unknown as Node, (v) => {
			if (!v) removedA += 1;
		});
		listenRemove(childB as unknown as Node, () => {
			removedB += 1;
		});

		// Re-inserted / still connected node should not be treated as removed
		env.emitRemove(container);
		expect(removedA).toBe(0);
		expect(removedB).toBe(0);

		// Disconnected ancestor removal clears both children
		container.isConnected = false;
		childA.isConnected = false;
		childB.isConnected = false;
		env.emitRemove(container);
		expect(removedA).toBe(1);
		expect(removedB).toBe(1);
		expect(env.observed.has(childA as unknown as Element)).toBe(false);
	});

	test("cleans up automatically with Solid owner and ignores post-disconnect calls", () => {
		const env = setupDomMocks();
		const el = new FakeElement();
		let calls = 0;

		let disposeLate!: ReturnType<typeof createNodeObserver>[0];
		const dispose = createRoot((d) => {
			const [listenIntersectionOrRemove] = createNodeObserver();
			listenIntersectionOrRemove(el as unknown as Node, () => {
				calls += 1;
			});
			disposeLate = listenIntersectionOrRemove;
			return d;
		});

		dispose();
		expect(env.isDisconnected()).toBe(true);

		disposeLate(el as unknown as Node, () => {
			calls += 1;
		});
		expect(env.observed.size).toBe(0);
		expect(calls).toBe(0);
	});
});
