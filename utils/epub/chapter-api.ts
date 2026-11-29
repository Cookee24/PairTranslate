import type { UsageReport } from "~/hooks/usage";
import type { ExportOptions } from "./export";

/** Translation progress of the chapter loaded in a chapter frame. */
export interface ChapterProgress {
	total: number;
	done: number;
	failed: number;
	/** Source characters of the paragraphs done or failed. */
	doneChars: number;
}

export interface ChapterLoadOptions {
	xhtml: string;
	/** The chapter's manifest href, to resolve its links. */
	href: string;
	title: string;
	/** Blob URLs of the book's resources, keyed by manifest href. */
	resources: Map<string, string>;
	/**
	 * `show` only displays the chapter, `count` also finds its paragraphs,
	 * `translate` runs the extension's translator on them.
	 */
	purpose: "show" | "count" | "translate";
	onProgress?: (progress: ChapterProgress) => void;
	onUsage?: (report: UsageReport) => void;
}

export interface ChapterInfo {
	/** Paragraphs the extension's parser found. */
	sections: number;
	/** Their source characters. */
	chars: number;
}

/**
 * What `epub-chapter.html` exposes on its window. The EPUB page calls it
 * directly; both are extension pages of the same origin.
 */
export interface ChapterFrameApi {
	load(options: ChapterLoadOptions): Promise<ChapterInfo>;
	/** Hand the next `count` paragraphs to the translator; returns how many are fed. */
	feed(count: number): number;
	exportXhtml(options: ExportOptions): string;
}

declare global {
	interface Window {
		ptEpubChapter?: ChapterFrameApi;
	}
}

/** Wait until a chapter frame has started and exposed its API. */
export const chapterFrameApi = async (
	frame: HTMLIFrameElement,
): Promise<ChapterFrameApi> => {
	for (;;) {
		const api = frame.contentWindow?.ptEpubChapter;
		if (api) return api;
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
};
