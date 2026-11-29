import { describe, expect, test } from "bun:test";
import { Epub } from "@smoores/epub";
import { DOMParser as LinkedomParser, parseHTML } from "linkedom";
import { DATA_CONTAINER, DATA_HIDE, DATA_TRANSLATION_TEXT } from "../constants";
import { openBook, resolveHref } from "./book";
import { cleanTranslatedBody, toChapterXhtml } from "./export";
import { epubOutputName, getIso639_3 } from "./filename";

// `Epub.create` (used for the fixture only) reads `Intl.Locale#textInfo`,
// which Bun lacks.
if (!("textInfo" in Intl.Locale.prototype)) {
	Object.defineProperty(Intl.Locale.prototype, "textInfo", {
		get: () => ({ direction: "ltr" }),
	});
}

Object.assign(globalThis, {
	DOMParser: LinkedomParser,
	XMLSerializer: class {
		serializeToString(node: Node) {
			return String(node);
		}
	},
});

const chapter = (
	title: string,
	body: string,
) => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en">
<head><title>${title}</title><link rel="stylesheet" href="../css/style.css"/></head>
<body>${body}</body>
</html>`;

/** A small EPUB 3 built with the library itself. */
const makeBook = async () => {
	const epub = await Epub.create({
		title: "Test Book",
		language: new Intl.Locale("en"),
		identifier: "test-book",
	});
	for (const n of [1, 2]) {
		await epub.addManifestItem(
			{
				id: `ch${n}`,
				href: `text/ch${n}.xhtml`,
				mediaType: "application/xhtml+xml",
			},
			chapter(`Chapter ${n}`, `<h1>Chapter ${n}</h1><p>Text ${n}.</p>`),
			"utf-8",
		);
		await epub.addSpineItem(`ch${n}`);
	}
	await epub.addManifestItem(
		{
			id: "nav",
			href: "nav.xhtml",
			mediaType: "application/xhtml+xml",
			properties: ["nav"],
		},
		chapter(
			"Contents",
			`<nav epub:type="toc"><ol><li><a href="text/ch1.xhtml">Chapter 1</a></li></ol></nav>`,
		),
		"utf-8",
	);
	await epub.addManifestItem(
		{ id: "css", href: "css/style.css", mediaType: "text/css" },
		"p { margin: 0 }",
		"utf-8",
	);
	return epub.writeToArray();
};

describe("epubOutputName", () => {
	test("appends the ISO 639-3 code before the extension", () => {
		expect(epubOutputName("My Book.epub", "he")).toBe("My Book-heb.epub");
		expect(epubOutputName("a.b.EPUB", "de")).toBe("a.b-deu.epub");
		expect(epubOutputName("noext", "zh-TW")).toBe("noext-zho.epub");
		expect(getIso639_3("pt-BR")).toBe("por");
	});
});

describe("openBook", () => {
	test("lists spine chapters, then the nav document", async () => {
		const book = await openBook(await makeBook(), "Test Book.epub");
		expect(book.title).toBe("Test Book");
		expect(book.chapters.map((c) => [c.id, c.isNav])).toEqual([
			["ch1", false],
			["ch2", false],
			["nav", true],
		]);
		expect(book.chapterCount).toBe(2);
		expect(await book.readChapter(book.chapters[0])).toContain("Text 1.");
	});

	test("writes chapters and language back through the library", async () => {
		const book = await openBook(await makeBook(), "Test Book.epub");
		await book.writeChapter(
			book.chapters[1],
			chapter("Kapitel", "<p>Text 2 übersetzt.</p>"),
		);
		await book.setLanguage("de");
		const bytes = await book.toBytes();
		expect(new TextDecoder().decode(bytes.slice(30, 38))).toBe("mimetype");

		const reopened = await Epub.from(bytes);
		expect(await reopened.readItemContents("ch2", "utf-8")).toContain(
			"übersetzt",
		);
		expect((await reopened.getLanguage())?.toString()).toBe("de");
	});

	test("resolves chapter links to manifest hrefs", () => {
		expect(resolveHref("text/ch%201.xhtml", "../css/style.css#x")).toBe(
			"css/style.css",
		);
		expect(resolveHref("ch1.xhtml", "img/a%20b.png")).toBe("img/a b.png");
	});
});

/**
 * A chapter body as the extension renders it: a `TranslateNodePortal`
 * container after each translated text run. Containers are inserted with
 * DOM calls, as the portal does; the HTML parser would close the `<p>`.
 */
const rendered = (mode: "parallel" | "replace") => {
	const hide = mode === "replace" ? ` ${DATA_HIDE}=""` : "";
	const { document } = parseHTML(`<!doctype html><html><body>
<h1 data-pt-translated="">Chapter <b${hide}>One</b><i class="slot"></i></h1>
<p id="p1" data-pt-translated="">It was dark.<a id="r1" href="notes.xhtml#n1" epub:type="noteref"${hide}>1</a><i class="slot"></i></p>
<p>Failed paragraph<i class="slot"></i></p>
<p>It costs $5 or $10.<i class="slot"></i></p>
<div data-pt-epub-root=""></div>
</body></html>`);
	// What `Md` renders when remark-math mistakes prices for inline math.
	const katex = (tex: string) =>
		`<span style="display: inline;"><span class="katex"><span class="katex-mathml"><math><semantics><mrow><mi>x</mi></mrow><annotation encoding="application/x-tex">${tex}</annotation></semantics></math></span><span class="katex-html" aria-hidden="true">x</span></span></span>`;
	const containers = [
		{ translation: "פרק <strong>אחד</strong>" },
		{ translation: 'היה חשוך.<a href="notes.xhtml#n1">1</a>', block: true },
		{},
		{ translation: `זה עולה ${katex("5 או ")}10.` },
	];
	Array.from(document.querySelectorAll(".slot")).forEach((slot, i) => {
		const spec: { translation?: string; block?: boolean } = containers[i];
		const div = document.createElement("div");
		div.setAttribute(DATA_CONTAINER, "");
		div.setAttribute("dir", "rtl");
		if (spec.block) div.setAttribute("style", "display: block;");
		div.innerHTML = `<span style="display:inline-block">&nbsp;</span>${
			spec.translation
				? `<span ${DATA_TRANSLATION_TEXT}=""><p style="display: contents;">${spec.translation}</p></span>`
				: ""
		}`;
		slot.replaceWith(div);
	});
	return document.body;
};

/** `<span lang="he" dir="rtl"…>` in any attribute order. */
const translatedSpan = (extra = "") =>
	new RegExp(`<span (?=[^>]*lang="he")(?=[^>]*dir="rtl")${extra}[^>]*>`);

describe("cleanTranslatedBody", () => {
	const options = { lang: "he", dir: "rtl" } as const;

	test("parallel: translation as a span inside the paragraph", () => {
		const html = cleanTranslatedBody(rendered("parallel"), {
			...options,
			mode: "parallel",
		}).innerHTML;
		expect(html).not.toContain("data-pt-");
		expect(html).not.toContain("<math");
		expect(html).toContain("זה עולה $5 או $10.");
		expect(html).not.toContain("<div");
		expect(html).toMatch(
			new RegExp(
				`Chapter <b>One</b>${translatedSpan().source}פרק <strong>אחד</strong></span></h1>`,
			),
		);
		expect(html).toMatch(
			new RegExp(
				`${translatedSpan('(?=[^>]*style="display: block")').source}היה חשוך.<a href="notes.xhtml#n1">1</a></span></p>`,
			),
		);
		expect(html).toContain("<p>Failed paragraph</p>");
		expect(html).toContain(
			'<a id="r1" href="notes.xhtml#n1" epub:type="noteref">1</a>',
		);
	});

	test("replace: originals removed, ids kept as anchors", () => {
		const html = cleanTranslatedBody(rendered("replace"), {
			...options,
			mode: "replace",
		}).innerHTML;
		expect(html).not.toContain("<b>One</b>");
		expect(html).toContain('<span id="r1"></span>');
		expect(html).toContain('<p id="p1">');
		expect(html).not.toContain("data-pt-");
	});
});

describe("toChapterXhtml", () => {
	test("keeps the head and sets the language in replace mode", () => {
		const { document } = parseHTML(
			"<!doctype html><html><body><p>שלום</p></body></html>",
		);
		const xhtml = toChapterXhtml(
			chapter("Chapter 1", "<p>Hello</p>"),
			document.body,
			{
				mode: "replace",
				lang: "he",
				dir: "rtl",
			},
		);
		expect(xhtml.startsWith("<?xml")).toBe(true);
		expect(xhtml).toContain("<title>Chapter 1</title>");
		expect(xhtml).toContain("<p>שלום</p>");
		expect(xhtml).not.toContain("Hello");
		expect(xhtml).toMatch(/<html[^>]*lang="he"/);
	});
});
