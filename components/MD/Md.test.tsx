import { afterEach, beforeEach, expect, test } from "bun:test";
import { render } from "solid-js/web";
import type { InlineTokenMap } from "~/utils/markdown";
import { Md } from "./Md";

let host: HTMLDivElement;
let dispose: (() => void) | undefined;

beforeEach(() => {
	host = document.createElement("div");
	document.body.appendChild(host);
});

afterEach(() => {
	dispose?.();
	dispose = undefined;
	host.remove();
});

test("renders placeholders as clones of the original inline nodes", () => {
	const code = document.createElement("code");
	code.textContent = "Ride";
	code.className = "inline-code";
	const sup = document.createElement("sup");
	sup.innerHTML = '<a href="#fn">13</a>';
	const tokens: InlineTokenMap = new Map([
		["[[PT0]]", code],
		["[[PT1]]", sup],
	]);

	dispose = render(
		() => <Md text="传递 [[PT0]]，见 [[PT1]]。" tokens={tokens} />,
		host,
	);

	expect(host.querySelector("code")?.textContent).toBe("Ride");
	expect(host.querySelector("code")?.className).toBe("inline-code");
	expect(host.querySelector("sup a")?.getAttribute("href")).toBe("#fn");
	expect(host.textContent).toBe("传递 Ride，见 13。");
});

test("strips duplicate ids, event handlers, and unsafe links from clones", () => {
	const code = document.createElement("code");
	code.id = "duplicate";
	code.setAttribute("onclick", "alert(1)");
	code.setAttribute("data-pt-translated", "");
	const link = document.createElement("a");
	link.setAttribute("href", "javascript:alert(1)");
	link.textContent = "x";
	const tokens: InlineTokenMap = new Map([
		["[[PT0]]", code],
		["[[PT1]]", link],
	]);

	dispose = render(() => <Md text="[[PT0]] [[PT1]]" tokens={tokens} />, host);

	const renderedCode = host.querySelector("code");
	expect(renderedCode?.id).toBe("");
	expect(renderedCode?.getAttribute("onclick")).toBeNull();
	expect(renderedCode?.hasAttribute("data-pt-translated")).toBe(false);
	expect(host.querySelector("a")?.hasAttribute("href")).toBe(false);
});

test("leaves unknown placeholders visible instead of guessing", () => {
	const code = document.createElement("code");
	code.textContent = "Ride";
	const tokens: InlineTokenMap = new Map([["[[PT0]]", code]]);

	dispose = render(() => <Md text="a [[PT9]] b" tokens={tokens} />, host);

	expect(host.textContent).toBe("a [[PT9]] b");
});
