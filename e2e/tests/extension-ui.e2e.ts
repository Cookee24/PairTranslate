import { readFile } from "node:fs/promises";
import { expect, test } from "../fixtures/extension";
import {
	activeDialog,
	floatingBallButton,
	navigateOptionsSection,
	translationTexts,
	waitForContentReady,
	waitForOverlayRemoved,
} from "../helpers/selectors";

const LLM_SERVICE_ID = "22222222-2222-4222-8222-222222222222";

test.describe("Options, Popup, and Translator UI pages", () => {
	test("options manages LLM and traditional services and applies assigned models", async ({
		context,
		mockServer,
		openOptionsPage,
		t,
	}) => {
		const optionsPage = await openOptionsPage();

		// Add OpenAI-compatible LLM service via UI and fetch models
		const servicesSection = await navigateOptionsSection(
			optionsPage,
			"services",
		);
		const llmGroup = servicesSection.locator('[data-service-group="llm"]');
		const tradGroup = servicesSection.locator(
			'[data-service-group="traditional"]',
		);
		await llmGroup
			.getByRole("button", { name: t("settings.llmServices.addService") })
			.first()
			.click();

		const dialog = activeDialog(optionsPage);
		await expect(dialog).toBeVisible();
		const llmNameInput = dialog.getByPlaceholder(
			t("settings.llmModal.serviceNamePlaceholder"),
		);
		await llmNameInput.fill("Mock OpenAI");
		await llmNameInput.blur();
		const llmBaseUrlInput = dialog.getByPlaceholder(
			t("settings.llmModal.baseUrlPlaceholder"),
		);
		await llmBaseUrlInput.fill(`${mockServer.url}/v1`);
		await llmBaseUrlInput.blur();
		const llmApiKeyInput = dialog.getByPlaceholder(
			t("settings.llmModal.apiKeyPlaceholder"),
		);
		await llmApiKeyInput.fill("sk-mock-123");
		await llmApiKeyInput.blur();

		await dialog
			.getByRole("button", { name: t("actions.fetchModels") })
			.click();
		const modelSelect = dialog.locator(
			'select:has(option[value="mock-gpt-4o"])',
		);
		await expect(modelSelect).toBeVisible();
		await modelSelect.selectOption("mock-gpt-4o");

		await dialog.getByRole("button", { name: t("common.save") }).click();
		await expect(llmGroup).toContainText("Mock OpenAI");
		await expect(llmGroup).toContainText("mock-gpt-4o");

		// Add Traditional Google service and edit it
		await tradGroup
			.getByRole("button", {
				name: t("settings.traditionalServices.addService"),
			})
			.first()
			.click();

		await expect(dialog).toBeVisible();
		const tradCreateNameInput = dialog.getByPlaceholder(
			t("settings.traditionalModal.serviceNamePlaceholder"),
		);
		await tradCreateNameInput.fill("Mock Google");
		await tradCreateNameInput.blur();
		await dialog.locator("select").first().selectOption("google");
		const tradBaseUrlInput = dialog.getByPlaceholder(
			t("settings.traditionalModal.baseUrlPlaceholder"),
		);
		await tradBaseUrlInput.fill(`${mockServer.url}/google/translate`);
		await tradBaseUrlInput.blur();
		const tradApiKeyInput = dialog.getByPlaceholder(
			t("settings.traditionalModal.apiKeyPlaceholder"),
		);
		await tradApiKeyInput.fill("google-key");
		await tradApiKeyInput.blur();
		await dialog.getByRole("button", { name: t("common.save") }).click();

		await expect(tradGroup).toContainText("Mock Google");

		const tradCard = tradGroup.locator('[data-testid="service-card"]', {
			hasText: "Mock Google",
		});
		await tradCard
			.getByRole("button", { name: new RegExp(t("common.edit")) })
			.click();
		await expect(dialog).toBeVisible();
		const tradNameInput = dialog.getByPlaceholder(
			t("settings.traditionalModal.serviceNamePlaceholder"),
		);
		await tradNameInput.fill("Mock Google Edited");
		await tradNameInput.blur();
		await dialog.getByRole("button", { name: t("common.save") }).click();

		await optionsPage.reload();
		const reloadedServices = await navigateOptionsSection(
			optionsPage,
			"services",
		);
		await expect(reloadedServices).toContainText("Mock OpenAI");
		await expect(reloadedServices).toContainText("Mock Google Edited");

		// Assign Mock OpenAI to In-text Translation Model
		const translateSection = await navigateOptionsSection(
			optionsPage,
			"translation",
		);
		const inTextSelect = translateSection.getByLabel(
			t("settings.translation.inTextTranslateModel"),
		);
		const mockOpenAiValue = await inTextSelect
			.locator("option", { hasText: "Mock OpenAI" })
			.getAttribute("value");
		await inTextSelect.selectOption(mockOpenAiValue ?? "");

		// Verify webpage translation uses the newly configured LLM endpoint
		const page = await context.newPage();
		await page.goto(`${mockServer.url}/pages/article.html`);
		await waitForContentReady(page);
		await floatingBallButton(page).click();

		await expect(page.locator("#p1 [data-pt-translation-text]")).toContainText(
			"[LLM:",
		);
		expect(
			mockServer.requests.some((r) => r.path === "/v1/chat/completions"),
		).toBe(true);
	});

	test("website rules auto-translate matching host with override mode and hidden ball", async ({
		context,
		mockServer,
		openOptionsPage,
		t,
	}) => {
		const optionsPage = await openOptionsPage();
		const rulesSection = await navigateOptionsSection(
			optionsPage,
			"website-rules",
		);

		await rulesSection
			.getByRole("button", { name: t("options.websiteRules.addRule") })
			.first()
			.click();
		const dialog = activeDialog(optionsPage);
		await expect(dialog).toBeVisible();

		await dialog
			.getByPlaceholder(t("websiteRule.patternPlaceholder"))
			.fill("localhost");
		await dialog
			.getByRole("button", { name: t("common.add"), exact: true })
			.click();

		await dialog
			.locator(`.pt-field:has-text("${t("websiteRule.enableTranslation")}")`)
			.getByRole("button", { name: t("common.yes") })
			.click();
		await dialog
			.locator(`.pt-field:has-text("${t("websiteRule.translationMode")}")`)
			.getByRole("button", { name: t("websiteRule.modeReplace") })
			.click();
		await dialog
			.locator(
				`.pt-field:has-text("${t("settings.basic.floatingBallEnabled")}")`,
			)
			.getByRole("button", { name: t("common.no") })
			.click();

		await dialog.getByRole("button", { name: t("common.save") }).click();
		await expect(rulesSection).toContainText("localhost");

		// Matching host: auto-translates in replace mode with no floating ball
		const localhostPage = await context.newPage();
		await localhostPage.goto(`${mockServer.localhostUrl}/pages/article.html`);
		await waitForContentReady(localhostPage);

		await expect(
			localhostPage.locator("#p1 [data-pt-translation-text]"),
		).toContainText("[MS:");
		await expect(localhostPage.locator("#p1")).not.toContainText(
			/^Web extensions enhance/,
		);
		await expect(floatingBallButton(localhostPage)).toHaveCount(0);

		// Non-matching host: respects global defaults
		const ipPage = await context.newPage();
		await ipPage.goto(`${mockServer.url}/pages/article.html`);
		await waitForContentReady(ipPage);
		await expect(floatingBallButton(ipPage)).toBeVisible();
		await expect(translationTexts(ipPage)).toHaveCount(0);
	});

	test("flow control persistence, cache clear, and settings export/import", async ({
		openOptionsPage,
		t,
	}) => {
		const optionsPage = await openOptionsPage();
		const flowSection = (
			await navigateOptionsSection(optionsPage, "services")
		).locator('[data-service-group="flow-control"]');
		const concurrencyInput = flowSection.getByLabel(
			t("settings.flowControl.requestConcurrency"),
		);

		await concurrencyInput.fill("6");
		await concurrencyInput.blur();
		await optionsPage.reload();
		const reloadedFlow = (
			await navigateOptionsSection(optionsPage, "services")
		).locator('[data-service-group="flow-control"]');
		await expect(
			reloadedFlow.getByLabel(t("settings.flowControl.requestConcurrency")),
		).toHaveValue("6");

		const systemSection = await navigateOptionsSection(optionsPage, "system");
		await systemSection
			.getByRole("button", { name: t("settings.advanced.cleanCache") })
			.click();
		await expect(systemSection).toContainText(
			t("settings.advanced.clearCacheSuccess"),
		);

		const downloadPromise = optionsPage.waitForEvent("download");
		await systemSection
			.getByRole("button", { name: t("settings.advanced.exportSettings") })
			.click();
		const download = await downloadPromise;
		const exportPath = await download.path();
		expect(exportPath).not.toBeNull();
		if (!exportPath) return;

		const exportedJson = JSON.parse(await readFile(exportPath, "utf8")) as {
			queue: { requestConcurrency: number };
		};
		expect(exportedJson.queue.requestConcurrency).toBe(6);

		// Mutate concurrency to 2, then import backup to restore 6
		const flowForEdit = (
			await navigateOptionsSection(optionsPage, "services")
		).locator('[data-service-group="flow-control"]');
		const reloadedConcurrency = flowForEdit.getByLabel(
			t("settings.flowControl.requestConcurrency"),
		);
		await reloadedConcurrency.fill("2");
		await reloadedConcurrency.blur();
		await expect(reloadedConcurrency).toHaveValue("2");

		const systemForImport = await navigateOptionsSection(optionsPage, "system");
		await systemForImport
			.locator('input[type="file"]')
			.setInputFiles(exportPath);
		await expect(systemForImport).toContainText(
			t("settings.advanced.importSuccess"),
		);
		const flowAfterImport = (
			await navigateOptionsSection(optionsPage, "services")
		).locator('[data-service-group="flow-control"]');
		await expect(
			flowAfterImport.getByLabel(t("settings.flowControl.requestConcurrency")),
		).toHaveValue("6");
	});

	test("popup controls global toggle, mode switch, and domain timer", async ({
		context,
		mockServer,
		openPopupPage,
		t,
	}) => {
		const articleUrl = `${mockServer.localhostUrl}/pages/article.html`;
		const articlePage = await context.newPage();
		await articlePage.goto(articleUrl);
		await waitForContentReady(articlePage);

		const popupPage = await openPopupPage(articleUrl);
		await expect(popupPage.locator("body")).toContainText("localhost");

		// Setting domain timer enables translation on the active domain tab
		await popupPage
			.getByLabel(t("popup.domainTimer.keepUntil"))
			.selectOption("300");
		await expect(
			articlePage.locator("#p1 [data-pt-translation-text]"),
		).toBeVisible();

		// Switching mode in popup updates the active page live
		await popupPage
			.getByRole("button", { name: t("settings.translation.modeReplace") })
			.click();
		await expect(articlePage.locator("#p1")).not.toContainText(
			/^Web extensions enhance/,
		);

		// Clear timer
		const clearTimerBtn = popupPage.getByRole("button", {
			name: t("popup.domainTimer.clear"),
		});
		await clearTimerBtn.click();
		await expect(clearTimerBtn).toBeDisabled();

		// Global power toggle unmounts and remounts overlay on open page
		const powerBtn = popupPage.getByRole("button", {
			name: t("common.enabled"),
		});
		await powerBtn.click();
		await waitForOverlayRemoved(articlePage);
		await expect(translationTexts(articlePage)).toHaveCount(0);

		await popupPage.getByRole("button", { name: t("common.disabled") }).click();
		await waitForContentReady(articlePage);
	});

	test("standalone translator translates via shortcut, toggles markdown, and persists history", async ({
		mockServer,
		openTranslatorPage,
		seedSettings,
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
		});

		const translatorPage = await openTranslatorPage();
		await translatorPage
			.getByLabel(t("translatorWindow.placeholders.model"))
			.selectOption(LLM_SERVICE_ID);
		await translatorPage
			.getByLabel(t("settings.translation.targetLanguage"))
			.selectOption("zh-CN");

		const input = translatorPage.locator("textarea");
		await input.fill("Testing **standalone** translator window.");
		await input.press("ControlOrMeta+Enter");

		const resultText =
			"[LLM:简体中文] Testing **standalone** translator window.";
		await expect(translatorPage.locator("body")).toContainText(resultText);

		// Toggle Markdown rendering
		await translatorPage
			.getByRole("button", {
				name: t("translatorWindow.controls.toggleMarkdown"),
			})
			.click();
		await expect(translatorPage.locator("strong")).toHaveText("standalone");

		// History entry saved and persists across reload
		await expect(translatorPage.locator("body")).toContainText(
			t("translatorWindow.history.title"),
		);
		await translatorPage.reload();
		await translatorPage
			.getByRole("button", { name: t("translatorWindow.history.toggle") })
			.click();
		await expect(translatorPage.locator("body")).toContainText(
			"Testing **standalone** translator window.",
		);

		// Clear history
		await translatorPage
			.getByRole("button", { name: t("translatorWindow.history.clear") })
			.click();
		await expect(translatorPage.locator("body")).toContainText(
			t("translatorWindow.history.empty"),
		);
	});
});
