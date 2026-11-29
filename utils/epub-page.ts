import { browser } from "#imports";

export const openEpubTranslator = async (): Promise<void> => {
	await browser.tabs.create({ url: browser.runtime.getURL("/epub.html") });
};
