import { browser } from "#imports";

export const openOptionsPage = async (): Promise<void> => {
	// Firefox for Android ignores runtime.openOptionsPage() from the popup,
	// and options_ui already uses open_in_tab: true, so manage the tab directly.
	const url = browser.runtime.getURL("/options.html");
	const tabs = await browser.tabs.query({}).catch(() => []);
	const existing = tabs.find((tab) => tab.url?.startsWith(url));
	if (existing?.id !== undefined) {
		await browser.tabs.update(existing.id, { active: true });
		if (existing.windowId !== undefined && browser.windows?.update) {
			await browser.windows
				.update(existing.windowId, { focused: true })
				.catch(() => {});
		}
		return;
	}
	await browser.tabs.create({ url });
};
