import { ChevronDown, Eye, EyeOff } from "@lucide/solid";
import {
	createEffect,
	createMemo,
	createSignal,
	createUniqueId,
	Show,
} from "solid-js";
import type { z } from "zod";
import { Button } from "~/components/Button";
import { Dialog } from "~/components/Dialog";
import { Input } from "~/components/Input";
import { FormField } from "~/components/settings/FormField";
import { FormGrid } from "~/components/settings/FormGrid";
import {
	OptionSelect,
	type SelectOption,
} from "~/components/settings/OptionSelect";
import { useSettings } from "~/hooks/settings";
import { t } from "~/utils/i18n";
import {
	type QueueOverride,
	type ServiceSettings,
	TraditionalServiceSettings,
} from "~/utils/settings/def";
import { QueueOverrideFields } from "../components/QueueOverrideFields";

type TraditionalService = Extract<ServiceSettings, { type: "traditional" }>;
type TraditionalApiSpec = TraditionalService["apiSpec"];

export interface TraditionalModalProps {
	open: boolean;
	onClose: () => void;
	onSave: (config: TraditionalService) => void;
	initialConfig?: TraditionalService;
}

export default (props: TraditionalModalProps) => {
	const { settings } = useSettings();
	const formId = createUniqueId();

	const [name, setName] = createSignal("");
	const [apiSpec, setApiSpec] = createSignal<TraditionalApiSpec>("microsoft");
	const [baseUrl, setBaseUrl] = createSignal("");
	const [region, setRegion] = createSignal("");
	const [apiKey, setApiKey] = createSignal("");
	const [showApiKey, setShowApiKey] = createSignal(false);
	const [queue, setQueue] = createSignal<QueueOverride | undefined>(undefined);
	const [advancedOpen, setAdvancedOpen] = createSignal(false);
	const [validationErrors, setValidationErrors] =
		createSignal<z.ZodError | null>(null);

	createEffect(
		() => [props.open, props.initialConfig] as const,
		([isOpen, initial]) => {
			if (!isOpen) return;
			setName(initial?.name ?? "");
			setApiSpec(initial?.apiSpec ?? "microsoft");
			setBaseUrl(initial?.baseUrl ?? "");
			setRegion(initial?.region ?? "");
			setApiKey(initial?.apiKey ?? "");
			setShowApiKey(false);
			setQueue(initial?.queue ? structuredClone(initial.queue) : undefined);
			setAdvancedOpen(Boolean(initial?.queue));
			setValidationErrors(null);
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

	const apiSpecOptions = createMemo<SelectOption[]>(() => [
		{
			value: "microsoft",
			label: t("settings.traditionalModal.apiSpecs.microsoft"),
		},
		{
			value: "google",
			label: t("settings.traditionalModal.apiSpecs.google"),
		},
		{ value: "deepl", label: t("settings.traditionalModal.apiSpecs.deepl") },
		{ value: "deeplx", label: t("settings.traditionalModal.apiSpecs.deeplx") },
		{
			value: "browser",
			label: t("settings.traditionalModal.apiSpecs.browser"),
		},
	]);

	const handleSubmit = (e?: Event) => {
		e?.preventDefault();
		const candidate: TraditionalService = {
			type: "traditional",
			name: name().trim(),
			apiSpec: apiSpec(),
			baseUrl: baseUrl().trim() || undefined,
			region:
				apiSpec() === "microsoft" ? region().trim() || undefined : undefined,
			apiKey:
				apiSpec() !== "browser" ? apiKey().trim() || undefined : undefined,
			queue: queue(),
		};

		const result = TraditionalServiceSettings.safeParse(candidate);
		if (!result.success) {
			setValidationErrors(result.error);
			return;
		}
		setValidationErrors(null);
		props.onSave(result.data);
	};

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
					? t("settings.traditionalModal.editTitle")
					: t("settings.traditionalModal.addTitle")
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
				<FormGrid cols={2}>
					<FormField
						label={t("settings.traditionalModal.serviceName")}
						required
						error={getFieldError(["name"])}
					>
						{(ctx) => (
							<Input
								id={ctx.id}
								aria-describedby={ctx.describedBy}
								error={Boolean(getFieldError(["name"]))}
								placeholder={t(
									"settings.traditionalModal.serviceNamePlaceholder",
								)}
								value={name()}
								onInput={(e) => setName(e.currentTarget.value)}
							/>
						)}
					</FormField>

					<OptionSelect
						label={t("settings.traditionalModal.apiSpec")}
						options={apiSpecOptions()}
						value={apiSpec()}
						error={getFieldError(["apiSpec"])}
						onChange={(e) =>
							setApiSpec(e.currentTarget.value as TraditionalApiSpec)
						}
					/>
				</FormGrid>

				<Show when={apiSpec() !== "browser"}>
					<FormField
						label={t("settings.traditionalModal.baseUrl")}
						helperText={t("settings.traditionalModal.baseUrlDesc")}
						error={getFieldError(["baseUrl"])}
					>
						{(ctx) => (
							<Input
								id={ctx.id}
								aria-describedby={ctx.describedBy}
								error={Boolean(getFieldError(["baseUrl"]))}
								placeholder={t("settings.traditionalModal.baseUrlPlaceholder")}
								value={baseUrl()}
								onInput={(e) => setBaseUrl(e.currentTarget.value)}
							/>
						)}
					</FormField>

					<Show when={apiSpec() === "microsoft"}>
						<FormField
							label={t("settings.traditionalModal.region")}
							helperText={t("settings.traditionalModal.regionDesc")}
							error={getFieldError(["region"])}
						>
							{(ctx) => (
								<Input
									id={ctx.id}
									aria-describedby={ctx.describedBy}
									error={Boolean(getFieldError(["region"]))}
									placeholder={t("settings.traditionalModal.regionPlaceholder")}
									value={region()}
									onInput={(e) => setRegion(e.currentTarget.value)}
								/>
							)}
						</FormField>
					</Show>

					<FormField
						label={t("settings.traditionalModal.apiKey")}
						helperText={t("settings.traditionalModal.apiKeyDesc")}
						error={getFieldError(["apiKey"])}
					>
						{(ctx) => (
							<Input
								id={ctx.id}
								type={showApiKey() ? "text" : "password"}
								aria-describedby={ctx.describedBy}
								error={Boolean(getFieldError(["apiKey"]))}
								placeholder={t("settings.traditionalModal.apiKeyPlaceholder")}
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
				</Show>

				<div
					class={["pt-disclosure", { "pt-disclosure--open": advancedOpen() }]}
				>
					<button
						type="button"
						class="pt-disclosure__trigger"
						aria-expanded={advancedOpen() ? "true" : "false"}
						onClick={() => setAdvancedOpen((prev) => !prev)}
					>
						<span>{t("settings.services.flowControl.title")}</span>
						<ChevronDown
							size={15}
							strokeWidth={1.75}
							class="pt-disclosure__chevron"
							aria-hidden="true"
						/>
					</button>

					<Show when={advancedOpen()}>
						<div class="pt-disclosure__body">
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
