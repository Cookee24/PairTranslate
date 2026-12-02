import { MathMLToLaTeX } from "mathml-to-latex";
import { iterateNodes } from "./iter-nodes";
import { isVisiblePageContent } from "./page-content";
import type { DOMSection } from "./parser/types";
/**
 * Replace full-width characters with half-width characters in markdown syntax.
 */
export const fixMarkdown = (text: string): string => {
	if (!text) return text;
	/**
	 * Helper function to convert a string containing specific full-width
	 * characters to their half-width counterparts.
	 * @param str The string to convert.
	 * @returns The converted string.
	 */
	const toHalfWidth = (str: string): string => {
		let result = "";
		for (const char of str) {
			const code = char.charCodeAt(0);
			if (code === 0x3000) {
				// Ideographic space
				result += " ";
			} else if (code >= 0xff01 && code <= 0xff5e) {
				// Full-width ASCII
				result += String.fromCharCode(code - 0xfee0);
			} else if (char === "【") {
				result += "[";
			} else if (char === "】") {
				result += "]";
			} else {
				result += char; // Keep original character
			}
		}
		return result;
	};

	let fixedText = text;

	// 1. Contextually fix links and images: `[text](url)` and `![alt](url)`
	// This updated regex targets markdown link/image syntax with any combination
	// of full-width or half-width brackets and parentheses.
	// It finds any structure like `[text](url)`, `【text】(url)`, `[text]（url）`, etc.
	// The entire matched syntax is then passed to `toHalfWidth` for normalization.
	const linkRegex = /(!?[[【][^\]］]*[\]】])([（(][^）)]*[）)])/g;
	fixedText = fixedText.replace(linkRegex, (match) => toHalfWidth(match));

	// 2. Fix syntax at the beginning of lines (headings, blockquotes, lists)
	// This regex looks for syntax that must appear at the start of a line,
	// such as '＃' for headings, '＞' for blockquotes, or '＊' for lists.
	// The `m` flag enables multiline matching.
	const lineStartRegex = /^(＃+|＞+|[＊＋－]|\d+．)\s/gm;
	fixedText = fixedText.replace(lineStartRegex, (match) => toHalfWidth(match));

	// 3. Fix code fences and strikethroughs
	// These replacements are less contextual but target multi-character syntax
	// first (`｀｀｀`, `～～`) before single characters (`｀`) to ensure
	// correctness.
	fixedText = fixedText.replace(/｀｀｀/g, "```");
	fixedText = fixedText.replace(/～～/g, "~~");
	fixedText = fixedText.replace(/｀/g, "`");

	return fixedText;
};

export type InlineTokenMap = ReadonlyMap<string, Element>;

type MarkdownContext = {
	tokenFor(element: Element): string;
};

/**
 * Inline elements whose content is not natural-language text. During
 * translation they become opaque placeholders, and the renderer clones the
 * original element back so its markup, classes, and links survive.
 */
const INLINE_TOKEN_TAGS: Record<string, true> = {
	code: true,
	kbd: true,
	samp: true,
	sub: true,
	sup: true,
	var: true,
};

/**
 * Pandoc, GitHub, and markdown-it variants wrap the footnote marker in an
 * anchor instead of putting the anchor inside a `sup`. Keep that whole link
 * atomic so its hash target survives.
 */
function isFootnoteLink(element: Element): boolean {
	if (element.tagName.toLowerCase() !== "a") return false;
	const href = element.getAttribute("href");
	if (!href?.startsWith("#")) return false;
	return (
		element.hasAttribute("data-footnote-ref") ||
		element.getAttribute("role") === "doc-noteref" ||
		element.classList.contains("footnote-ref")
	);
}

type ElementHandler = (
	element: HTMLElement,
	context?: MarkdownContext,
) => Generator<string, void, unknown>;

/**
 * Main generator function to traverse the DOM node.
 */
function* iterateMarkdown(
	node: Node,
	context?: MarkdownContext,
): Generator<string, void, unknown> {
	// 1. Handle Text Nodes
	if (node.nodeType === Node.TEXT_NODE) {
		if (node.parentElement && !isVisiblePageContent(node.parentElement)) return;
		const text = node.nodeValue || "";

		// Preserve separators between adjacent inline nodes, such as the
		// whitespace between word-highlighting spans.
		yield text.replace(/\s+/g, " ");
	}
	// 2. Handle Element Nodes
	else if (node.nodeType === Node.ELEMENT_NODE) {
		const element = node as HTMLElement;
		if (!isVisiblePageContent(element)) {
			// CSS visibility may be restored by descendants, unlike display:none.
			yield* iterateChildren(element, context);
			return;
		}
		const tagName = element.tagName.toLowerCase();

		if (context && (INLINE_TOKEN_TAGS[tagName] || isFootnoteLink(element))) {
			yield context.tokenFor(element);
			return;
		}

		const handler = tagHandlers[tagName];

		if (handler) {
			yield* handler(element, context);
		} else {
			yield* iterateChildren(element, context);
		}
	}
}

/**
 * Helper to iterate over child nodes.
 */
function* iterateChildren(
	element: HTMLElement,
	context?: MarkdownContext,
): Generator<string, void, unknown> {
	for (const child of element.childNodes) {
		yield* iterateMarkdown(child, context);
	}
}

/**
 * Consumes the generator output for an element and returns a trimmed string.
 * Used for inline elements where the result must be captured immediately (e.g., inside **bold**).
 */
const consumeAndTrim = (
	element: HTMLElement,
	context?: MarkdownContext,
): string => {
	return Array.from(iterateChildren(element, context)).join("").trim();
};

/**
 * Helper to handle generic block elements (div, section, etc.)
 * Checks for math content first, then falls back to children iteration.
 */
function* handleGenericBlock(
	el: HTMLElement,
	tagName: string,
	context?: MarkdownContext,
): Generator<string> {
	// Check if this block is actually a wrapper for Math (Katex/MathJax)
	const mathContent = tryExtractMath(el, tagName);
	if (mathContent) {
		yield mathContent;
		return;
	}

	// Standard block handling
	const content = consumeAndTrim(el, context);
	if (content) {
		yield `${content}\n\n`;
	}
}

/**
 * Helper to handle generic inline elements (span).
 */
function* handleGenericInline(
	el: HTMLElement,
	tagName: string,
	context?: MarkdownContext,
): Generator<string> {
	const mathContent = tryExtractMath(el, tagName);
	if (mathContent) {
		yield mathContent;
		return;
	}
	yield* iterateChildren(el, context);
}

const tagHandlers: Record<string, ElementHandler> = {
	// --- Inline Styles ---
	strong: function* (el, context) {
		yield `**${consumeAndTrim(el, context)}**`;
	},
	b: function* (el, context) {
		yield `**${consumeAndTrim(el, context)}**`;
	},
	em: function* (el, context) {
		yield `*${consumeAndTrim(el, context)}*`;
	},
	i: function* (el, context) {
		yield `*${consumeAndTrim(el, context)}*`;
	},
	del: function* (el, context) {
		yield `~~${consumeAndTrim(el, context)}~~`;
	},
	s: function* (el, context) {
		yield `~~${consumeAndTrim(el, context)}~~`;
	},
	strike: function* (el, context) {
		yield `~~${consumeAndTrim(el, context)}~~`;
	},
	code: function* (el, context) {
		yield `\`${consumeAndTrim(el, context)}\``;
	},

	// --- Media & Links ---
	a: function* (el, context) {
		const text = consumeAndTrim(el, context);
		const href = el.getAttribute("href");
		// Same-page fragment links (footnote refs, heading anchors, TOC entries,
		// backlinks) are navigation chrome: the fragment is not translatable
		// content, and a hash link rendered into the translation would navigate
		// the reader's page. Emit only the text.
		if (!href || href.startsWith("#")) {
			yield text;
			return;
		}
		yield `[${text}](${href})`;
	},
	img: function* () {
		// Explicitly ignore images based on requirement,
	},
	br: function* () {
		yield "  \n";
	},

	// --- Block Elements ---
	p: function* (el, context) {
		// Paragraphs can also contain display math in some editors
		yield* handleGenericBlock(el, "p", context);
	},
	span: function* (el, context) {
		yield* handleGenericInline(el, "span", context);
	},
	div: function* (el, context) {
		yield* handleGenericBlock(el, "div", context);
	},
	section: function* (el, context) {
		yield* handleGenericBlock(el, "section", context);
	},

	// --- Specific Math Tags ---
	math: function* (el) {
		const latex = tryExtractMath(el, "math");
		if (latex) yield latex;
	},
	"mjx-container": function* (el) {
		const latex = tryExtractMath(el, "mjx-container");
		if (latex) yield latex;
	},
	"math-field": function* (el) {
		const latex = tryExtractMath(el, "math-field");
		if (latex) yield latex;
	},

	// --- Headings ---
	h1: function* (el, context) {
		yield* handleHeading(el, 1, context);
	},
	h2: function* (el, context) {
		yield* handleHeading(el, 2, context);
	},
	h3: function* (el, context) {
		yield* handleHeading(el, 3, context);
	},
	h4: function* (el, context) {
		yield* handleHeading(el, 4, context);
	},
	h5: function* (el, context) {
		yield* handleHeading(el, 5, context);
	},
	h6: function* (el, context) {
		yield* handleHeading(el, 6, context);
	},

	// --- Complex Blocks ---
	blockquote: function* (el, context) {
		const quote = consumeAndTrim(el, context);
		if (quote) {
			// Prepends '> ' to every new line
			yield `> ${quote.replace(/\n/g, "\n> ")}\n\n`;
		}
	},
	hr: function* () {
		yield "\n---\n\n";
	},

	// --- Lists ---
	ul: function* (el, context) {
		yield* handleList(el, false, context);
	},
	ol: function* (el, context) {
		yield* handleList(el, true, context);
	},
	li: function* (el, context) {
		// Fallback for standalone LI, though usually handled by UL/OL
		yield `- ${consumeAndTrim(el, context)}\n`;
	},

	pre: function* (el) {
		const codeEl = el.querySelector("code");
		let lang = "";
		let codeText = el.textContent || "";

		if (codeEl) {
			codeText = codeEl.textContent || "";
			codeEl.classList.forEach((cls) => {
				if (cls.startsWith("language-")) {
					lang = cls.replace("language-", "");
				}
			});
		}
		yield `\n\`\`\`${lang}\n${codeText}\n\`\`\`\n\n`;
	},

	// --- Tables  ---
	table: function* (el, context) {
		const table = el as HTMLTableElement;

		const rows = table.rows;
		if (rows.length === 0) return;

		const headerCells = rows[0].cells;

		const safeCell = (cell: Element) =>
			consumeAndTrim(cell as HTMLElement, context).replace(/\|/g, "\\|");

		let headerRow = "| ";
		let dividerRow = "| ";
		for (let i = 0; i < headerCells.length; i++) {
			headerRow += safeCell(headerCells[i]);
			dividerRow += "---";

			if (i < headerCells.length - 1) {
				headerRow += " | ";
				dividerRow += " | ";
			}
		}

		yield `${headerRow}\n${dividerRow}\n`;

		for (let i = 1; i < rows.length; i++) {
			const cells = rows[i].cells;
			let rowText = "| ";
			for (let j = 0; j < cells.length; j++) {
				rowText += safeCell(cells[j]);
				if (j < cells.length - 1) {
					rowText += " | ";
				}
			}
			yield `${rowText}\n`;
		}
		yield "\n";
	},

	script: function* () {},
	style: function* () {},
	noscript: function* () {},
};

function* handleHeading(
	el: HTMLElement,
	level: number,
	context?: MarkdownContext,
): Generator<string> {
	yield `${"#".repeat(level)} ${consumeAndTrim(el, context)}\n\n`;
}

function* handleList(
	el: HTMLElement,
	isOrdered: boolean,
	context?: MarkdownContext,
): Generator<string> {
	let index = 1;
	for (const child of el.children) {
		// Only process actual LI elements
		if (child.tagName.toLowerCase() !== "li") continue;

		const liContent = consumeAndTrim(child as HTMLElement, context);
		const indentedContent = liContent.replace(/\n/g, "\n    ");
		const prefix = isOrdered ? `${index}. ` : "- ";

		yield `${prefix}${indentedContent}\n`;
		index++;
	}
	yield "\n";
}

/**
 * Helper to wrap content safely in LaTeX delimiters.
 * Normalizes \(...\) / \[...\] to remark-math $...$ / $$...$$ syntax.
 */
const wrapLatex = (content: string, isDisplay: boolean): string => {
	let trimmed = content.trim();

	// Normalize MathJax/LaTeX source delimiters to remark-math syntax
	if (trimmed.startsWith("\\(") && trimmed.endsWith("\\)")) {
		trimmed = trimmed.slice(2, -2).trim();
		isDisplay = false;
	} else if (trimmed.startsWith("\\[") && trimmed.endsWith("\\]")) {
		trimmed = trimmed.slice(2, -2).trim();
		isDisplay = true;
	}

	// Prevent double wrapping
	if (
		(trimmed.startsWith("$") && trimmed.endsWith("$")) ||
		(trimmed.startsWith("$$") && trimmed.endsWith("$$"))
	) {
		return trimmed;
	}

	// Add zero-width space to prevent trimming issues in parent consumers
	return isDisplay ? `\u200B\n$$\n${trimmed}\n$$\n\u200B` : `$${trimmed}$`;
};

/**
 * Main entry to attempt extracting math.
 * Returns the final LaTeX string (wrapped) if recognized, or null.
 */
const tryExtractMath = (
	element: HTMLElement,
	tagName: string,
): string | null => {
	const classList = element.classList;

	let latex = "";
	let isDisplay = false;

	if (tagName === "script") {
		const type = element.getAttribute("type");
		if (type === "math/tex; mode=display") {
			return wrapLatex(element.textContent || "", true);
		}
		if (type === "math/tex") {
			return wrapLatex(element.textContent || "", false);
		}
		if (type === "math/mml") {
			const id = element.id;
			if (id && document.getElementById(`${id}-Frame`)) {
				return null;
			}
			try {
				return wrapLatex(MathMLToLaTeX.convert(element.innerHTML), false);
			} catch (_e) {
				return null;
			}
		}
		return null;
	}

	if (tagName === "mjx-container") {
		const math = element.querySelector("mjx-assistive-mml math");
		if (math) {
			try {
				latex = MathMLToLaTeX.convert((math as HTMLElement).outerHTML);
				isDisplay =
					element.getAttribute("display") === "true" ||
					(math as HTMLElement).getAttribute("display") === "block";
				return wrapLatex(latex, isDisplay);
			} catch (_e) {
				// fall through
			}
		}
		return null;
	}

	if (
		classList.contains("math") &&
		(classList.contains("inline") || classList.contains("display"))
	) {
		const rendered = element.querySelector("mjx-container, math, .katex");
		if (rendered) {
			return tryExtractMath(
				rendered as HTMLElement,
				rendered.tagName.toLowerCase(),
			);
		}
		const text = element.textContent || "";
		if (text.trim()) {
			isDisplay = classList.contains("display");
			return wrapLatex(text, isDisplay);
		}
	}

	if (tagName === "math") {
		// Check 'alttext' attribute (common in LaTeXML)
		const alttext = element.getAttribute("alttext");
		if (alttext) {
			isDisplay = element.getAttribute("display") === "block";
			return wrapLatex(alttext, isDisplay);
		}

		// Final fallback: Convert the MathML element itself
		try {
			latex = MathMLToLaTeX.convert(element.outerHTML);
			isDisplay = element.getAttribute("display") === "block";
			return wrapLatex(latex, isDisplay);
		} catch (_e) {
			// Sometime MathMLToLaTeX fails on complex namespaces, return generic fallback if needed
		}
	}

	if (classList.contains("mwe-math-element")) {
		// Wikimedia usually provides an IMG with the tex in the 'alt' attribute.
		// This is much faster than parsing the hidden MathML.
		const img = element.querySelector(
			"img.mwe-math-fallback-image-inline, img.mwe-math-fallback-image-display",
		);
		if (img) {
			const alt = img.getAttribute("alt");
			if (alt) {
				isDisplay =
					classList.contains("mwe-math-element-display") ||
					img.classList.contains("mwe-math-fallback-image-display");
				return wrapLatex(alt, isDisplay);
			}
		}
		// Fallback: Check hidden MathML inside
		const hiddenMath = element.querySelector("math");
		if (hiddenMath) {
			return tryExtractMath(hiddenMath as HTMLElement, "math");
		}
	}

	if (classList.contains("katex")) {
		const annotation = element.querySelector(
			'annotation[encoding="application/x-tex"], annotation[encoding="application/x-latex"]',
		);
		if (annotation?.textContent) {
			isDisplay =
				classList.contains("katex-display") ||
				element.closest(".katex-display") !== null;
			return wrapLatex(annotation.textContent, isDisplay);
		}
	}

	const texAnnotation = element.querySelector(
		'annotation[encoding="application/x-tex"], annotation[encoding="application/x-latex"]',
	);
	if (texAnnotation?.textContent) {
		// Determine display mode based on parent context or attributes
		isDisplay =
			element.getAttribute("display") === "block" ||
			element.getAttribute("mode") === "display" ||
			classList.contains("display") ||
			classList.contains("block");

		return wrapLatex(texAnnotation.textContent, isDisplay);
	}

	const dataMathml = element.getAttribute("data-mathml");
	if (dataMathml) {
		try {
			// Convert the stored MathML string to LaTeX
			latex = MathMLToLaTeX.convert(dataMathml);

			// Detect display mode: MathJax usually puts display="block" in the root math tag
			// or the container has class "MathJax_Display"
			isDisplay =
				classList.contains("MathJax_Display") ||
				dataMathml.includes('display="block"');

			return wrapLatex(latex, isDisplay);
		} catch (e) {
			console.warn("Failed to convert data-mathml", e);
		}
	}

	if (classList.contains("MathJax_Preview")) {
		// Ignore previews, return empty string so it doesn't get processed as text
		return "";
	}

	return null;
};

export type TokenizedMarkdown = {
	text: string;
	tokens: InlineTokenMap;
};

function renderSection(section: DOMSection, context?: MarkdownContext): string {
	const iter = iterateNodes(section[0], section[1]);
	const parts: string[] = [];
	for (const node of iter) {
		const gen = iterateMarkdown(node, context);
		for (const part of gen) {
			parts.push(part);
		}
	}

	return parts.join("");
}

/**
 * Public Entry Point
 */
export const getMarkdownFromSection = (section: DOMSection): string =>
	renderSection(section);

/**
 * Extract a section for translation, replacing non-translatable inline
 * elements with placeholders. The returned token map is carried with the
 * translation so the renderer can clone the original nodes back.
 */
export const getTokenizedMarkdownFromSection = (
	section: DOMSection,
): TokenizedMarkdown => {
	const tokens = new Map<string, Element>();
	let index = 0;
	const context: MarkdownContext = {
		tokenFor(element) {
			const token = `[[PT${index++}]]`;
			tokens.set(token, element);
			return token;
		},
	};
	return { text: renderSection(section, context), tokens };
};

export const getMarkdownFromNode = (node: Node): string => {
	return Array.from(iterateMarkdown(node)).join("");
};

/**
 * Turn a tokenized source or translation back into readable text for
 * observations and the clipboard.
 */
export const restoreInlineTokens = (
	text: string,
	tokens?: InlineTokenMap,
): string => {
	if (!tokens?.size) return text;
	return text.replace(
		/\[\[PT\d+\]\]/g,
		(token) => tokens.get(token)?.textContent ?? token,
	);
};

/**
 * Restore tokens for Markdown output such as the clipboard. Code stays
 * delimited by backticks; other inline atoms use their text content.
 */
export const restoreInlineMarkdown = (
	text: string,
	tokens?: InlineTokenMap,
): string => {
	if (!tokens?.size) return text;
	return text.replace(/\[\[PT\d+\]\]/g, (token) => {
		const element = tokens.get(token);
		if (!element) return token;
		const value = element.textContent ?? "";
		return element.tagName.toLowerCase() === "code" ? `\`${value}\`` : value;
	});
};

/**
 * A translation is usable only if every placeholder survived exactly once.
 * Models occasionally translate, drop, or duplicate the opaque tokens.
 */
export const validateInlineTokens = (
	output: string,
	tokens?: InlineTokenMap,
): string | undefined => {
	if (!tokens?.size) return undefined;
	const seen = new Set<string>();
	for (const match of output.matchAll(/\[\[PT\d+\]\]/g)) {
		const token = match[0];
		if (!tokens.has(token)) {
			return "Translation introduced an unknown inline placeholder.";
		}
		if (seen.has(token)) {
			return "Translation duplicated an inline placeholder.";
		}
		seen.add(token);
	}
	for (const token of tokens.keys()) {
		if (!seen.has(token)) {
			return "Translation dropped an inline placeholder.";
		}
	}
	return undefined;
};
