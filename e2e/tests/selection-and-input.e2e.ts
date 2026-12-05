import { expect, test } from "../fixtures/extension";
import { overlayContainer, waitForContentReady } from "../helpers/selectors";

const LLM_SERVICE_ID = "11111111-1111-4111-8111-111111111111";

test.describe("Selection popup, Explain mode, modifier selection, and input translation", () => {
	test("selection menu translates text in floating popup with pin and close controls", async ({
		context,
		mockServer,
		t,
	}) => {
		const page = await context.newPage();
		await page.goto(`${mockServer.url}/pages/selection.html`);
		await waitForContentReady(page);

		const targetWord = page.locator("#target-word");
		const box = await targetWord.boundingBox();
		expect(box).not.toBeNull();
		if (!box) return;

		await page.mouse.move(box.x + 1, box.y + box.height / 2);
		await page.mouse.down();
		await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2, {
			steps: 8,
		});
		await page.mouse.up();

		const translateBtn = overlayContainer(page).locator(
			`[data-tip="${t("actions.translate")}"]`,
		);
		await expect(translateBtn).toBeVisible();
		await translateBtn.click();

		const overlay = overlayContainer(page);
		await expect(overlay).toContainText(
			t("floatingTranslator.sections.translation"),
		);
		await expect(overlay).toContainText("[MS:");

		// Pin keeps popup open across outer clicks
		await overlay.locator("button:has(svg.lucide-pin)").click();
		await page.locator("body").click({ position: { x: 20, y: 20 } });
		await expect(overlay).toContainText("[MS:");

		// Close button dismisses popup
		await overlay.locator("button:has(svg.lucide-x)").click();
		await expect(overlay).not.toContainText("[MS:");
	});

	test("explain mode streams structured LLM explanation and dictionary lookup", async ({
		context,
		mockServer,
		seedSettings,
		setMockRevision,
		t,
	}) => {
		await seedSettings({
			services: {
				[LLM_SERVICE_ID]: {
					type: "llm",
					name: "Mock OpenAI",
					apiSpec: "openai",
					baseUrl: `${mockServer.url}/v1`,
					apiKey: "test-api-key",
					model: "mock-gpt-4o",
				},
			},
			translate: {
				floatingExplainModel: LLM_SERVICE_ID,
			},
		});

		const page = await context.newPage();
		await page.goto(`${mockServer.url}/pages/selection.html`);
		await waitForContentReady(page);

		const targetWord = page.locator("#target-word");
		const box = await targetWord.boundingBox();
		expect(box).not.toBeNull();
		if (!box) return;

		await page.mouse.move(box.x + 1, box.y + box.height / 2);
		await page.mouse.down();
		await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2, {
			steps: 8,
		});
		await page.mouse.up();

		const explainBtn = overlayContainer(page).locator(
			`[data-tip="${t("actions.explain")}"]`,
		);
		await expect(explainBtn).toBeVisible();
		await explainBtn.click();

		const overlay = overlayContainer(page);
		await expect(overlay).toContainText(
			t("floatingTranslator.sections.dictionary"),
		);
		await expect(overlay).toContainText("/ɪˈfɛm.ər.əl/");
		await expect(overlay).toContainText(
			t("floatingTranslator.sections.reasoning"),
		);
		await expect(overlay).toContainText(
			'Analyzing "ephemeral" for explanation.',
		);
		await expect(overlay).toContainText(
			t("floatingTranslator.sections.contextExplanation"),
		);
		await expect(overlay).toContainText("Context explanation for ephemeral");
		await expect(overlay).toContainText(
			t("floatingTranslator.sections.textExplanation"),
		);
		await expect(overlay).toContainText(
			"Detailed text explanation for ephemeral.",
		);
		await expect(overlay).toContainText(
			t("floatingTranslator.sections.examples"),
		);
		await expect(overlay).toContainText("[Example:");

		// Retry triggers fresh non-cached request
		setMockRevision(2);
		await overlay.getByRole("button", { name: t("common.retry") }).click();
		await expect(overlay).toContainText("Context explanation#2 for ephemeral");
	});

	test("modifier-key drag selection translates only paragraphs inside box", async ({
		context,
		mockServer,
		seedSettings,
	}) => {
		await seedSettings({
			basic: {
				selectionTranslateModifier: "Shift",
			},
		});

		const page = await context.newPage();
		await page.goto(`${mockServer.url}/pages/selection.html`);
		await waitForContentReady(page);

		const box1 = await page.locator("#sel-p1").boundingBox();
		const box2 = await page.locator("#sel-p2").boundingBox();
		expect(box1).not.toBeNull();
		expect(box2).not.toBeNull();
		if (!box1 || !box2) return;

		await page.keyboard.down("Shift");
		await page.mouse.move(box1.x + 8, box1.y + 8);
		await page.mouse.down();
		await page.mouse.move(box2.x + 120, box2.y + box2.height - 4, {
			steps: 8,
		});
		await page.mouse.up();
		await page.keyboard.up("Shift");

		await expect(
			page.locator("#sel-p1 [data-pt-translation-text]"),
		).toBeVisible();
		await expect(
			page.locator("#sel-p2 [data-pt-translation-text]"),
		).toBeVisible();
		await expect(
			page.locator("#sel-p3 [data-pt-translation-text]"),
		).toHaveCount(0);
	});

	test("input translator previews, cancels, and confirms replacement with DOM events", async ({
		context,
		mockServer,
		t,
	}) => {
		const page = await context.newPage();
		await page.goto(`${mockServer.url}/pages/input.html`);
		await waitForContentReady(page);

		const textarea = page.locator("#textarea-input");
		await textarea.click();
		await page.keyboard.press("Alt+T");

		const overlay = overlayContainer(page);
		const preview = overlay.locator("pre");
		await expect(preview).toContainText("[MS:en] Bonjour le monde");

		// Close preserves original input value and does not emit input/change events
		await overlay
			.getByRole("button", { name: new RegExp(t("common.close")) })
			.click();
		await expect(preview).toHaveCount(0);
		await expect(textarea).toHaveValue("Bonjour le monde");

		// Re-open and confirm replacement
		await textarea.click();
		await page.keyboard.press("Alt+T");
		await expect(preview).toContainText("[MS:en] Bonjour le monde");
		await overlay
			.getByRole("button", { name: new RegExp(t("common.confirm")) })
			.click();

		await expect(preview).toHaveCount(0);
		await expect(textarea).toHaveValue("[MS:en] Bonjour le monde");

		const eventCounts = await page.evaluate(
			() =>
				(
					window as unknown as {
						__inputEvents: { input: number; change: number };
					}
				).__inputEvents,
		);
		expect(eventCounts).toEqual({ input: 1, change: 1 });
	});
});
