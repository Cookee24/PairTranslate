import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
	getMarkdownFromSection,
	getMarkdownWithUrlsFromSection,
	restoreMarkdownUrls,
} from "./markdown";

const NODE_TEXT = 3;
const NODE_ELEMENT = 1;

interface FakeNode {
	nodeType: number;
	nodeValue?: string;
	nextSibling: FakeNode | null;
	tagName?: string;
	childNodes?: FakeNode[];
	attrs?: Record<string, string>;
	classList?: { contains: (cls: string) => boolean };
	querySelector?: (sel: string) => FakeNode | null;
	getAttribute?: (name: string) => string | null;
}

const makeText = (value: string): FakeNode => ({
	nodeType: NODE_TEXT,
	nodeValue: value,
	nextSibling: null,
});

const makeEl = (
	tag: string,
	children: FakeNode[],
	attrs: Record<string, string> = {},
): FakeNode => {
	for (let i = 0; i < children.length - 1; i++) {
		const cur = children[i];
		const next = children[i + 1];
		if (cur && next) cur.nextSibling = next;
	}
	return {
		nodeType: NODE_ELEMENT,
		tagName: tag.toUpperCase(),
		childNodes: children,
		attrs,
		nextSibling: null,
		classList: { contains: () => false },
		querySelector: () => null,
		getAttribute: (name: string) => attrs[name] ?? null,
	};
};

describe("utils/markdown url placeholder & restoration", () => {
	const originalNode = globalThis.Node;

	beforeEach(() => {
		(globalThis as unknown as { Node: unknown }).Node = {
			TEXT_NODE: NODE_TEXT,
			ELEMENT_NODE: NODE_ELEMENT,
		};
	});

	afterEach(() => {
		globalThis.Node = originalNode;
	});

	test("getMarkdownWithUrlsFromSection collects hrefs and emits #pt-N placeholders", () => {
		const p = makeEl("p", [
			makeText("Read "),
			makeEl("a", [makeText("Wiki")], {
				href: "https://en.wikipedia.org/wiki/Foo_(bar)",
			}),
			makeText(" or "),
			makeEl("strong", [
				makeEl("a", [makeText("Docs")], { href: "/docs/guide" }),
			]),
		]);

		const section = [p as unknown as Node, p as unknown as Node] as [
			Node,
			Node,
		];

		const extracted = getMarkdownWithUrlsFromSection(section);
		expect(extracted.text).toBe("Read[Wiki](#pt-0)or**[Docs](#pt-1)**\n\n");
		expect(extracted.urls).toEqual([
			"https://en.wikipedia.org/wiki/Foo_(bar)",
			"/docs/guide",
		]);

		expect(getMarkdownFromSection(section)).toBe(
			"Read[Wiki](https://en.wikipedia.org/wiki/Foo_(bar))or**[Docs](/docs/guide)**\n\n",
		);
	});

	test("restoreMarkdownUrls restores reordered placeholders and encodes parens/spaces", () => {
		const urls = [
			"https://en.wikipedia.org/wiki/Foo_(bar)",
			"https://example.com/a b",
		];
		const translated = "查看 [文档](#pt-1) 与 【百科】（#pt-0）";
		expect(restoreMarkdownUrls(translated, urls)).toBe(
			"查看 [文档](https://example.com/a%20b) 与 [百科](https://en.wikipedia.org/wiki/Foo_%28bar%29)",
		);
	});

	test("restoreMarkdownUrls strips hallucinated or unmapped links to plain text", () => {
		const urls = ["https://example.com/real"];
		const translated =
			"合法 [真实](#pt-0)，篡改 [钓鱼](https://evil.com/path(1))，伪协议 [点我](javascript:alert(1))，越界 [越界](#pt-9)，图片 ![图](https://evil.com/x.png)";
		expect(restoreMarkdownUrls(translated, urls)).toBe(
			"合法 [真实](https://example.com/real)，篡改 钓鱼，伪协议 点我，越界 越界，图片 图",
		);
	});

	test("restoreMarkdownUrls preserves links inside code spans", () => {
		const urls: string[] = [];
		const translated =
			"示例 `[label](https://example.com)` 与 [幻觉](https://bad.test)";
		expect(restoreMarkdownUrls(translated, urls)).toBe(
			"示例 `[label](https://example.com)` 与 幻觉",
		);
	});
});
