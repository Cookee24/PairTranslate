import {
	Archive,
	Code,
	Database,
	Download,
	ExternalLink,
	Info,
	RotateCcw,
	Trash2,
	Upload,
} from "@lucide/solid";
import { createSignal, Show, snapshot } from "solid-js";
import { browser } from "#imports";
import { Alert } from "~/components/Alert";
import { Badge } from "~/components/Badge";
import { Button } from "~/components/Button";
import { Dialog } from "~/components/Dialog";
import { SettingsCard } from "~/components/settings/SettingsCard";
import { useSettings } from "~/hooks/settings";
import { t } from "~/utils/i18n";
import { clearTranslateCache } from "~/utils/messaging";
import { generateDefaultSettings } from "~/utils/settings";
import { SettingsSchema } from "~/utils/settings/def";
import { clearSettingsMigrationError } from "~/utils/settings/helper";
import { migrateSettings } from "~/utils/settings/migration";

declare const __APP_VERSION__: string;

type FeedbackState = {
	type: "success" | "error";
	message: string;
} | null;

export default (props: { navId: string }) => {
	const { settings, replaceSettings } = useSettings();
	const [isClearingCache, setIsClearingCache] = createSignal(false);
	const [isResettingSettings, setIsResettingSettings] = createSignal(false);
	const [showResetDialog, setShowResetDialog] = createSignal(false);
	const [isExporting, setIsExporting] = createSignal(false);
	const [isImporting, setIsImporting] = createSignal(false);
	const [feedback, setFeedback] = createSignal<FeedbackState>(null);

	let fileInputEl: HTMLInputElement | undefined;
	const extensionName = t("settings.about.extensionName");

	const handleExportSettings = () => {
		setIsExporting(true);
		setFeedback(null);
		try {
			const dataStr = JSON.stringify(snapshot(settings), null, 2);
			const blob = new Blob([dataStr], { type: "application/json" });
			const url = URL.createObjectURL(blob);
			const anchor = document.createElement("a");
			anchor.href = url;
			anchor.download = `pair-translate-settings-${new Date().toISOString().split("T")[0]}.json`;
			document.body.appendChild(anchor);
			anchor.click();
			anchor.remove();
			URL.revokeObjectURL(url);
			setFeedback({
				type: "success",
				message: t("settings.advanced.exportSuccess"),
			});
		} catch (error) {
			console.error("Failed to export settings:", error);
			setFeedback({
				type: "error",
				message: t("settings.advanced.exportFailed"),
			});
		} finally {
			setIsExporting(false);
		}
	};

	const handleImportFile = async (e: Event) => {
		const target = e.currentTarget as HTMLInputElement;
		const file = target.files?.[0];
		if (!file) return;

		setIsImporting(true);
		setFeedback(null);

		try {
			const text = await file.text();
			const parsed = JSON.parse(text);
			const migrated = migrateSettings(parsed);
			const validated = SettingsSchema.safeParse(migrated);

			if (!validated.success) {
				throw new Error(t("settings.advanced.importInvalidFormat"));
			}

			replaceSettings(validated.data);
			await clearSettingsMigrationError();
			setFeedback({
				type: "success",
				message: t("settings.advanced.importSuccess"),
			});
		} catch (error) {
			setFeedback({
				type: "error",
				message:
					error instanceof SyntaxError
						? t("settings.advanced.importInvalidJson")
						: error instanceof Error
							? error.message
							: t("settings.advanced.importFailed"),
			});
		} finally {
			target.value = "";
			setIsImporting(false);
		}
	};

	const handleClearCache = async () => {
		setIsClearingCache(true);
		setFeedback(null);
		try {
			await clearTranslateCache();
			setFeedback({
				type: "success",
				message: t("settings.advanced.clearCacheSuccess"),
			});
		} catch (error) {
			console.error("Failed to clear cache:", error);
			setFeedback({
				type: "error",
				message: t("settings.advanced.clearCacheFailed"),
			});
		} finally {
			setIsClearingCache(false);
		}
	};

	const handleConfirmResetSettings = async () => {
		setIsResettingSettings(true);
		setFeedback(null);
		try {
			replaceSettings(generateDefaultSettings());
			await clearSettingsMigrationError();
			setShowResetDialog(false);
			setFeedback({
				type: "success",
				message: t("settings.advanced.resetSettingsSuccess"),
			});
		} catch (error) {
			console.error("Failed to reset settings:", error);
			setFeedback({
				type: "error",
				message: t("settings.advanced.resetSettingsFailed"),
			});
		} finally {
			setIsResettingSettings(false);
		}
	};

	return (
		<div class="pt-stack pt-stack--lg" data-section={props.navId}>
			<header class="pt-page-header">
				<div class="pt-page-header__text">
					<h1 class="pt-page-header__title">{t("settings.system.title")}</h1>
					<p class="pt-page-header__subtitle">
						{t("settings.system.description")}
					</p>
				</div>
			</header>

			<Show when={feedback()}>
				{(fb) => (
					<Alert
						variant={fb().type === "success" ? "success" : "danger"}
						description={fb().message}
						closable
						onClose={() => setFeedback(null)}
					/>
				)}
			</Show>

			<SettingsCard
				title={t("settings.advanced.cleanCache")}
				subtitle={t("settings.advanced.cleanCacheDesc")}
				icon={<Database size={16} strokeWidth={1.75} aria-hidden="true" />}
				navId={props.navId}
				actions={
					<Button
						variant="secondary"
						size="sm"
						loading={isClearingCache()}
						onClick={() => void handleClearCache()}
					>
						<Show when={!isClearingCache()}>
							<Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
						</Show>
						<span>
							{isClearingCache()
								? t("settings.advanced.clearingCache")
								: t("settings.advanced.cleanCache")}
						</span>
					</Button>
				}
			>
				<p class="pt-text-xs pt-muted">{t("settings.system.cacheHint")}</p>
			</SettingsCard>

			<SettingsCard
				title={t("settings.advanced.backupRestore")}
				subtitle={t("settings.advanced.backupRestoreDesc")}
				icon={<Archive size={16} strokeWidth={1.75} aria-hidden="true" />}
			>
				<input
					ref={(el) => (fileInputEl = el)}
					type="file"
					accept="application/json,.json"
					class="pt-hidden-input"
					aria-label={t("settings.advanced.importSettings")}
					onChange={(e) => void handleImportFile(e)}
				/>

				<div class="pt-row">
					<Button
						variant="outline"
						size="sm"
						loading={isExporting()}
						onClick={handleExportSettings}
					>
						<Show when={!isExporting()}>
							<Download size={14} strokeWidth={1.75} aria-hidden="true" />
						</Show>
						<span>
							{isExporting()
								? t("settings.advanced.exporting")
								: t("settings.advanced.exportSettings")}
						</span>
					</Button>

					<Button
						variant="outline"
						size="sm"
						loading={isImporting()}
						onClick={() => fileInputEl?.click()}
					>
						<Show when={!isImporting()}>
							<Upload size={14} strokeWidth={1.75} aria-hidden="true" />
						</Show>
						<span>
							{isImporting()
								? t("settings.advanced.importing")
								: t("settings.advanced.importSettings")}
						</span>
					</Button>
				</div>

				<div class="pt-danger-zone">
					<div class="pt-stack pt-stack--xs pt-grow">
						<span class="pt-field__label">
							{t("settings.advanced.resetSettings")}
						</span>
						<span class="pt-field__hint">
							{t("settings.advanced.resetSettingsDesc")}
						</span>
					</div>
					<Button
						variant="danger"
						size="sm"
						loading={isResettingSettings()}
						onClick={() => setShowResetDialog(true)}
					>
						<Show when={!isResettingSettings()}>
							<RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
						</Show>
						<span>
							{isResettingSettings()
								? t("settings.advanced.resettingSettings")
								: t("settings.advanced.resetSettings")}
						</span>
					</Button>
				</div>
			</SettingsCard>

			<SettingsCard
				title={t("settings.about.title")}
				subtitle={t("settings.about.descriptionTextSummary")}
				icon={<Info size={16} strokeWidth={1.75} aria-hidden="true" />}
			>
				<div class="pt-about-hero">
					<img
						src={browser.runtime.getURL("/icons/128.png")}
						alt={extensionName}
						class="pt-about-hero__icon"
					/>
					<div class="pt-stack pt-stack--xs">
						<div class="pt-row">
							<h3 class="pt-card__title">{extensionName}</h3>
							<Badge variant="accent" size="xs" class="pt-mono">
								{t("settings.about.version")} v{__APP_VERSION__}
							</Badge>
						</div>
						<p class="pt-text-sm pt-secondary">
							{t("settings.about.descriptionText")}
						</p>
					</div>
				</div>

				<div class="pt-about-grid">
					<div class="pt-about-section">
						<h3 class="pt-about-section__title">
							{t("settings.about.features")}
						</h3>
						<ul class="pt-about-list">
							<li>→ {t("settings.about.featuresList._1")}</li>
							<li>→ {t("settings.about.featuresList._2")}</li>
							<li>→ {t("settings.about.featuresList._3")}</li>
							<li>→ {t("settings.about.featuresList._4")}</li>
							<li>→ {t("settings.about.featuresList._5")}</li>
							<li>→ {t("settings.about.featuresList._6")}</li>
						</ul>
					</div>

					<div class="pt-about-section">
						<h3 class="pt-about-section__title">
							{t("settings.about.thirdParty")}
						</h3>
						<p class="pt-text-xs pt-secondary">
							{t("settings.about.thirdPartyDesc")}
						</p>
						<ul class="pt-about-list">
							<li>→ {t("settings.about.thirdPartyList._1")}</li>
							<li>→ {t("settings.about.thirdPartyList._2")}</li>
							<li>→ {t("settings.about.thirdPartyList._3")}</li>
							<li>→ {t("settings.about.thirdPartyList._4")}</li>
							<li>→ {t("settings.about.thirdPartyList._5")}</li>
							<li>→ {t("settings.about.thirdPartyList._6")}</li>
						</ul>
						<p class="pt-text-xs pt-muted">
							{t("settings.about.thirdPartyNote")}
						</p>
					</div>
				</div>

				<div class="pt-between">
					<div class="pt-about-links">
						<a
							href="https://github.com/Cookee24/PairTranslate"
							target="_blank"
							rel="noopener noreferrer"
							class="pt-about-link"
						>
							<Code size={14} strokeWidth={1.75} aria-hidden="true" />
							<span>{t("settings.about.sourceCode")}</span>
							<ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
						</a>
						<a
							href="https://github.com/Cookee24/PairTranslate/issues/new/choose"
							target="_blank"
							rel="noopener noreferrer"
							class="pt-about-link"
						>
							<span>{t("settings.about.reportIssues")}</span>
							<ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
						</a>
					</div>
					<p class="pt-text-xs pt-muted">{t("settings.about.footer")}</p>
				</div>
			</SettingsCard>

			<Dialog
				open={showResetDialog()}
				onClose={() => {
					if (!isResettingSettings()) setShowResetDialog(false);
				}}
				size="sm"
				title={t("settings.advanced.resetSettings")}
				footer={
					<>
						<Button
							variant="ghost"
							disabled={isResettingSettings()}
							onClick={() => setShowResetDialog(false)}
						>
							{t("common.cancel")}
						</Button>
						<Button
							variant="danger"
							loading={isResettingSettings()}
							onClick={() => void handleConfirmResetSettings()}
						>
							{t("common.confirm")}
						</Button>
					</>
				}
			>
				<p class="pt-text-sm">{t("settings.advanced.resetSettingsConfirm")}</p>
			</Dialog>
		</div>
	);
};
