import { createSignal, onMount } from "solid-js";
import { render } from "solid-js/web";
import { ContentStyle, KatexStyle, TranslationStyle } from "~/components/Style";
import { SettingsProvider } from "~/hooks/settings";
import { UsageProvider } from "~/hooks/usage";
import { WebsiteRuleProvider } from "~/hooks/website-rule";
import { resolveHref } from "~/utils/epub/book";
import type {
	ChapterFrameApi,
	ChapterLoadOptions,
	ChapterProgress,
} from "~/utils/epub/chapter-api";
import {
	APP_ROOT_ATTR,
	cleanTranslatedBody,
	ORIGINAL_URL_PREFIX,
	toChapterXhtml,
} from "~/utils/epub/export";
import { getMarkdownFromSection } from "~/utils/markdown";
import { DEFAULT_DOM_LISTENER } from "~/utils/parser";
import type { DOMSection } from "~/utils/parser/types";
import {
	BatchInTextTranslation,
	type SectionStatus,
} from "../content/native-components/InTextTranslate";

/** Marks the book's stylesheets in the frame's head. */
const BOOK_STYLE_ATTR = "data-pt-book-style";

/** Attributes that load a resource and must point at the book's blobs. */
const RESOURCE_ATTRS: [selector: string, attrs: string[]][] = [
	["img", ["src"]],
	["source", ["src"]],
	["video", ["poster"]],
	["image", ["href", "xlink:href"]],
	["link", ["href"]],
];

const pointAtResources = (
	root: ParentNode,
	href: string,
	resources: Map<string, string>,
) => {
	for (const [selector, attrs] of RESOURCE_ATTRS) {
		for (const el of Array.from(root.querySelectorAll(selector))) {
			for (const attr of attrs) {
				const value = el.getAttribute(attr);
				if (!value || /^[a-z][a-z0-9+.-]*:/i.test(value)) continue;
				const url = resources.get(resolveHref(href, value));
				if (!url) continue;
				el.setAttribute(`${ORIGINAL_URL_PREFIX}${attr}`, value);
				el.setAttribute(attr, url);
			}
		}
	}
};

/**
 * Parse a chapter as XHTML, which it is: as HTML, self-closed tags such as
 * `<a id="page67"/>` would stay open and swallow the rest of the chapter.
 * Malformed files fall back to the forgiving HTML parser.
 */
const parseChapter = (xhtml: string) => {
	const xml = new DOMParser().parseFromString(xhtml, "application/xhtml+xml");
	if (
		!xml.querySelector("parsererror") &&
		xml.querySelector("head") &&
		xml.querySelector("body")
	) {
		return xml;
	}
	return new DOMParser().parseFromString(xhtml, "text/html");
};

/** Put the chapter's content and stylesheets into this frame's document. */
const showChapter = (options: ChapterLoadOptions) => {
	// Nodes imported from it into this HTML document report upper-case tag
	// names, as the extension's parser expects.
	const parsed = parseChapter(options.xhtml);
	const head = parsed.querySelector("head") as HTMLHeadElement;
	const parsedBody = parsed.querySelector("body") as HTMLBodyElement;
	// Before importing, so the frame never requests the book's relative URLs.
	pointAtResources(parsed, options.href, options.resources);
	document.title = options.title;

	for (const el of Array.from(
		document.head.querySelectorAll(`[${BOOK_STYLE_ATTR}]`),
	)) {
		el.remove();
	}
	for (const el of Array.from(
		head.querySelectorAll('link[rel~="stylesheet"], style'),
	)) {
		const copy = document.importNode(el, true);
		copy.setAttribute(BOOK_STYLE_ATTR, "");
		document.head.appendChild(copy);
	}

	const html = document.documentElement;
	for (const attr of ["lang", "dir"]) {
		const value = parsed.documentElement.getAttribute(attr);
		if (value) html.setAttribute(attr, value);
		else html.removeAttribute(attr);
	}

	const body = document.body;
	for (const attr of Array.from(body.attributes)) {
		body.removeAttribute(attr.name);
	}
	for (const attr of Array.from(parsedBody.attributes)) {
		body.setAttribute(attr.name, attr.value);
	}
	body.replaceChildren(
		...Array.from(parsedBody.childNodes).map((node) =>
			document.importNode(node, true),
		),
	);
};

/** The paragraphs the extension would translate on this page. */
const findSections = async () => {
	const sections: DOMSection[] = [];
	for await (const section of DEFAULT_DOM_LISTENER({
		roots: document.body,
		listenNew: false,
		// EPUB chapters use <nav>, <header> and links for real content.
		filterInteractive: false,
		excludedSelectors: [`[${APP_ROOT_ATTR}]`],
	})) {
		sections.push(section);
	}
	return sections;
};

const OnMount = (props: { run: () => void }) => {
	onMount(() => props.run());
	return null;
};

export const createChapterFrame = (): ChapterFrameApi => {
	let original = "";
	let dispose: (() => void) | undefined;
	let sections: DOMSection[] = [];
	let fed = 0;
	let setFedSections: ((sections: Set<DOMSection>) => void) | undefined;

	return {
		async load(options) {
			dispose?.();
			dispose = undefined;
			setFedSections = undefined;
			sections = [];
			fed = 0;
			original = options.xhtml;
			showChapter(options);

			if (options.purpose === "show") return { sections: 0, chars: 0 };

			sections = await findSections();
			const texts = new Map(
				sections.map((section) => [section, getMarkdownFromSection(section)]),
			);
			const info = {
				sections: sections.length,
				chars: [...texts.values()].reduce((sum, t) => sum + t.length, 0),
			};
			if (options.purpose === "count") return info;
			const statuses = new Map<DOMSection, SectionStatus>();
			const report = () => {
				const progress: ChapterProgress = {
					total: sections.length,
					done: 0,
					failed: 0,
					doneChars: 0,
				};
				for (const [section, status] of statuses) {
					if (status === "loading") continue;
					if (status === "done") progress.done++;
					else progress.failed++;
					progress.doneChars += texts.get(section)?.length ?? 0;
				}
				options.onProgress?.(progress);
			};

			const root = document.createElement("div");
			root.setAttribute(APP_ROOT_ATTR, "");
			root.style.display = "contents";
			document.body.appendChild(root);
			// `BatchInTextTranslation` ignores the sections it mounts with, so
			// nothing may be fed before it is mounted (after settings and
			// website rules have loaded).
			let mounted!: () => void;
			const ready = new Promise<void>((resolve) => {
				mounted = resolve;
			});
			dispose = render(() => {
				const [fedSections, setFed] = createSignal(new Set<DOMSection>(), {
					equals: false,
				});
				setFedSections = setFed;
				return (
					<SettingsProvider>
						<WebsiteRuleProvider>
							<UsageProvider onReport={(r) => options.onUsage?.(r)}>
								<ContentStyle />
								<TranslationStyle />
								<KatexStyle />
								<BatchInTextTranslation
									sections={fedSections()}
									onStatus={(section, status) => {
										if (statuses.get(section) === status) return;
										statuses.set(section, status);
										report();
									}}
								/>
								<OnMount run={mounted} />
							</UsageProvider>
						</WebsiteRuleProvider>
					</SettingsProvider>
				);
			}, root);

			await ready;
			return info;
		},

		feed(count) {
			if (!setFedSections || count <= 0) return fed;
			fed = Math.min(sections.length, fed + count);
			setFedSections(new Set(sections.slice(0, fed)));
			return fed;
		},

		exportXhtml(options) {
			// An inert document: restoring the book's image URLs on a copy
			// owned by this page would make the browser fetch them.
			const inert = document.implementation.createHTMLDocument("");
			const body = inert.importNode(document.body, true);
			cleanTranslatedBody(body, options);
			return toChapterXhtml(original, body, options);
		},
	};
};
