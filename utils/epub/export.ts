import {
	DATA_CONTAINER,
	DATA_HIDE,
	DATA_TRANSLATION_TEXT,
} from "~/utils/constants";

const XHTML_NS = "http://www.w3.org/1999/xhtml";
const XML_NS = "http://www.w3.org/XML/1998/namespace";

/** Marks the element holding the Solid app inside a chapter frame. */
export const APP_ROOT_ATTR = "data-pt-epub-root";

/**
 * The chapter frame points images at blob URLs for display and keeps the
 * book's own URL in `data-pt-orig-<attribute>`; export puts it back.
 */
export const ORIGINAL_URL_PREFIX = "data-pt-orig-";

/** Block wrappers `Md` may render; flattened to inline content. */
const BLOCK_TAGS = new Set([
	"p",
	"div",
	"h1",
	"h2",
	"h3",
	"h4",
	"h5",
	"h6",
	"blockquote",
	"ul",
	"ol",
	"li",
	"pre",
	"table",
	"tr",
	"td",
	"hr",
]);

export interface ExportOptions {
	mode: "parallel" | "replace";
	lang: string;
	dir: "ltr" | "rtl";
}

const name = (el: Element) => el.localName.toLowerCase();

/**
 * Replace block wrappers (paragraphs, headings, lists the model produced)
 * with their content, separated by line breaks, so the translation can sit
 * inside the original paragraph as valid XHTML.
 */
const flatten = (parent: Element) => {
	for (const child of Array.from(parent.children)) {
		flatten(child);
		child.removeAttribute("class");
		child.removeAttribute("style");
		if (!BLOCK_TAGS.has(name(child))) continue;
		const doc = parent.ownerDocument;
		const next = child.nextSibling;
		const hasFollowing =
			next && (next.nodeType === 1 || next.textContent?.trim());
		if (name(child) !== "hr") {
			while (child.firstChild) parent.insertBefore(child.firstChild, child);
		}
		if (hasFollowing) parent.insertBefore(doc.createElement("br"), child);
		child.remove();
	}
};

/**
 * `Md` renders `$…$` as KaTeX, which also catches prices ("$5 or $10").
 * KaTeX's HTML and MathML don't belong in the book, so put back the source
 * text it keeps in its TeX annotation.
 */
const restoreMathSource = (root: Element) => {
	for (const katex of Array.from(root.querySelectorAll(".katex"))) {
		const tex =
			katex.querySelector('annotation[encoding="application/x-tex"]')
				?.textContent ?? "";
		const display = katex.closest(".katex-display");
		const source = display ? `$$${tex}$$` : `$${tex}$`;
		let target: Element = display ?? katex;
		// `Md` wraps the KaTeX output in a span of its own.
		const wrapper = target.parentElement;
		if (
			wrapper &&
			wrapper !== root &&
			name(wrapper) === "span" &&
			wrapper.childNodes.length === 1
		) {
			target = wrapper;
		}
		target.replaceWith(root.ownerDocument.createTextNode(source));
	}
};

/** Every id inside `el`, including its own. */
const idsIn = (el: Element) =>
	[el, ...Array.from(el.querySelectorAll("[id]"))]
		.map((node) => node.getAttribute("id"))
		.filter((id): id is string => Boolean(id));

/**
 * Turn a chapter body rendered by the extension into the chapter's
 * translated body: the extension's runtime markup is removed and each
 * translation becomes a `<span lang dir>` inside its paragraph.
 * Mutates `body`; pass a clone.
 */
export const cleanTranslatedBody = (body: Element, options: ExportOptions) => {
	const doc = body.ownerDocument;
	for (const root of Array.from(body.querySelectorAll(`[${APP_ROOT_ATTR}]`))) {
		root.remove();
	}

	for (const container of Array.from(
		body.querySelectorAll(`[${DATA_CONTAINER}]`),
	)) {
		const text = container.querySelector(`[${DATA_TRANSLATION_TEXT}]`);
		if (!text) {
			// Still loading or failed: the original stays as it is.
			container.remove();
			continue;
		}
		const span = doc.createElement("span");
		span.setAttribute("lang", options.lang);
		span.setAttribute("dir", options.dir);
		restoreMathSource(text);
		flatten(text);
		while (text.firstChild) span.appendChild(text.firstChild);

		const parent = container.parentNode;
		if (!parent) continue;
		if (options.mode === "parallel") {
			// The live view puts the translation on its own line either with
			// a leading <br> or as a block.
			const style = (container as HTMLElement).getAttribute("style") ?? "";
			if (/display:\s*block/.test(style)) {
				span.setAttribute("style", "display: block");
			} else if (name(container.firstElementChild ?? container) === "br") {
				parent.insertBefore(doc.createElement("br"), container);
			}
		}
		parent.insertBefore(span, container);
		container.remove();
	}

	if (options.mode === "replace") {
		for (const hidden of Array.from(body.querySelectorAll(`[${DATA_HIDE}]`))) {
			// Keep link targets (footnotes, page markers) that were inside the
			// replaced original.
			for (const id of idsIn(hidden)) {
				const anchor = doc.createElement("span");
				anchor.setAttribute("id", id);
				hidden.parentNode?.insertBefore(anchor, hidden);
			}
			hidden.remove();
		}
	}

	for (const el of [body, ...Array.from(body.querySelectorAll("*"))]) {
		for (const attr of Array.from(el.attributes)) {
			if (attr.name.startsWith(ORIGINAL_URL_PREFIX)) {
				el.setAttribute(
					attr.name.slice(ORIGINAL_URL_PREFIX.length),
					attr.value,
				);
			}
			if (attr.name.startsWith("data-pt-")) el.removeAttribute(attr.name);
		}
	}
	return body;
};

/**
 * The chapter's XHTML with its body replaced by the translated one. The
 * original head and doctype are kept; parsing and serializing are the
 * browser's `DOMParser` and `XMLSerializer`.
 */
export const toChapterXhtml = (
	originalXhtml: string,
	translatedBody: Element,
	options: ExportOptions,
): string => {
	const doc = new DOMParser().parseFromString(
		originalXhtml,
		"application/xhtml+xml",
	);
	const body = doc.getElementsByTagNameNS(XHTML_NS, "body")[0];
	if (!body) throw new Error("Chapter has no <body>");
	while (body.firstChild) body.removeChild(body.firstChild);
	for (const child of Array.from(translatedBody.childNodes)) {
		body.appendChild(doc.importNode(child, true));
	}
	if (options.mode === "replace") {
		const root = doc.documentElement;
		root.setAttribute("lang", options.lang);
		root.setAttributeNS(XML_NS, "xml:lang", options.lang);
	}
	const xml = new XMLSerializer().serializeToString(doc);
	return xml.startsWith("<?xml")
		? xml
		: `<?xml version="1.0" encoding="utf-8"?>\n${xml}`;
};
