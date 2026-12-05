import { expect, test } from "../fixtures/extension";
import {
	floatingBallButton,
	overlayContainer,
	progressIndicator,
	translationTexts,
	waitForContentReady,
} from "../helpers/selectors";

test.describe("In-text page translation", () => {
	test("floating ball toggles side-by-side translation and skips excluded elements", async ({
		context,
		mockServer,
	}) => {
		const page = await context.newPage();
		await page.goto(`${mockServer.url}/pages/article.html`);
		await waitForContentReady(page);

		await expect(page.locator("head [data-pt-style]")).toHaveCount(0);

		const ball = floatingBallButton(page);
		await expect(ball).toBeVisible();
		await ball.click();

		await expect(translationTexts(page)).toHaveCount(3);
		await expect(page.locator("head [data-pt-style]")).toHaveCount(3);
		await expect(
			page.locator("#title [data-pt-translation-text]"),
		).toContainText("[MS:");
		await expect(page.locator("#p1")).toContainText(
			"Web extensions enhance browser workflows with side-by-side translation.",
		);
		await expect(page.locator("#p1 [data-pt-translation-text]")).toContainText(
			"Web extensions enhance browser workflows with side-by-side translation.",
		);

		// Excluded & interactive elements remain untouched
		await expect(page.locator("header [data-pt-translation-text]")).toHaveCount(
			0,
		);
		await expect(page.locator("nav [data-pt-translation-text]")).toHaveCount(0);
		await expect(page.locator("pre [data-pt-translation-text]")).toHaveCount(0);
		await expect(
			page.locator("#p-excluded [data-pt-translation-text]"),
		).toHaveCount(0);
		await expect(page.locator("footer [data-pt-translation-text]")).toHaveCount(
			0,
		);

		// Clicking floating ball again clears translations
		await ball.click();
		await expect(translationTexts(page)).toHaveCount(0);
		await expect(page.locator("head [data-pt-style]")).toHaveCount(0);
	});

	test("keyboard shortcut Alt+T toggles replace mode and restores original text", async ({
		context,
		mockServer,
		seedSettings,
	}) => {
		await seedSettings({
			translate: {
				translationMode: "replace",
			},
		});

		const page = await context.newPage();
		await page.goto(`${mockServer.url}/pages/article.html`);
		await waitForContentReady(page);

		await page.locator("#title").click();
		await page.keyboard.press("Alt+T");

		const p1Translation = page.locator("#p1 [data-pt-translation-text]");
		await expect(p1Translation).toBeVisible();
		await expect(p1Translation).toContainText("[MS:");
		await expect(page.locator("#p1")).not.toContainText(
			/^Web extensions enhance/,
		);

		// Toggle off restores original DOM text
		await page.keyboard.press("Alt+T");
		await expect(translationTexts(page)).toHaveCount(0);
		await expect(page.locator("#p1")).toContainText(
			"Web extensions enhance browser workflows with side-by-side translation.",
		);
	});

	test("visible mode translates lazily on scroll while dynamic DOM nodes auto-translate", async ({
		context,
		mockServer,
	}) => {
		const longPage = await context.newPage();
		await longPage.goto(`${mockServer.url}/pages/long.html`);
		await waitForContentReady(longPage);

		await floatingBallButton(longPage).click();
		await expect(
			longPage.locator("#above-p [data-pt-translation-text]"),
		).toBeVisible();
		await expect(
			longPage.locator("#below-p [data-pt-translation-text]"),
		).toHaveCount(0);

		await longPage.locator("#below-p").scrollIntoViewIfNeeded();
		await expect(
			longPage.locator("#below-p [data-pt-translation-text]"),
		).toBeVisible();

		// Dynamic DOM mutation while translation is active
		const articlePage = await context.newPage();
		await articlePage.goto(`${mockServer.url}/pages/article.html`);
		await waitForContentReady(articlePage);

		await floatingBallButton(articlePage).click();
		await expect(translationTexts(articlePage)).toHaveCount(3);

		await articlePage.locator("#add-paragraph").click();
		await expect(
			articlePage.locator("#dynamic-p [data-pt-translation-text]"),
		).toContainText(
			"Dynamically inserted content appears after user interaction.",
		);
	});

	test("fullPage mode translates offscreen paragraphs without scrolling", async ({
		context,
		mockServer,
		seedSettings,
	}) => {
		await seedSettings({
			translate: {
				translateFullPage: true,
			},
		});

		const page = await context.newPage();
		await page.goto(`${mockServer.url}/pages/long.html`);
		await waitForContentReady(page);

		await floatingBallButton(page).click();
		await expect(
			page.locator("#above-p [data-pt-translation-text]"),
		).toBeAttached();
		await expect(
			page.locator("#below-p [data-pt-translation-text]"),
		).toBeAttached();
	});

	test("shows progress indicator during translation and supports tooltip retry and delete", async ({
		context,
		mockServer,
		setMockRevision,
		t,
	}) => {
		mockServer.setDelayMs(350);

		const page = await context.newPage();
		await page.goto(`${mockServer.url}/pages/article.html`);
		await waitForContentReady(page);

		await floatingBallButton(page).click();
		await expect(progressIndicator(page)).toBeVisible();
		await expect(translationTexts(page)).toHaveCount(3);
		await expect(progressIndicator(page)).toBeHidden();

		mockServer.setDelayMs(0);
		setMockRevision(2);

		const p1Text = page.locator("#p1 [data-pt-translation-text]");
		const p1Icon = page.locator("#p1 [data-pt-translation-icon]");
		await expect(p1Icon).toBeHidden();

		const retryBtn = overlayContainer(page).getByRole("button", {
			name: t("common.retry"),
		});
		const deleteBtn = overlayContainer(page).getByRole("button", {
			name: t("common.delete"),
		});

		const getFirstTextPoint = async () => {
			return await p1Text.evaluate((el) => {
				const rects = el.getClientRects();
				const rect = rects[rects.length - 1] ?? el.getBoundingClientRect();
				return {
					x: rect.left + rect.width / 2,
					y: rect.top + rect.height / 2,
				};
			});
		};

		const revealAndHoverIcon = async () => {
			await page.mouse.move(10, 10);
			const pt = await getFirstTextPoint();
			await page.mouse.move(pt.x, pt.y);
			await expect(p1Icon).toBeVisible();
			await expect(retryBtn).toBeHidden();

			const iconBox = await p1Icon.boundingBox();
			expect(iconBox).not.toBeNull();
			if (!iconBox) return;
			await page.mouse.move(
				iconBox.x + iconBox.width / 2,
				iconBox.y + iconBox.height / 2,
			);
		};

		await revealAndHoverIcon();

		await expect(retryBtn).toBeVisible();
		await retryBtn.click();
		await page.mouse.move(10, 10);
		await expect(retryBtn).toBeHidden();
		await expect(p1Icon).toBeHidden();

		await expect(page.locator("#p1 [data-pt-translation-text]")).toContainText(
			"[MS#2:",
		);

		// Hover again and delete only #p1 translation
		await revealAndHoverIcon();
		await expect(deleteBtn).toBeVisible();
		await deleteBtn.click();
		await page.mouse.move(10, 10);

		await expect(page.locator("#p1 [data-pt-translation-text]")).toHaveCount(0);
		await expect(page.locator("#p2 [data-pt-translation-text]")).toBeVisible();
	});

	test("applies configured translation text styles to rendered portals", async ({
		context,
		mockServer,
		seedSettings,
	}) => {
		await seedSettings({
			general: {
				translationStyle: {
					bold: true,
					italic: true,
					underline: true,
					background: "rgba(255,101,159,0.25)",
				},
			},
		});

		const page = await context.newPage();
		await page.goto(`${mockServer.url}/pages/article.html`);
		await waitForContentReady(page);

		await floatingBallButton(page).click();
		const p1Translation = page.locator("#p1 [data-pt-translation-text]");
		await expect(p1Translation).toBeVisible();

		const computed = await p1Translation.evaluate((el) => {
			const styles = window.getComputedStyle(el);
			return {
				fontWeight: styles.fontWeight,
				fontStyle: styles.fontStyle,
				textDecorationLine: styles.textDecorationLine,
				backgroundColor: styles.backgroundColor,
			};
		});

		expect(computed.fontWeight).toBe("600");
		expect(computed.fontStyle).toBe("italic");
		expect(computed.textDecorationLine).toContain("underline");
		expect(computed.backgroundColor).toBe("rgba(255, 101, 159, 0.25)");
	});
});

test.describe("In-text page translation (touch)", () => {
	test.use({ hasTouch: true });

	test("touch tap on translated text reveals trailing icon and tapping icon opens action menu", async ({
		context,
		mockServer,
		t,
	}) => {
		const page = await context.newPage();
		await page.goto(`${mockServer.url}/pages/article.html`);
		await waitForContentReady(page);

		await page.locator("#title").click();
		await page.keyboard.press("Alt+T");
		await expect(translationTexts(page)).toHaveCount(3);

		const p1Text = page.locator("#p1 [data-pt-translation-text]");
		const p1Icon = page.locator("#p1 [data-pt-translation-icon]");
		const copyBtn = overlayContainer(page).getByRole("button", {
			name: t("actions.copyAsMarkdown"),
		});

		await expect(p1Icon).toBeHidden();
		await expect(copyBtn).toBeHidden();

		const pt = await p1Text.evaluate((el) => {
			const rects = el.getClientRects();
			const rect = rects[rects.length - 1] ?? el.getBoundingClientRect();
			return {
				x: rect.left + rect.width / 2,
				y: rect.top + rect.height / 2,
			};
		});
		await page.touchscreen.tap(pt.x, pt.y);
		await expect(p1Icon).toBeVisible();
		await expect(copyBtn).toBeHidden();

		await p1Icon.tap();
		await expect(copyBtn).toBeVisible();

		await page.locator("#title").tap();
		await expect(copyBtn).toBeHidden();
		await expect(p1Icon).toBeHidden();
	});
});
