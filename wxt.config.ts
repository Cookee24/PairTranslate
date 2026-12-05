import solid from "@solidjs/vite-plugin";
import { defineConfig } from "wxt";
import { cssSpringPlugin } from "./scripts/css-spring";
import { OPEN_TRANSLATOR_POPUP_COMMAND } from "./utils/constants";

// See https://wxt.dev/api/config.html
export default defineConfig({
	imports: false,
	modules: ["@wxt-dev/i18n/module", "@wxt-dev/auto-icons"],
	autoIcons: {
		developmentIndicator: false,
	},
	manifest: {
		name: "__MSG_meta_name__",
		description: "__MSG_meta_description__",
		version: process.env.npm_package_version || "0.0.0",
		permissions: ["storage"],
		host_permissions: ["<all_urls>"],
		default_locale: "en",
		commands: {
			[OPEN_TRANSLATOR_POPUP_COMMAND]: {
				suggested_key: {
					default: "Alt+Shift+T",
				},
				description: "__MSG_commands_openTranslatorPopup__",
				global: true,
			},
		},
		web_accessible_resources: [
			{
				resources: ["katex/*", "icons/*", "iframe.html"],
				matches: ["<all_urls>"],
			},
		],
	},
	hooks: {
		"prepare:publicPaths": (_wxt, paths) => {
			paths.push("content-scripts/content.css");
		},
	},
	vite: (configEnv) => ({
		plugins: [
			solid(),
			cssSpringPlugin(),
			configEnv.mode === "production" && {
				// https://issues.chromium.org/issues/395595611
				name: "fix-encoding",
				outputOptions(options) {
					return {
						...options,
						charset: "ascii",
					};
				},
			},
		],
		build: {
			target: "esnext",
		},
		define: {
			__APP_VERSION__: JSON.stringify(
				process.env.npm_package_version || "0.0.0",
			),
		},
	}),
});
