import {
	Cpu,
	Gauge,
	Globe,
	KeyRound,
	Link,
	MapPin,
	Sparkles,
	TestTube2,
} from "@lucide/solid";
import { createMemo, createSignal, Show, snapshot } from "solid-js";
import type { z } from "zod";
import { Badge } from "~/components/Badge";
import { Button } from "~/components/Button";
import { FormGrid } from "~/components/settings/FormGrid";
import { NumberInput } from "~/components/settings/NumberInput";
import { QueueSummary } from "~/components/settings/QueueSummary";
import { SectionResetButton } from "~/components/settings/SectionResetButton";
import { ServiceManager } from "~/components/settings/ServiceManager";
import { SettingsCard } from "~/components/settings/SettingsCard";
import { useSettings } from "~/hooks/settings";
import { t } from "~/utils/i18n";
import {
	generateQueueControlSettings,
	generateServicesSettings,
} from "~/utils/settings";
import * as s from "~/utils/settings/def";
import {
	replaceServicesOfType,
	selectServicesByType,
} from "~/utils/settings/services";
import { useServiceManagement } from "../hooks/useServiceManagement";
import BrowserTranslatorModal from "./BrowserTranslatorModal";
import LLMModal from "./LLMModal";
import TraditionalModal from "./TraditionalModal";

type LLMService = Extract<s.ServiceSettings, { type: "llm" }>;
type TraditionalService = Extract<s.ServiceSettings, { type: "traditional" }>;

export default (props: { navId: string }) => {
	const { settings, updateSettings } = useSettings();
	const [showBrowserTranslatorModal, setShowBrowserTranslatorModal] =
		createSignal(false);

	const cleanupWebsiteRuleModels = (draft: s.SettingsSchema) => {
		for (const rule of draft.websiteRules) {
			if (
				rule.inTextTranslateModel &&
				!draft.services[rule.inTextTranslateModel]
			) {
				rule.inTextTranslateModel = undefined;
			}
		}
	};

	const llmMgmt = useServiceManagement<LLMService>(
		() => selectServicesByType(settings.services, "llm"),
		(mutator) =>
			updateSettings((draft) => {
				mutator(draft.services);
				cleanupWebsiteRuleModels(draft);
			}),
	);

	const traditionalMgmt = useServiceManagement<TraditionalService>(
		() => selectServicesByType(settings.services, "traditional"),
		(mutator) =>
			updateSettings((draft) => {
				mutator(draft.services);
				cleanupWebsiteRuleModels(draft);
			}),
	);

	const [invalidQueueDraft, setInvalidQueueDraft] =
		createSignal<s.QueueControlSettings | null>(null);
	const [queueErrors, setQueueErrors] = createSignal<z.ZodError | null>(null);

	const currentQueue = createMemo(() => invalidQueueDraft() ?? settings.queue);

	const updateQueueField = (
		key: keyof s.QueueControlSettings,
		rawValue: string,
	) => {
		const trimmed = rawValue.trim();
		const parsedNumber = trimmed === "" ? Number.NaN : Number(trimmed);
		const candidate: s.QueueControlSettings = {
			...snapshot(currentQueue()),
			[key]: parsedNumber,
		};
		const parsed = s.QueueControlSettings.safeParse(candidate);
		if (!parsed.success) {
			setInvalidQueueDraft(candidate);
			setQueueErrors(parsed.error);
			return;
		}
		setInvalidQueueDraft(null);
		setQueueErrors(null);
		updateSettings((draft) => {
			draft.queue = parsed.data;
		});
	};

	const getQueueFieldError = (fieldPath: string[]) => {
		const errs = queueErrors();
		if (!errs) return undefined;
		return errs.issues.find(
			(i) =>
				i.path.length === fieldPath.length &&
				i.path.every((seg, idx) => seg === fieldPath[idx]),
		)?.message;
	};

	const handleResetLlm = () => {
		updateSettings((draft) => {
			draft.services = replaceServicesOfType(draft.services, "llm", {});
			cleanupWebsiteRuleModels(draft);
		});
	};

	const handleResetTraditional = () => {
		const defaults = selectServicesByType(
			generateServicesSettings(),
			"traditional",
		);
		updateSettings((draft) => {
			draft.services = replaceServicesOfType(
				draft.services,
				"traditional",
				defaults,
			);
			cleanupWebsiteRuleModels(draft);
		});
	};

	const handleResetQueue = () => {
		setInvalidQueueDraft(null);
		setQueueErrors(null);
		updateSettings((draft) => {
			draft.queue = generateQueueControlSettings();
		});
	};

	const renderLLMServiceCard = (_id: string, service: LLMService) => (
		<div class="pt-stack pt-stack--sm">
			<Show when={service.model || service.baseUrl || service.apiKey}>
				<dl class="pt-service-meta">
					<Show when={service.model}>
						{(model) => (
							<div class="pt-service-meta__item">
								<dt class="pt-service-meta__label">
									<Cpu size={12} strokeWidth={1.75} aria-hidden="true" />
									<span>{t("settings.llmServices.serviceDetails.model")}</span>
								</dt>
								<dd class="pt-service-meta__value pt-mono" title={model()}>
									{model()}
								</dd>
							</div>
						)}
					</Show>
					<Show when={service.baseUrl}>
						{(url) => (
							<div class="pt-service-meta__item pt-service-meta__item--wide">
								<dt class="pt-service-meta__label">
									<Link size={12} strokeWidth={1.75} aria-hidden="true" />
									<span>{t("settings.llmServices.serviceDetails.url")}</span>
								</dt>
								<dd class="pt-service-meta__value pt-mono" title={url()}>
									{url()}
								</dd>
							</div>
						)}
					</Show>
					<Show when={service.apiKey}>
						<div class="pt-service-meta__item">
							<dt class="pt-service-meta__label">
								<KeyRound size={12} strokeWidth={1.75} aria-hidden="true" />
								<span>
									{t("settings.traditionalServices.serviceDetails.apiKey")}
								</span>
							</dt>
							<dd class="pt-service-meta__value">
								<Badge size="xs" variant="success">
									{t("settings.traditionalServices.serviceDetails.maskedKey")}
								</Badge>
							</dd>
						</div>
					</Show>
				</dl>
			</Show>

			<Show
				when={
					service.temperature !== undefined ||
					service.maxOutputTokens !== undefined ||
					service.thinkingBudget ||
					(service.extraBody && Object.keys(service.extraBody).length > 0)
				}
			>
				<div class="pt-service-card__badges">
					<Show when={service.temperature !== undefined}>
						<Badge size="xs">
							{t("settings.llmServices.serviceDetails.temperature")}:{" "}
							{service.temperature}
						</Badge>
					</Show>
					<Show when={service.maxOutputTokens !== undefined}>
						<Badge size="xs">
							{t("settings.llmModal.maxTokens")}: {service.maxOutputTokens}
						</Badge>
					</Show>
					<Show when={service.thinkingBudget}>
						{(budget) => (
							<Badge size="xs">
								{t("settings.llmServices.serviceDetails.thinkingBudget")}:{" "}
								{budget()}
							</Badge>
						)}
					</Show>
					<Show
						when={
							service.extraBody && Object.keys(service.extraBody).length > 0
						}
					>
						<Badge size="xs">
							{t("settings.llmServices.serviceDetails.extraBody")}
						</Badge>
					</Show>
				</div>
			</Show>

			<QueueSummary queue={service.queue} defaults={settings.queue} />
		</div>
	);

	const renderTraditionalServiceCard = (
		_id: string,
		service: TraditionalService,
	) => (
		<div class="pt-stack pt-stack--sm">
			<Show when={service.baseUrl || service.region}>
				<dl class="pt-service-meta">
					<Show when={service.baseUrl}>
						{(url) => (
							<div class="pt-service-meta__item pt-service-meta__item--wide">
								<dt class="pt-service-meta__label">
									<Link size={12} strokeWidth={1.75} aria-hidden="true" />
									<span>
										{t("settings.traditionalServices.serviceDetails.url")}
									</span>
								</dt>
								<dd class="pt-service-meta__value pt-mono" title={url()}>
									{url()}
								</dd>
							</div>
						)}
					</Show>
					<Show when={service.region}>
						{(region) => (
							<div class="pt-service-meta__item">
								<dt class="pt-service-meta__label">
									<MapPin size={12} strokeWidth={1.75} aria-hidden="true" />
									<span>{t("settings.traditionalModal.region")}</span>
								</dt>
								<dd class="pt-service-meta__value">{region()}</dd>
							</div>
						)}
					</Show>
					<Show when={service.apiKey}>
						<div class="pt-service-meta__item">
							<dt class="pt-service-meta__label">
								<KeyRound size={12} strokeWidth={1.75} aria-hidden="true" />
								<span>
									{t("settings.traditionalServices.serviceDetails.apiKey")}
								</span>
							</dt>
							<dd class="pt-service-meta__value">
								<Badge size="xs" variant="success">
									{t("settings.traditionalServices.serviceDetails.maskedKey")}
								</Badge>
							</dd>
						</div>
					</Show>
				</dl>
			</Show>

			<div class="pt-service-card__badges">
				<Show when={!service.baseUrl && !service.region && service.apiKey}>
					<Badge size="xs" variant="success">
						<KeyRound size={11} strokeWidth={1.75} aria-hidden="true" />
						<span>
							{t("settings.traditionalServices.serviceDetails.apiKey")}
						</span>
					</Badge>
				</Show>
				<QueueSummary queue={service.queue} defaults={settings.queue} />
			</div>
		</div>
	);

	return (
		<div class="pt-stack pt-stack--lg" data-section={props.navId}>
			<header class="pt-page-header">
				<div class="pt-page-header__text">
					<h1 class="pt-page-header__title">
						{t("settings.servicesPage.title")}
					</h1>
					<p class="pt-page-header__subtitle">
						{t("settings.servicesPage.description")}
					</p>
				</div>
			</header>

			<section data-service-group="llm">
				<ServiceManager
					title={t("settings.llmServices.title")}
					description={t("settings.llmServices.description")}
					navId={props.navId}
					icon={<Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />}
					services={llmMgmt.services()}
					addButtonText={t("settings.llmServices.addService")}
					emptyMessage={t("settings.llmServices.noServicesConfigured")}
					emptyDescription={t("settings.llmServices.noServicesDesc")}
					onAddService={llmMgmt.handleAddService}
					onEditService={llmMgmt.handleEditService}
					onDeleteService={llmMgmt.handleDeleteService}
					renderServiceCard={renderLLMServiceCard}
					extraActions={<SectionResetButton onReset={handleResetLlm} />}
				/>
			</section>

			<section data-service-group="traditional">
				<ServiceManager
					title={t("settings.traditionalServices.title")}
					description={t("settings.traditionalServices.description")}
					icon={<Globe size={16} strokeWidth={1.75} aria-hidden="true" />}
					services={traditionalMgmt.services()}
					addButtonText={t("settings.traditionalServices.addService")}
					emptyMessage={t("settings.traditionalServices.noServicesConfigured")}
					emptyDescription={t("settings.traditionalServices.noServicesDesc")}
					onAddService={traditionalMgmt.handleAddService}
					onEditService={traditionalMgmt.handleEditService}
					onDeleteService={traditionalMgmt.handleDeleteService}
					renderServiceCard={renderTraditionalServiceCard}
					extraActions={
						<>
							<Button
								size="sm"
								variant="outline"
								onClick={() => setShowBrowserTranslatorModal(true)}
							>
								<TestTube2 size={14} strokeWidth={1.75} aria-hidden="true" />
								<span>
									{t("settings.traditionalServices.checkBrowserTranslator")}
								</span>
							</Button>
							<SectionResetButton onReset={handleResetTraditional} />
						</>
					}
				/>
			</section>

			<SettingsCard
				title={t("settings.flowControl.title")}
				subtitle={t("settings.flowControl.description")}
				icon={<Gauge size={16} strokeWidth={1.75} aria-hidden="true" />}
				actions={<SectionResetButton onReset={handleResetQueue} />}
				data-service-group="flow-control"
			>
				<FormGrid cols={2} gap="lg">
					<NumberInput
						label={t("settings.flowControl.requestConcurrency")}
						helperText={t("settings.flowControl.requestConcurrencyDesc")}
						error={getQueueFieldError(["requestConcurrency"])}
						min={1}
						max={100}
						value={
							Number.isNaN(currentQueue().requestConcurrency)
								? ""
								: currentQueue().requestConcurrency
						}
						onInput={(e) =>
							updateQueueField("requestConcurrency", e.currentTarget.value)
						}
					/>

					<NumberInput
						label={t("settings.flowControl.tokensPerMinute")}
						helperText={t("settings.flowControl.tokensPerMinuteDesc")}
						error={getQueueFieldError(["tokensPerMinute"])}
						min={1}
						max={10000000}
						value={
							Number.isNaN(currentQueue().tokensPerMinute)
								? ""
								: currentQueue().tokensPerMinute
						}
						onInput={(e) =>
							updateQueueField("tokensPerMinute", e.currentTarget.value)
						}
					/>

					<NumberInput
						label={t("settings.flowControl.maxBatchSize")}
						helperText={t("settings.flowControl.maxBatchSizeDesc")}
						error={getQueueFieldError(["maxBatchSize"])}
						min={1}
						max={100}
						value={
							Number.isNaN(currentQueue().maxBatchSize)
								? ""
								: currentQueue().maxBatchSize
						}
						onInput={(e) =>
							updateQueueField("maxBatchSize", e.currentTarget.value)
						}
					/>

					<NumberInput
						label={t("settings.flowControl.maxTokensPerBatch")}
						helperText={t("settings.flowControl.maxTokensPerBatchDesc")}
						error={getQueueFieldError(["maxTokensPerBatch"])}
						min={1}
						max={200000}
						value={
							Number.isNaN(currentQueue().maxTokensPerBatch)
								? ""
								: currentQueue().maxTokensPerBatch
						}
						onInput={(e) =>
							updateQueueField("maxTokensPerBatch", e.currentTarget.value)
						}
					/>

					<NumberInput
						label={t("settings.flowControl.cacheSize")}
						helperText={t("settings.flowControl.cacheSizeDesc")}
						error={getQueueFieldError(["cacheSize"])}
						min={0}
						max={100000}
						value={
							Number.isNaN(currentQueue().cacheSize)
								? ""
								: currentQueue().cacheSize
						}
						onInput={(e) =>
							updateQueueField("cacheSize", e.currentTarget.value)
						}
					/>
				</FormGrid>
			</SettingsCard>

			<LLMModal
				open={llmMgmt.showModal()}
				initialConfig={llmMgmt.editingService()?.[1]}
				onClose={llmMgmt.handleCloseModal}
				onSave={(config) => {
					llmMgmt.handleSaveService(config);
					llmMgmt.handleCloseModal();
				}}
			/>

			<TraditionalModal
				open={traditionalMgmt.showModal()}
				initialConfig={traditionalMgmt.editingService()?.[1]}
				onClose={traditionalMgmt.handleCloseModal}
				onSave={(config) => {
					traditionalMgmt.handleSaveService(config);
					traditionalMgmt.handleCloseModal();
				}}
			/>

			<BrowserTranslatorModal
				open={showBrowserTranslatorModal()}
				onClose={() => setShowBrowserTranslatorModal(false)}
			/>
		</div>
	);
};
