import { getOwner, onCleanup } from "solid-js";

type ListenerMap = WeakMap<Element, Set<() => void>>;

const resolveElement = (node: Node): Element | null =>
	node instanceof Element ? node : node.parentElement;

const addListener = (
	map: ListenerMap,
	element: Element,
	listener: () => void,
) => {
	let listeners = map.get(element);
	if (!listeners) {
		listeners = new Set();
		map.set(element, listeners);
	}
	listeners.add(listener);
};

const flushListeners = (map: ListenerMap, element: Element) => {
	const listeners = map.get(element);
	if (!listeners) return;
	map.delete(element);
	for (const listener of listeners) {
		listener();
	}
};

export function createNodeObserver(options?: IntersectionObserverInit) {
	let intersectListeners: ListenerMap = new WeakMap();
	let removeListeners: ListenerMap = new WeakMap();
	let disconnected = false;

	const intersectionObserver = new IntersectionObserver((entries) => {
		for (const entry of entries) {
			if (!entry.isIntersecting) continue;
			const element = entry.target;
			// Stop observing intersection once entered; DOM removal is still tracked below.
			intersectionObserver.unobserve(element);
			flushListeners(intersectListeners, element);
		}
	}, options);

	const handleElementRemoved = (element: Element) => {
		intersectionObserver.unobserve(element);
		intersectListeners.delete(element);
		flushListeners(removeListeners, element);
	};

	const mutationObserver = new MutationObserver((mutations) => {
		for (const mutation of mutations) {
			for (const removedNode of mutation.removedNodes) {
				if (!(removedNode instanceof Element) || removedNode.isConnected) {
					continue;
				}
				handleElementRemoved(removedNode);
				if (removedNode.firstElementChild) {
					const walker = document.createTreeWalker(
						removedNode,
						NodeFilter.SHOW_ELEMENT,
					);
					let current = walker.nextNode();
					while (current) {
						handleElementRemoved(current as Element);
						current = walker.nextNode();
					}
				}
			}
		}
	});

	const root = document.body ?? document.documentElement;
	if (root) {
		mutationObserver.observe(root, {
			childList: true,
			subtree: true,
		});
	}

	const listenIntersectionOrRemove = (
		node: Node,
		callback: (intersectOrRemove: boolean) => void,
	) => {
		if (disconnected) return;
		const element = resolveElement(node);
		if (!element) {
			callback(false);
			return;
		}

		addListener(intersectListeners, element, () => callback(true));
		addListener(removeListeners, element, () => callback(false));
		intersectionObserver.observe(element);
	};

	const listenRemove = (node: Node, callback: () => void) => {
		if (disconnected) return;
		const element = resolveElement(node);
		if (!element) {
			callback();
			return;
		}

		addListener(removeListeners, element, callback);
	};

	const disconnect = () => {
		if (disconnected) return;
		disconnected = true;
		intersectionObserver.disconnect();
		mutationObserver.disconnect();
		intersectListeners = new WeakMap();
		removeListeners = new WeakMap();
	};

	if (getOwner()) {
		onCleanup(disconnect);
	}

	return [listenIntersectionOrRemove, listenRemove, disconnect] as const;
}
