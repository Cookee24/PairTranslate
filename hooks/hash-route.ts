import { type Accessor, createSignal, onSettled } from "solid-js";

export const OPTIONS_ROUTES = [
	"general",
	"translation",
	"interactions",
	"services",
	"website-rules",
	"system",
] as const;

export type OptionsRoute = (typeof OPTIONS_ROUTES)[number];

const ROUTE_SET = new Set<string>(OPTIONS_ROUTES);

const LEGACY_ROUTE_MAP: Record<string, OptionsRoute> = {
	basic: "general",
	llm: "services",
	traditional: "services",
	"flow-control": "services",
	advanced: "system",
	about: "system",
};

export function parseHashRoute(hash: string): OptionsRoute {
	const cleaned =
		hash.replace(/^#/, "").replace(/^\/+/, "").split("?")[0] ?? "";
	const segment = cleaned.split("/")[0] ?? "";
	if (ROUTE_SET.has(segment)) return segment as OptionsRoute;
	return LEGACY_ROUTE_MAP[segment] ?? "general";
}

export interface HashRouteController {
	route: Accessor<OptionsRoute>;
	navigate: (id: OptionsRoute) => void;
}

export function createHashRoute(
	win: Pick<
		Window,
		"location" | "addEventListener" | "removeEventListener"
	> = window,
): HashRouteController {
	const [route, setRoute] = createSignal<OptionsRoute>(
		parseHashRoute(win.location.hash),
	);

	const syncFromHash = () => {
		setRoute(parseHashRoute(win.location.hash));
	};

	onSettled(() => {
		syncFromHash();
		win.addEventListener("hashchange", syncFromHash);
		return () => {
			win.removeEventListener("hashchange", syncFromHash);
		};
	});

	const navigate = (id: OptionsRoute) => {
		const targetHash = `#/${id}`;
		if (win.location.hash !== targetHash) {
			win.location.hash = targetHash;
		}
		setRoute(id);
	};

	return { route, navigate };
}
