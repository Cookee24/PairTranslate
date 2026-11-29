import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";
import { OPEN_TRANSLATOR_POPUP_COMMAND } from "./utils/constants";

const shim = (name: string) =>
	fileURLToPath(new URL(`./utils/epub/shims/${name}.ts`, import.meta.url));

// See https://wxt.dev/api/config.html
export default defineConfig({
	imports: false,
	modules: [
		"@wxt-dev/module-solid",
		"@wxt-dev/i18n/module",
		"@wxt-dev/auto-icons",
	],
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
	vite: (configEnv) => ({
		resolve: {
			// `@smoores/epub` (the EPUB translator) imports Node modules; only
			// its file-path APIs use them, which the extension never calls.
			alias: [
				{ find: /^(node:)?path(\/posix)?$/, replacement: "pathe" },
				{
					find: /^(node:fs\/promises|@smoores\/fs)$/,
					replacement: shim("fs"),
				},
				{ find: /^node:crypto$/, replacement: shim("crypto") },
			],
		},
		plugins: [
			tailwindcss(),
			{
				// Tailwind doesn't provide any official way to convert rem to px, so we do it ourselves
				name: "vite-plugin-rem-to-px",
				async transform(code, id) {
					if (id.includes("shadow.css")) {
						return code.replace(/([\d.]+)rem/g, (_, p1) => {
							const px = Math.round(parseFloat(p1) * 16);
							return `${px}px`;
						});
					}
					return null;
				},
			},
			configEnv.mode === "production" && {
				// https://issues.chromium.org/issues/395595611
				name: "fix-encoding",
				generateBundle(_, bundle) {
					for (const file in bundle) {
						const list = ["content"];
						if (
							bundle[file].type === "chunk" &&
							list.some((item) => file.includes(item))
						) {
							const codeUTF8 = bundle[file].code
								.split("")
								.map((c) =>
									c.charCodeAt(0) <= 0x7f
										? c
										: `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
								)
								.join("");
							bundle[file].code = codeUTF8;
						}
					}
				},
			},
		],
		define: {
			__APP_VERSION__: JSON.stringify(
				process.env.npm_package_version || "0.0.0",
			),
		},
	}),
});
