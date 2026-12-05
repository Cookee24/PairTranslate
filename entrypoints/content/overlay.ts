import { type JSX, render } from "@solidjs/web";
import { DATA_CONTAINER, DATA_STYLE } from "~/utils/constants";

let _dispose: (() => void) | null = null;

export const mountOverlay = (app: () => JSX.Element) => {
	const container = document.createElement("div");
	container.style.display = "contents";
	container.setAttribute(DATA_CONTAINER, "");
	const root = container.attachShadow({ mode: "open" });

	const stylePromise =
		import.meta.env.MODE === "production"
			? window.rpc.getShadowCss()
			: import("~/utils/css").then(({ getShadowCss }) => getShadowCss());

	let cancelled = false;

	stylePromise.then((shadowCss: string) =>
		requestAnimationFrame(() => {
			if (cancelled) return;

			let shadowStyleEl: HTMLStyleElement | null = null;
			let usedAdopted = false;
			if (
				typeof CSSStyleSheet !== "undefined" &&
				"adoptedStyleSheets" in root
			) {
				try {
					const sheet = new CSSStyleSheet();
					sheet.replaceSync(shadowCss);
					root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
					usedAdopted = true;
				} catch {
					usedAdopted = false;
				}
			}

			if (!usedAdopted) {
				shadowStyleEl = document.createElement("style");
				shadowStyleEl.textContent = shadowCss;
				shadowStyleEl.setAttribute(DATA_STYLE, "");
				root.appendChild(shadowStyleEl);
			}

			document.body.appendChild(container);

			_dispose?.();
			const solidDispose = render(app, root);
			_dispose = () => {
				solidDispose();
				container.remove();
				shadowStyleEl?.remove();
				_dispose = null;
			};
		}),
	);

	return () => {
		cancelled = true;
		_dispose?.();
	};
};
