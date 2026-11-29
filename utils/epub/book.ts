import { Epub, type ManifestItem } from "@smoores/epub";
import { dirname, join } from "pathe";

const XHTML = "application/xhtml+xml";

export interface BookChapter {
	index: number;
	/** Manifest id. */
	id: string;
	/** Path relative to the package document. */
	href: string;
	isNav: boolean;
}

const decode = (href: string) => {
	try {
		return decodeURIComponent(href);
	} catch {
		return href;
	}
};

/** Resolve a link inside a chapter to a manifest href (package-relative). */
export const resolveHref = (chapterHref: string, link: string): string =>
	join(dirname(decode(chapterHref)), decode(link.split("#")[0]));

/**
 * An opened EPUB. A thin wrapper over `@smoores/epub`: every read and write
 * of the book goes through the library.
 */
export const openBook = async (data: Uint8Array, fileName: string) => {
	const epub = await Epub.from(data);
	const manifest = await epub.getManifest();
	const spine = await epub.getSpineItems();

	const items: ManifestItem[] = spine.filter(
		(item) => item.mediaType === XHTML,
	);
	// The EPUB 3 navigation document is often outside the spine, but its
	// table of contents still needs translating.
	const nav = Object.values(manifest).find((item) =>
		item.properties?.includes("nav"),
	);
	if (nav && !items.some((item) => item.id === nav.id)) items.push(nav);

	const chapters: BookChapter[] = items.map((item, index) => ({
		index,
		id: item.id,
		href: item.href,
		isNav: item.id === nav?.id,
	}));

	const title =
		(await epub.getTitle()) || fileName.replace(/\.epub$/i, "") || "Book";
	const language = (await epub.getLanguage())?.toString();

	return {
		epub,
		fileName,
		title,
		/** The book's own `dc:language`, if it has one. */
		language,
		chapters,
		/** Chapters in the book's own count; the table of contents is not one. */
		chapterCount: chapters.filter((chapter) => !chapter.isNav).length,

		readChapter: (chapter: BookChapter) =>
			epub.readItemContents(chapter.id, "utf-8"),

		writeChapter: (chapter: BookChapter, xhtml: string) =>
			epub.writeItemContents(chapter.id, xhtml, "utf-8"),

		/** Blob URLs for the images, stylesheets and fonts, keyed by href. */
		async resourceUrls(): Promise<Map<string, string>> {
			const urls = new Map<string, string>();
			for (const item of Object.values(manifest)) {
				if (item.mediaType === XHTML) continue;
				const bytes = await epub.readItemContents(item.id);
				const blob = new Blob([bytes as BlobPart], { type: item.mediaType });
				urls.set(decode(item.href), URL.createObjectURL(blob));
			}
			return urls;
		},

		/**
		 * Set the package language. `replaceMetadata` rather than
		 * `setLanguage`, which also adds an EPUB 3-only `<meta>`.
		 */
		async setLanguage(lang: string) {
			await epub.replaceMetadata((entry) => entry.type === "dc:language", {
				type: "dc:language",
				properties: {},
				value: lang,
			});
		},

		async toBlob(): Promise<Blob> {
			const bytes = await epub.writeToArray();
			return new Blob([bytes as BlobPart], { type: "application/epub+zip" });
		},

		toBytes: () => epub.writeToArray(),
	};
};

export type Book = Awaited<ReturnType<typeof openBook>>;
