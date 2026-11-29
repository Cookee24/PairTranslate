import { BCP_47_TO_ISO_639_3 } from "~/utils/constants";

/** ISO 639-3 code for a supported language code, e.g. "he" → "heb". */
export const getIso639_3 = (code: string): string =>
	BCP_47_TO_ISO_639_3[code]?.[0] ??
	BCP_47_TO_ISO_639_3[code.split("-")[0]]?.[0] ??
	code.split("-")[0].toLowerCase();

/** "My Book.epub" + "he" → "My Book-heb.epub". */
export const epubOutputName = (fileName: string, lang: string): string => {
	const base = fileName.replace(/\.epub$/i, "") || "book";
	return `${base}-${getIso639_3(lang)}.epub`;
};
