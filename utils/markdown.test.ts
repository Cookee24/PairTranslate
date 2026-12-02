import { describe, expect, test } from "bun:test";
import "./test/dom-setup";
import {
	getMarkdownFromNode,
	getMarkdownFromSection,
	getTokenizedMarkdownFromSection,
	restoreInlineMarkdown,
	restoreInlineTokens,
	validateInlineTokens,
} from "./markdown";

const build = (html: string): HTMLElement => {
	const container = document.createElement("div");
	container.innerHTML = html;
	return container;
};

describe("markdown conversion of links", () => {
	test("external links keep markdown link syntax", () => {
		const el = build(
			'<p>see <a href="https://example.com/docs">the docs</a> now</p>',
		);
		expect(getMarkdownFromNode(el)).toContain(
			"[the docs](https://example.com/docs)",
		);
	});

	test("footnote reference links emit only their text", () => {
		// zachkehs.com style: the visible [n] marker is CSS-generated, the
		// link text is sentence content.
		const el = build(
			'<p>owned code related to <a role="doc-noteref" href="#1-note" id="1-ref">processing orders</a>. On the surface</p>',
		);
		const md = getMarkdownFromNode(el);
		expect(md).toContain("related to processing orders. On the surface");
		expect(md).not.toContain("#1-note");
	});

	test("sup-wrapped numeric footnote refs keep the marker text only", () => {
		// Wikipedia / markdown-it style: the marker itself is the link text.
		const el = build(
			'<p>a claim<sup class="reference"><a href="#cite_note-1">[1]</a></sup> followed</p>',
		);
		const md = getMarkdownFromNode(el);
		expect(md).toContain("a claim[1] followed");
		expect(md).not.toContain("cite_note");
	});

	test("footnote backlinks emit only their symbol", () => {
		const el = build(
			'<li>note text <a role="doc-backlink" href="#1-ref">↩</a></li>',
		);
		const md = getMarkdownFromNode(el);
		expect(md).toContain("note text ↩");
		expect(md).not.toContain("#1-ref");
	});

	test("links without href emit only their text", () => {
		const el = build("<p>an <a>anchor point</a> here</p>");
		const md = getMarkdownFromNode(el);
		expect(md).toContain("an anchor point here");
		expect(md).not.toContain("](");
	});
});

describe("inline token extraction", () => {
	const sectionOf = (element: Element): [Node, Node] => [element, element];

	test("replaces atomic inline elements with placeholders", () => {
		const el = build(
			'<p>A <code>Ride</code> and a note<sup><a href="#fn">1</a></sup>.</p>',
		);
		const p = el.firstElementChild as HTMLElement;
		const { text, tokens } = getTokenizedMarkdownFromSection(sectionOf(p));

		expect(text).toContain("[[PT0]]");
		expect(text).toContain("[[PT1]]");
		expect(text).not.toContain("`Ride`");
		expect(tokens.get("[[PT0]]")?.textContent).toBe("Ride");
		expect(tokens.get("[[PT1]]")?.textContent).toBe("1");
		expect(restoreInlineTokens(text, tokens)).toContain("A Ride and a note1.");
		expect(restoreInlineMarkdown(text, tokens)).toContain(
			"A `Ride` and a note1.",
		);
		expect(validateInlineTokens(text, tokens)).toBeUndefined();
	});

	test("plain extraction keeps the existing Markdown behavior", () => {
		const el = build("<p>A <code>Ride</code>.</p>");
		const p = el.firstElementChild as HTMLElement;

		expect(getMarkdownFromSection(sectionOf(p))).toContain("`Ride`");
	});

	test("does not tokenize code fences", () => {
		const el = build(
			'<div><p>before</p><pre><code class="language-js">const x = 1;</code></pre></div>',
		);
		const div = el.firstElementChild as HTMLElement;
		const { text, tokens } = getTokenizedMarkdownFromSection(sectionOf(div));

		expect(tokens.size).toBe(0);
		expect(text).toContain("```js");
		expect(text).toContain("const x = 1;");
	});

	test("tokenizes atomic elements nested in links and emphasis", () => {
		const el = build(
			'<p><em>use <code>x</code></em> and <a href="https://example.com">read <kbd>K</kbd></a></p>',
		);
		const p = el.firstElementChild as HTMLElement;
		const { text, tokens } = getTokenizedMarkdownFromSection(sectionOf(p));

		expect(text).toContain("*use [[PT0]]*");
		expect(text).toContain("[read [[PT1]]](https://example.com)");
		expect(tokens.get("[[PT0]]")?.textContent).toBe("x");
		expect(tokens.get("[[PT1]]")?.textContent).toBe("K");
	});

	test("tokenizes anchor-wrapped footnote references", () => {
		const el = build(
			'<p>text<a class="footnote-ref" href="#fn1" role="doc-noteref"><sup>1</sup></a>.</p>',
		);
		const p = el.firstElementChild as HTMLElement;
		const { text, tokens } = getTokenizedMarkdownFromSection(sectionOf(p));

		expect(text).toContain("[[PT0]]");
		expect(tokens.get("[[PT0]]")?.tagName).toBe("A");
	});

	test("rejects a translation that loses or duplicates placeholders", () => {
		const el = build("<p><code>x</code></p>");
		const p = el.firstElementChild as HTMLElement;
		const { tokens } = getTokenizedMarkdownFromSection(sectionOf(p));

		expect(validateInlineTokens("[[PT0]]", tokens)).toBeUndefined();
		expect(validateInlineTokens("x", tokens)).toContain("dropped");
		expect(validateInlineTokens("[[PT0]] [[PT0]]", tokens)).toContain(
			"duplicated",
		);
		expect(validateInlineTokens("[[PT9]]", tokens)).toContain("unknown");
	});
});
