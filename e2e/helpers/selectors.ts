import { expect, type Locator, type Page } from "@playwright/test";

export const overlayContainer = (page: Page): Locator =>
	page.locator(".overlay-container");

export const floatingBallButton = (page: Page): Locator =>
	overlayContainer(page).locator('button:has(img[src$="/icons/128.png"])');

export const translationTexts = (page: Page): Locator =>
	page.locator("[data-pt-translation-text]");

export const progressIndicator = (page: Page): Locator =>
	overlayContainer(page).locator('[aria-live="polite"]');

export const waitForContentReady = async (page: Page): Promise<void> => {
	await expect(overlayContainer(page)).toBeAttached();
};

export const waitForOverlayRemoved = async (page: Page): Promise<void> => {
	await expect(overlayContainer(page)).toHaveCount(0);
};
