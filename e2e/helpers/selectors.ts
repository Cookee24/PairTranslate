import { expect, type Locator, type Page } from "@playwright/test";
import type { OptionsRoute } from "../../hooks/hash-route";

export const overlayContainer = (page: Page): Locator =>
	page.locator(".pt-overlay-root");

export const floatingBallButton = (page: Page): Locator =>
	overlayContainer(page).locator(".pt-floating-ball__btn");

export const translationTexts = (page: Page): Locator =>
	page.locator("[data-pt-translation-text]");

export const progressIndicator = (page: Page): Locator =>
	overlayContainer(page).locator(".pt-progress-pill");

export const activeDialog = (page: Page): Locator =>
	page.locator("dialog[open]").last();

export const navigateOptionsSection = async (
	page: Page,
	section: OptionsRoute,
): Promise<Locator> => {
	const navLink = page
		.getByRole("navigation")
		.locator(`[data-section="${section}"]`);
	await navLink.click();
	const panel = page.getByRole("main").locator(`[data-section="${section}"]`);
	await panel.waitFor({ state: "visible" });
	return panel;
};

export const waitForContentReady = async (page: Page): Promise<void> => {
	await expect(overlayContainer(page)).toBeAttached();
};

export const waitForOverlayRemoved = async (page: Page): Promise<void> => {
	await expect(overlayContainer(page)).toHaveCount(0);
};
