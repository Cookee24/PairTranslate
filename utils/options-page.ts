import { browser } from "#imports";
import type { OptionsRoute } from "~/hooks/hash-route";

export const openOptionsPage = async (route?: OptionsRoute): Promise<void> => {
	// Firefox for Android ignores runtime.openOptionsPage() from the popup,
	// and options_ui already uses open_in_tab: true, so manage the tab directly.
	const baseUrl = browser.runtime.getURL("/options.html");
	const targetUrl = route ? `${baseUrl}#/${route}` : baseUrl;
	const tabs = await browser.tabs.query({}).catch(() => []);
	const existing = tabs.find((tab) => tab.url?.startsWith(baseUrl));
	if (existing?.id !== undefined) {
		await browser.tabs.update(existing.id, {
			active: true,
			...(route ? { url: targetUrl } : {}),
		});
		if (existing.windowId !== undefined && browser.windows?.update) {
			await browser.windows
				.update(existing.windowId, { focused: true })
				.catch(() => {});
		}
		return;
	}
	await browser.tabs.create({ url: targetUrl });
};
