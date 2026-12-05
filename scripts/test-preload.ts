import { mock } from "bun:test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { transform } from "@solidjs/compiler";
import { plugin } from "bun";

const require = createRequire(import.meta.url);

const signalsDevPath = require
	.resolve("@solidjs/signals")
	.replace(/dist\/.*$/, "dist/dev.js");
const solidDevPath = require
	.resolve("solid-js")
	.replace(/dist\/[^/]+$/, "dist/solid.dev.js");
const webDevPath = require
	.resolve("@solidjs/web")
	.replace(/dist\/[^/]+$/, "dist/web.dev.js");

const signalsDev = await import(signalsDevPath);
mock.module("@solidjs/signals", () => signalsDev);

const solidDev = await import(solidDevPath);
mock.module("solid-js", () => solidDev);

const webDev = await import(webDevPath);
mock.module("@solidjs/web", () => webDev);

plugin({
	name: "solid-2-tsx-test",
	setup(build) {
		build.onLoad({ filter: /\.tsx$/ }, async (args) => {
			const source = await readFile(args.path, "utf8");
			const result = transform(source, {
				filename: args.path,
				dev: true,
			});
			return {
				contents: result.code,
				loader: "ts",
			};
		});
	},
});
