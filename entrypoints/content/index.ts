import "~/styles/shadow.css";
import { defineContentScript } from "#imports";
import { untilAlive } from "~/utils/alive";
import { listenEnabled } from "~/utils/settings/helper";
import App from "./App";
import { mountOverlay } from "./overlay";

export default defineContentScript({
	matches: ["<all_urls>"],
	cssInjectionMode: "ui",
	main: () =>
		untilAlive().then(() =>
			requestIdleCallback(
				async () => {
					let last = false;
					let dispose = () => {};
					listenEnabled((enabled) => {
						if (last === enabled) return;
						if (enabled) {
							dispose = mountOverlay(App);
						} else {
							dispose();
						}
						last = enabled;
					});
				},
				{ timeout: 500 },
			),
		),
});
