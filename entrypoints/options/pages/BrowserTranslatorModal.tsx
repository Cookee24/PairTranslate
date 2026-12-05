import {
	Check,
	CircleAlert,
	ExternalLink,
	Globe,
	Languages,
	Plus,
	RefreshCw,
} from "@lucide/solid";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { Alert } from "~/components/Alert";
import { Badge } from "~/components/Badge";
import { Button } from "~/components/Button";
import { Card, CardBody } from "~/components/Card";
import { Dialog } from "~/components/Dialog";
import { Spinner } from "~/components/Spinner";
import { useSettings } from "~/hooks/settings";
import {
	checkLanguageDetectorSupport,
	checkTranslatorSupport,
	type LanguageDetectorCheckResult,
	type TranslatorAvailability,
	type TranslatorCheckResult,
} from "~/utils/browser-translator";
import { t } from "~/utils/i18n";

export interface BrowserTranslatorModalProps {
	open: boolean;
	onClose: () => void;
}

const LANGUAGE_PAIRS = [
	{ source: "en", target: "zh", label: "English → 中文" },
	{ source: "zh", target: "en", label: "中文 → English" },
	{ source: "en", target: "ja", label: "English → 日本語" },
	{ source: "ja", target: "en", label: "日本語 → English" },
	{ source: "en", target: "es", label: "English → Español" },
	{ source: "en", target: "fr", label: "English → Français" },
] as const;

const BROWSER_TRANSLATOR_SERVICE_ID = "5b02ae2c-9a84-491c-830d-53a99227e03d";

const availabilityLabel = (availability?: TranslatorAvailability) => {
	switch (availability) {
		case "available":
			return t("settings.browserTranslator.availability.available");
		case "downloadable":
			return t("settings.browserTranslator.availability.downloadable");
		case "downloading":
			return t("settings.browserTranslator.availability.downloading");
		default:
			return t("settings.browserTranslator.availability.unavailable");
	}
};

export default (props: BrowserTranslatorModalProps) => {
	const { settings, updateSettings } = useSettings();
	const [checking, setChecking] = createSignal(false);
	const [stepIndex, setStepIndex] = createSignal(0);
	const [detectorResult, setDetectorResult] =
		createSignal<LanguageDetectorCheckResult | null>(null);
	const [pairResults, setPairResults] = createSignal<
		Array<{ label: string; result: TranslatorCheckResult }>
	>([]);

	const hasBrowserService = createMemo(() =>
		Object.values(settings.services).some(
			(s) => s.type === "traditional" && s.apiSpec === "browser",
		),
	);

	const runCheck = async () => {
		setChecking(true);
		setStepIndex(1);
		try {
			const detector = await checkLanguageDetectorSupport();
			setDetectorResult(detector);
			setStepIndex(2);

			const pairs: Array<{ label: string; result: TranslatorCheckResult }> = [];
			for (const pair of LANGUAGE_PAIRS) {
				const result = await checkTranslatorSupport(pair.source, pair.target);
				pairs.push({ label: pair.label, result });
			}
			setPairResults(pairs);
			setStepIndex(3);
		} finally {
			setChecking(false);
		}
	};

	createEffect(
		() => Boolean(props.open),
		(isOpen) => {
			if (isOpen) {
				void runCheck();
			}
		},
	);

	const handleAddBrowserService = () => {
		if (hasBrowserService()) return;
		updateSettings((draft) => {
			draft.services[BROWSER_TRANSLATOR_SERVICE_ID] = {
				name: t("settings.browserTranslator.serviceName"),
				type: "traditional",
				apiSpec: "browser",
			};
		});
	};

	const steps = [
		t("settings.browserTranslator.steps.initialize"),
		t("settings.browserTranslator.steps.checkDetector"),
		t("settings.browserTranslator.steps.checkTranslator"),
		t("settings.browserTranslator.steps.complete"),
	];

	return (
		<Dialog
			open={props.open}
			onClose={props.onClose}
			size="lg"
			title={t("settings.browserTranslator.title")}
			footer={
				<>
					<Button variant="ghost" onClick={props.onClose}>
						{t("common.close")}
					</Button>
					<Button
						variant="outline"
						loading={checking()}
						onClick={() => void runCheck()}
					>
						<Show when={!checking()}>
							<RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
						</Show>
						<span>{t("settings.browserTranslator.recheck")}</span>
					</Button>
					<Button
						variant="primary"
						disabled={hasBrowserService()}
						onClick={handleAddBrowserService}
					>
						<Show
							when={hasBrowserService()}
							fallback={
								<Plus size={14} strokeWidth={1.75} aria-hidden="true" />
							}
						>
							<Check size={14} strokeWidth={1.75} aria-hidden="true" />
						</Show>
						<span>
							{hasBrowserService()
								? t("settings.browserTranslator.alreadyAdded")
								: t("settings.browserTranslator.addService")}
						</span>
					</Button>
				</>
			}
		>
			<Alert
				variant="info"
				size="sm"
				description={t("settings.browserTranslator.description")}
			/>

			<Show when={checking()}>
				<div class="pt-steps">
					<For each={steps} keyed={false}>
						{(step, idx) => (
							<div class={["pt-step", { "pt-step--done": stepIndex() >= idx }]}>
								<span class="pt-step__dot" aria-hidden="true" />
								<span>{step()}</span>
								<Show when={checking() && stepIndex() === idx}>
									<Spinner size="xs" variant="accent" />
								</Show>
							</div>
						)}
					</For>
				</div>
			</Show>

			<Show when={detectorResult()}>
				{(det) => (
					<Card compact>
						<CardBody>
							<div class="pt-between">
								<div class="pt-row">
									<Globe size={16} strokeWidth={1.75} aria-hidden="true" />
									<strong>
										{t("settings.browserTranslator.languageDetector")}
									</strong>
								</div>
								<Badge
									size="xs"
									variant={det().isSupported ? "success" : "danger"}
								>
									{det().isSupported
										? t("settings.browserTranslator.status.supported")
										: t("settings.browserTranslator.status.unsupported")}
								</Badge>
							</div>
							<div class="pt-text-xs pt-secondary">
								{t("settings.browserTranslator.availability.label")}:{" "}
								{availabilityLabel(det().availability)}
							</div>
							<Show when={det().error}>
								{(err) => (
									<div class="pt-row pt-text-xs pt-danger-text">
										<CircleAlert
											size={13}
											strokeWidth={1.75}
											aria-hidden="true"
										/>
										<span>{err()}</span>
									</div>
								)}
							</Show>
						</CardBody>
					</Card>
				)}
			</Show>

			<Show when={pairResults().length > 0}>
				<div class="pt-stack pt-stack--sm">
					<div class="pt-row">
						<Languages size={16} strokeWidth={1.75} aria-hidden="true" />
						<strong>{t("settings.browserTranslator.translator")}</strong>
					</div>
					<div class="pt-table-wrap pt-browser-table-scroll">
						<table class="pt-table">
							<thead>
								<tr>
									<th>{t("settings.browserTranslator.table.languagePair")}</th>
									<th>{t("settings.browserTranslator.table.status")}</th>
									<th>{t("settings.browserTranslator.table.availability")}</th>
								</tr>
							</thead>
							<tbody>
								<For each={pairResults()} keyed={false}>
									{(row) => (
										<tr>
											<td class="pt-mono pt-text-xs">{row().label}</td>
											<td>
												<Badge
													size="xs"
													variant={
														row().result.isSupported ? "success" : "danger"
													}
												>
													{row().result.isSupported
														? t("settings.browserTranslator.status.supported")
														: t(
																"settings.browserTranslator.status.unsupported",
															)}
												</Badge>
											</td>
											<td class="pt-text-xs">
												{availabilityLabel(row().result.availability)}
											</td>
										</tr>
									)}
								</For>
							</tbody>
						</table>
					</div>
				</div>
			</Show>

			<div class="pt-stack pt-stack--xs pt-text-xs pt-secondary">
				<p>{t("settings.browserTranslator.helpText")}</p>
				<a
					href="https://developer.mozilla.org/en-US/docs/Web/API/Translator_and_Language_Detector_APIs"
					target="_blank"
					rel="noopener noreferrer"
					class="pt-about-link"
				>
					<span>{t("settings.browserTranslator.learnMore")}</span>
					<ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
				</a>
			</div>
		</Dialog>
	);
};
