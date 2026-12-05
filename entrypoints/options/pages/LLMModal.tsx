import { ChevronDown, Eye, EyeOff, RefreshCw } from "@lucide/solid";
import {
	createEffect,
	createMemo,
	createSignal,
	createUniqueId,
	For,
	Show,
} from "solid-js";
import type { z } from "zod";
import { Alert } from "~/components/Alert";
import { Button } from "~/components/Button";
import { Dialog } from "~/components/Dialog";
import { Input, Textarea } from "~/components/Input";
import { Select } from "~/components/Select";
import { FormField } from "~/components/settings/FormField";
import { FormGrid } from "~/components/settings/FormGrid";
import { NumberInput } from "~/components/settings/NumberInput";
import {
	OptionSelect,
	type SelectOption,
} from "~/components/settings/OptionSelect";
import { useSettings } from "~/hooks/settings";
import { t } from "~/utils/i18n";
import { createLLMClient } from "~/utils/llm";
import {
	THINKING_BUDGET_LEVELS,
	type ThinkingBudget,
} from "~/utils/llm/thinking";
import type { Model } from "~/utils/llm/types";
import {
	LLMServiceSettings,
	type QueueOverride,
	type ServiceSettings,
} from "~/utils/settings/def";
import { LLMServiceTemplates } from "~/utils/settings/default";
import { QueueOverrideFields } from "../components/QueueOverrideFields";

type LLMService = Extract<ServiceSettings, { type: "llm" }>;

export interface LLMModalProps {
	open: boolean;
	onClose: () => void;
	onSave: (config: LLMService) => void;
	initialConfig?: LLMService;
}

export default (props: LLMModalProps) => {
	const { settings } = useSettings();
	const formId = createUniqueId();

	const [templateIndex, setTemplateIndex] = createSignal("");
	const [name, setName] = createSignal("");
	const [apiSpec, setApiSpec] = createSignal<"openai" | "anthropic" | "google">(
		"openai",
	);
	const [baseUrl, setBaseUrl] = createSignal("");
	const [apiKey, setApiKey] = createSignal("");
	const [showApiKey, setShowApiKey] = createSignal(false);
	const [model, setModel] = createSignal("");
	const [temperature, setTemperature] = createSignal("");
	const [maxOutputTokens, setMaxOutputTokens] = createSignal("");
	const [thinkingBudget, setThinkingBudget] = createSignal<ThinkingBudget | "">(
		"",
	);
	const [extraBodyText, setExtraBodyText] = createSignal("");
	const [extraBodyError, setExtraBodyError] = createSignal("");
	const [queue, setQueue] = createSignal<QueueOverride | undefined>(undefined);
	const [validationErrors, setValidationErrors] =
		createSignal<z.ZodError | null>(null);

	const [fetchedModels, setFetchedModels] = createSignal<Model[]>([]);
	const [fetchingModels, setFetchingModels] = createSignal(false);
	const [modelFetchError, setModelFetchError] = createSignal("");
	const [advancedOpen, setAdvancedOpen] = createSignal(false);

	createEffect(
		() => [props.open, props.initialConfig] as const,
		([isOpen, initial]) => {
			if (!isOpen) return;
			setTemplateIndex("");
			setName(initial?.name ?? "");
			setApiSpec(initial?.apiSpec ?? "openai");
			setBaseUrl(initial?.baseUrl ?? "");
			setApiKey(initial?.apiKey ?? "");
			setShowApiKey(false);
			setModel(initial?.model ?? "");
			setTemperature(
				initial?.temperature !== undefined ? String(initial.temperature) : "",
			);
			setMaxOutputTokens(
				initial?.maxOutputTokens !== undefined
					? String(initial.maxOutputTokens)
					: "",
			);
			setThinkingBudget(initial?.thinkingBudget ?? "");
			setExtraBodyText(
				initial?.extraBody ? JSON.stringify(initial.extraBody, null, 2) : "",
			);
			setExtraBodyError("");
			setQueue(initial?.queue ? structuredClone(initial.queue) : undefined);
			setValidationErrors(null);
			setFetchedModels([]);
			setFetchingModels(false);
			setModelFetchError("");
			setAdvancedOpen(
				Boolean(
					initial?.temperature !== undefined ||
						initial?.maxOutputTokens !== undefined ||
						initial?.thinkingBudget ||
						initial?.extraBody ||
						initial?.queue,
				),
			);
		},
	);

	const getFieldError = (fieldPath: string[]) => {
		const errs = validationErrors();
		if (!errs) return undefined;
		return errs.issues.find(
			(i) =>
				i.path.length === fieldPath.length &&
				i.path.every((seg, idx) => seg === fieldPath[idx]),
		)?.message;
	};

	const handleTemplateChange = (idxStr: string) => {
		setTemplateIndex(idxStr);
		if (idxStr === "") return;
		const tpl = LLMServiceTemplates[Number(idxStr)];
		if (!tpl) return;
		setName(tpl.name);
		setBaseUrl(tpl.baseUrl);
		setApiSpec(tpl.apiSpec);
	};

	const handleFetchModels = async () => {
		const url = baseUrl().trim();
		if (!url) {
			setModelFetchError(t("errors.llm.baseUrlRequired"));
			return;
		}
		setFetchingModels(true);
		setModelFetchError("");
		try {
			const spec = apiSpec();
			const clientConfig = {
				baseUrl: url,
				apiKey: apiKey().trim(),
				model: model().trim(),
			};
			const client =
				spec === "openai"
					? createLLMClient("openai", clientConfig)
					: spec === "anthropic"
						? createLLMClient("anthropic", clientConfig)
						: createLLMClient("google", clientConfig);
			const models = await client.listModels();
			setFetchedModels(models);
		} catch (error) {
			setModelFetchError(
				error instanceof Error
					? error.message
					: t("errors.llm.fetchModelsFailed"),
			);
		} finally {
			setFetchingModels(false);
		}
	};

	const handleSubmit = (e?: Event) => {
		e?.preventDefault();
		setExtraBodyError("");

		let parsedExtraBody: Record<string, unknown> | undefined;
		const rawExtra = extraBodyText().trim();
		if (rawExtra) {
			try {
				const parsed = JSON.parse(rawExtra) as unknown;
				if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
					setExtraBodyError("Extra Body must be a JSON object");
					return;
				}
				parsedExtraBody = parsed as Record<string, unknown>;
			} catch (err) {
				setExtraBodyError(err instanceof Error ? err.message : "Invalid JSON");
				return;
			}
		}

		const tempRaw = temperature().trim();
		const maxRaw = maxOutputTokens().trim();

		const candidate: LLMService = {
			type: "llm",
			name: name().trim(),
			apiSpec: apiSpec(),
			baseUrl: baseUrl().trim() || undefined,
			apiKey: apiKey().trim() || undefined,
			model: model().trim() || undefined,
			temperature: tempRaw !== "" ? Number(tempRaw) : undefined,
			maxOutputTokens: maxRaw !== "" ? Number(maxRaw) : undefined,
			thinkingBudget: thinkingBudget() || undefined,
			extraBody: parsedExtraBody,
			queue: queue(),
		};

		const result = LLMServiceSettings.safeParse(candidate);
		if (!result.success) {
			setValidationErrors(result.error);
			if (
				result.error.issues.some((i) =>
					[
						"temperature",
						"maxOutputTokens",
						"thinkingBudget",
						"extraBody",
						"queue",
					].includes(String(i.path[0])),
				)
			) {
				setAdvancedOpen(true);
			}
			return;
		}

		setValidationErrors(null);
		props.onSave(result.data);
	};

	const apiSpecOptions = createMemo<SelectOption[]>(() => [
		{ value: "openai", label: t("settings.llmModal.apiSpecs.openai") },
		{ value: "anthropic", label: t("settings.llmModal.apiSpecs.anthropic") },
		{ value: "google", label: t("settings.llmModal.apiSpecs.gemini") },
	]);

	const thinkingOptions = createMemo<SelectOption[]>(() => [
		{ value: "", label: t("settings.llmModal.thinkingBudgetDefault") },
		...THINKING_BUDGET_LEVELS.map((level) => ({
			value: level,
			label: t(`settings.llmModal.thinkingBudgetOptions.${level}`),
		})),
	]);

	const queueErrors = createMemo(() => ({
		requestConcurrency: getFieldError(["queue", "requestConcurrency"]),
		tokensPerMinute: getFieldError(["queue", "tokensPerMinute"]),
		maxBatchSize: getFieldError(["queue", "maxBatchSize"]),
		maxTokensPerBatch: getFieldError(["queue", "maxTokensPerBatch"]),
	}));

	return (
		<Dialog
			open={props.open}
			onClose={props.onClose}
			size="lg"
			title={
				props.initialConfig
					? t("settings.llmModal.editTitle")
					: t("settings.llmModal.addTitle")
			}
			footer={
				<>
					<Button variant="ghost" onClick={props.onClose}>
						{t("common.cancel")}
					</Button>
					<Button type="submit" form={formId} variant="primary">
						{t("common.save")}
					</Button>
				</>
			}
		>
			<form id={formId} class="pt-stack pt-stack--lg" onSubmit={handleSubmit}>
				<Show when={!props.initialConfig}>
					<FormField label={t("settings.llmModal.serviceTemplate")}>
						{(ctx) => (
							<Select
								id={ctx.id}
								value={templateIndex()}
								onChange={(e) => handleTemplateChange(e.currentTarget.value)}
							>
								<option value="">{t("settings.llmModal.customService")}</option>
								<For each={LLMServiceTemplates} keyed={false}>
									{(tpl, index) => (
										<option value={String(index)}>{tpl().name}</option>
									)}
								</For>
							</Select>
						)}
					</FormField>
				</Show>

				<FormGrid cols={2}>
					<FormField
						label={t("settings.llmModal.serviceName")}
						required
						error={getFieldError(["name"])}
					>
						{(ctx) => (
							<Input
								id={ctx.id}
								aria-describedby={ctx.describedBy}
								error={Boolean(getFieldError(["name"]))}
								placeholder={t("settings.llmModal.serviceNamePlaceholder")}
								value={name()}
								onInput={(e) => setName(e.currentTarget.value)}
							/>
						)}
					</FormField>

					<OptionSelect
						label={t("settings.llmModal.apiSpec")}
						options={apiSpecOptions()}
						value={apiSpec()}
						error={getFieldError(["apiSpec"])}
						onChange={(e) =>
							setApiSpec(
								e.currentTarget.value as "openai" | "anthropic" | "google",
							)
						}
					/>
				</FormGrid>

				<FormField
					label={t("settings.llmModal.baseUrl")}
					error={getFieldError(["baseUrl"])}
				>
					{(ctx) => (
						<Input
							id={ctx.id}
							aria-describedby={ctx.describedBy}
							error={Boolean(getFieldError(["baseUrl"]))}
							placeholder={t("settings.llmModal.baseUrlPlaceholder")}
							value={baseUrl()}
							onInput={(e) => setBaseUrl(e.currentTarget.value)}
						/>
					)}
				</FormField>

				<FormField
					label={t("settings.llmModal.apiKey")}
					error={getFieldError(["apiKey"])}
				>
					{(ctx) => (
						<Input
							id={ctx.id}
							type={showApiKey() ? "text" : "password"}
							aria-describedby={ctx.describedBy}
							error={Boolean(getFieldError(["apiKey"]))}
							placeholder={t("settings.llmModal.apiKeyPlaceholder")}
							value={apiKey()}
							onInput={(e) => setApiKey(e.currentTarget.value)}
							suffix={
								<Button
									size="xs"
									variant="ghost"
									iconOnly
									aria-label={showApiKey() ? "Hide API key" : "Show API key"}
									onClick={() => setShowApiKey((prev) => !prev)}
								>
									<Show
										when={showApiKey()}
										fallback={
											<Eye size={14} strokeWidth={1.75} aria-hidden="true" />
										}
									>
										<EyeOff size={14} strokeWidth={1.75} aria-hidden="true" />
									</Show>
								</Button>
							}
						/>
					)}
				</FormField>

				<div class="pt-stack pt-stack--sm">
					<FormField
						label={t("settings.llmModal.modelName")}
						error={getFieldError(["model"])}
					>
						{(ctx) => (
							<div class="pt-inline-row">
								<div class="pt-inline-row__grow">
									<Input
										id={ctx.id}
										aria-describedby={ctx.describedBy}
										error={Boolean(getFieldError(["model"]))}
										placeholder={t("settings.llmModal.modelNamePlaceholder")}
										value={model()}
										onInput={(e) => setModel(e.currentTarget.value)}
									/>
								</div>
								<Button
									size="md"
									variant="outline"
									loading={fetchingModels()}
									onClick={() => void handleFetchModels()}
								>
									<Show when={!fetchingModels()}>
										<RefreshCw
											size={14}
											strokeWidth={1.75}
											aria-hidden="true"
										/>
									</Show>
									<span>{t("actions.fetchModels")}</span>
								</Button>
							</div>
						)}
					</FormField>

					<Show when={modelFetchError()}>
						<Alert variant="danger" size="sm" description={modelFetchError()} />
					</Show>

					<Show when={fetchedModels().length > 0}>
						<div class="pt-stack pt-stack--xs">
							<span class="pt-text-xs pt-muted">
								{t("common.modelsLoaded", [String(fetchedModels().length)])}
							</span>
							<Select
								size="sm"
								aria-label={t("common.selectModel")}
								value={model()}
								onChange={(e) => {
									if (e.currentTarget.value) {
										setModel(e.currentTarget.value);
									}
								}}
							>
								<option value="">{t("common.selectModel")}</option>
								<For each={fetchedModels()} keyed={false}>
									{(item) => (
										<option value={item().id}>
											{item().displayName || item().id}
										</option>
									)}
								</For>
							</Select>
						</div>
					</Show>
				</div>

				<div
					class={["pt-disclosure", { "pt-disclosure--open": advancedOpen() }]}
				>
					<button
						type="button"
						class="pt-disclosure__trigger"
						aria-expanded={advancedOpen() ? "true" : "false"}
						onClick={() => setAdvancedOpen((prev) => !prev)}
					>
						<span>{t("settings.llmModal.advancedSection")}</span>
						<ChevronDown
							size={15}
							strokeWidth={1.75}
							class="pt-disclosure__chevron"
							aria-hidden="true"
						/>
					</button>

					<Show when={advancedOpen()}>
						<div class="pt-disclosure__body">
							<FormGrid cols={3}>
								<NumberInput
									label={t("settings.llmModal.temperature")}
									step={0.1}
									min={0}
									max={2}
									placeholder="0.7"
									value={temperature()}
									error={getFieldError(["temperature"])}
									onInput={(e) => setTemperature(e.currentTarget.value)}
								/>

								<NumberInput
									label={t("settings.llmModal.maxTokens")}
									min={1}
									placeholder="4096"
									value={maxOutputTokens()}
									error={getFieldError(["maxOutputTokens"])}
									onInput={(e) => setMaxOutputTokens(e.currentTarget.value)}
								/>

								<OptionSelect
									label={t("settings.llmModal.thinkingBudget")}
									options={thinkingOptions()}
									value={thinkingBudget()}
									error={getFieldError(["thinkingBudget"])}
									onChange={(e) =>
										setThinkingBudget(
											e.currentTarget.value as ThinkingBudget | "",
										)
									}
								/>
							</FormGrid>

							<FormField
								label={t("settings.llmModal.extraBody")}
								helperText={t("settings.llmModal.extraBodyDesc")}
								error={extraBodyError() || getFieldError(["extraBody"])}
							>
								{(ctx) => (
									<Textarea
										id={ctx.id}
										rows={3}
										class="pt-mono"
										aria-describedby={ctx.describedBy}
										placeholder='{"top_p": 0.9}'
										value={extraBodyText()}
										error={Boolean(
											extraBodyError() || getFieldError(["extraBody"]),
										)}
										onInput={(e) => {
											setExtraBodyText(e.currentTarget.value);
											if (extraBodyError()) setExtraBodyError("");
										}}
									/>
								)}
							</FormField>

							<QueueOverrideFields
								value={queue()}
								defaults={settings.queue}
								errors={queueErrors()}
								onChange={setQueue}
							/>
						</div>
					</Show>
				</div>
			</form>
		</Dialog>
	);
};
