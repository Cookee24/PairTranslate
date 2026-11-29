import { describe, expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { getMarkdownFromNode, getMarkdownFromSection } from "./markdown";

const { document, Node } = parseHTML(
	"<!doctype html><html><body></body></html>",
);
Object.assign(globalThis, { document, Node });

const md = (html: string) => {
	const host = document.createElement("div");
	host.innerHTML = html;
	return getMarkdownFromNode(host.firstChild as Node);
};

describe("getMarkdownFromNode spacing", () => {
	test("keeps spaces around bold, italic and links", () => {
		expect(
			md(
				'<p>Hello <b>big</b> world, <i>it</i> is <a href="#n">a note</a>.</p>',
			),
		).toBe("Hello **big** world, *it* is [a note](#n).");
	});

	test("moves whitespace inside a tag outside the markers", () => {
		expect(md("<p>A<b> big </b>dog</p>")).toBe("A **big** dog");
		expect(md("<p><em>lazy </em>dog</p>")).toBe("*lazy* dog");
	});

	test("an empty inline element leaves no markers", () => {
		expect(md("<p>a<b> </b>b<strong></strong>c</p>")).toBe("a bc");
	});

	test("nested inline elements", () => {
		expect(md("<p>x <b>bold <i>both</i></b> y</p>")).toBe(
			"x **bold *both*** y",
		);
	});

	test("keeps the hard break from <br>", () => {
		expect(md("<p>Roses are red,<br>violets are blue.</p>")).toBe(
			"Roses are red,  \nviolets are blue.",
		);
	});

	test("block paragraphs have no stray edge spaces", () => {
		expect(md("<div>\n  <p>  One  </p>\n  <p>Two</p>\n</div>")).toBe(
			"One\n\nTwo",
		);
	});

	test("leaves fenced code untouched", () => {
		expect(md("<div><pre><code>a   =  1</code></pre></div>")).toBe(
			"```\na   =  1\n```",
		);
	});
});

describe("getMarkdownFromSection spacing", () => {
	test("a text run inside a paragraph", () => {
		const p = document.createElement("p");
		p.innerHTML = "It was a <em>dark</em> and stormy night.";
		expect(
			getMarkdownFromSection([p.firstChild as Node, p.lastChild as Node]),
		).toBe("It was a *dark* and stormy night.");
	});
});
