import {
	ArrowLeftRight,
	Check,
	ClipboardPaste,
	Code2,
	Copy,
	History,
	Languages,
	RotateCcw,
	Send,
	Trash2,
	X,
} from "@lucide/solid";
import {
	createEffect,
	createMemo,
	createSignal,
	For,
	onSettled,
	Show,
} from "solid-js";
import { Alert } from "~/components/Alert";
import { Badge, Kbd } from "~/components/Badge";
import { Button } from "~/components/Button";
import { MdStyled } from "~/components/MD";
import { ScrollableReasoning } from "~/components/Reasoning";
import { Select, type SelectOption } from "~/components/Select";
import { SettingsRecoveryBanner } from "~/components/SettingsRecoveryBanner";
import { Spinner } from "~/components/Spinner";
import { SettingsProvider, useSettings } from "~/hooks/settings";
import { createTheme } from "~/hooks/theme";
import { createTranslation } from "~/hooks/translation";
import { getNativeName, SUPPORTED_LANGUAGES } from "~/utils/constants";
import { t } from "~/utils/i18n";
import { isApple } from "~/utils/isapple";
import { selectServicesByType } from "~/utils/settings/services";
import {
	addSidebarHistoryEntry,
	clearSidebarHistory,
	loadSidebarHistory,
	loadSidebarSettings,
	type SidebarHistoryItem,
	saveSidebarSettings,
} from "~/utils/sidebar-storage";

interface TranslationRequest {
	text: string;
	modelId: string;
	sourceLang: string;
	targetLang: string;
}

const TranslatorApp = () => {
	const { settings } = useSettings();
	const theme = createTheme();

	createEffect(theme, (next) => {
		document.documentElement.setAttribute("data-theme", next);
	});

	const [selectedModelId, setSelectedModelId] = createSignal<string>("");
	const [selectedSourceLang, setSelectedSourceLang] = createSignal<string>("");
	const [selectedTargetLang, setSelectedTargetLang] = createSignal<string>("");
	const [draftText, setDraftText] = createSignal("");
	const [inputError, setInputError] = createSignal("");
	const [renderMarkdown, setRenderMarkdown] = createSignal(false);
	const [historyOpen, setHistoryOpen] = createSignal(false);
	const [history, setHistory] = createSignal<SidebarHistoryItem[]>([]);
	const [activeRequest, setActiveRequest] =
		createSignal<TranslationRequest | null>(null);
	const [copyState, setCopyState] = createSignal<"idle" | "copied" | "error">(
		"idle",
	);

	onSettled(() => {
		let cancelled = false;

		void loadSidebarSettings().then((saved) => {
			if (cancelled) return;
			if (saved.modelId) setSelectedModelId(saved.modelId);
			if (saved.targetLang) setSelectedTargetLang(saved.targetLang);
		});

		void loadSidebarHistory().then((items) => {
			if (cancelled) return;
			setHistory(items);
		});

		return () => {
			cancelled = true;
		};
	});

	const modelOptions = createMemo<SelectOption[]>(() => {
		const llmServices = selectServicesByType(settings.services, "llm");
		const traditionalServices = selectServicesByType(
			settings.services,
			"traditional",
		);
		const entries: SelectOption[] = [
			...Object.entries(llmServices).map(([id, s]) => ({
				value: id,
				label: `${s.name} (LLM)`,
			})),
			...Object.entries(traditionalServices).map(([id, s]) => ({
				value: id,
				label: s.name,
			})),
		];
		if (entries.length === 0) {
			return [
				{
					value: "",
					label: t("translatorWindow.placeholders.model"),
					disabled: true,
				},
			];
		}
		return entries;
	});

	const effectiveModelId = createMemo(() => {
		const explicit = selectedModelId();
		if (explicit && settings.services[explicit]) return explicit;
		const preferred =
			settings.translate.floatingTranslateModel ??
			settings.translate.inTextTranslateModel;
		if (preferred && settings.services[preferred]) return preferred;
		return modelOptions().find((o) => !o.disabled)?.value ?? "";
	});

	const effectiveSourceLang = createMemo(
		() => selectedSourceLang() || settings.translate.sourceLang,
	);

	const effectiveTargetLang = createMemo(
		() => selectedTargetLang() || settings.translate.targetLang,
	);

	const sourceLangOptions = createMemo<SelectOption[]>(() => [
		{ value: "auto", label: t("settings.translation.autoDetect") },
		...SUPPORTED_LANGUAGES.map((lang) => ({
			value: lang.code,
			label: `${lang.nativeName} (${lang.name})`,
		})),
	]);

	const targetLangOptions = createMemo<SelectOption[]>(() =>
		SUPPORTED_LANGUAGES.map((lang) => ({
			value: lang.code,
			label: `${lang.nativeName} (${lang.name})`,
		})),
	);

	const translation = createTranslation(() => activeRequest()?.text ?? "", {
		stream: true,
		promptId: "translate",
		modelId: () => activeRequest()?.modelId ?? effectiveModelId(),
		srcLang: () => activeRequest()?.sourceLang ?? effectiveSourceLang(),
		dstLang: () => activeRequest()?.targetLang ?? effectiveTargetLang(),
	});

	let lastSavedSignature = "";
	createEffect(
		() => ({
			status: translation.status(),
			output: translation.data(),
			req: activeRequest(),
		}),
		(cur) => {
			if (cur.status !== "done" || !cur.req || !cur.output) return;
			const signature = `${cur.req.modelId}|${cur.req.targetLang}|${cur.req.text}|${cur.output}`;
			if (signature === lastSavedSignature) return;
			lastSavedSignature = signature;

			void addSidebarHistoryEntry({
				text: cur.req.text,
				translation: cur.output,
				modelId: cur.req.modelId,
				targetLang: cur.req.targetLang,
			}).then((nextHistory) => {
				setHistory(nextHistory);
			});
		},
	);

	const persistPreferences = (nextModelId: string, nextTargetLang: string) => {
		void saveSidebarSettings({
			modelId: nextModelId || undefined,
			targetLang: nextTargetLang || undefined,
		});
	};

	const handleTranslate = () => {
		const trimmed = draftText().trim();
		if (!trimmed) {
			setInputError(t("translatorWindow.errors.emptyInput"));
			return;
		}
		setInputError("");
		const modelId = effectiveModelId();
		const sourceLang = effectiveSourceLang();
		const targetLang = effectiveTargetLang();
		const prev = activeRequest();
		if (
			prev &&
			prev.text === trimmed &&
			prev.modelId === modelId &&
			prev.sourceLang === sourceLang &&
			prev.targetLang === targetLang
		) {
			translation.retry();
			return;
		}
		setActiveRequest({ text: trimmed, modelId, sourceLang, targetLang });
	};

	const handleSwapLanguages = () => {
		const src = effectiveSourceLang();
		const dst = effectiveTargetLang();
		if (src === "auto") return;
		setSelectedSourceLang(dst);
		setSelectedTargetLang(src);
		persistPreferences(effectiveModelId(), src);
		const translated = translation.data();
		if (translated) {
			setDraftText(translated);
			setActiveRequest({
				text: translated,
				modelId: effectiveModelId(),
				sourceLang: dst,
				targetLang: src,
			});
		}
	};

	const handlePaste = async () => {
		try {
			const clip = await navigator.clipboard.readText();
			if (clip) {
				setDraftText(clip);
				setInputError("");
			}
		} catch (error) {
			console.error("Failed to read clipboard:", error);
		}
	};

	const handleCopy = async () => {
		const text = translation.data();
		if (!text) return;
		try {
			await navigator.clipboard.writeText(text);
			setCopyState("copied");
			window.setTimeout(() => setCopyState("idle"), 1600);
		} catch (error) {
			console.error("Failed to copy translation:", error);
			setCopyState("error");
			window.setTimeout(() => setCopyState("idle"), 2000);
		}
	};

	const handleClearHistory = async () => {
		await clearSidebarHistory();
		setHistory([]);
	};

	const handleSelectHistory = (item: SidebarHistoryItem) => {
		setDraftText(item.text);
		setInputError("");
		if (item.modelId && settings.services[item.modelId]) {
			setSelectedModelId(item.modelId);
		}
		if (item.targetLang) {
			setSelectedTargetLang(item.targetLang);
		}
		setActiveRequest({
			text: item.text,
			modelId:
				item.modelId && settings.services[item.modelId]
					? item.modelId
					: effectiveModelId(),
			sourceLang: effectiveSourceLang(),
			targetLang: item.targetLang || effectiveTargetLang(),
		});
	};

	const statusBadge = createMemo(() => {
		const st = translation.status();
		if (st === "streaming") {
			return {
				variant: "accent" as const,
				label: t("translatorWindow.status.streaming"),
				pulse: true,
			};
		}
		if (st === "done") {
			return {
				variant: "success" as const,
				label: t("translatorWindow.status.ready"),
				pulse: false,
			};
		}
		return null;
	});

	return (
		<div class="pt-translator-shell" data-theme={theme()}>
			<header class="pt-translator-toolbar">
				<div class="pt-translator-toolbar__brand">
					<Languages size={18} strokeWidth={1.75} aria-hidden="true" />
					<span>{t("translatorWindow.title.main")}</span>
				</div>

				<div class="pt-translator-toolbar__controls">
					<Select
						size="sm"
						class="pt-translator-toolbar__select pt-translator-toolbar__select--model"
						aria-label={t("translatorWindow.placeholders.model")}
						options={modelOptions()}
						value={effectiveModelId()}
						onChange={(e) => {
							const next = e.currentTarget.value;
							setSelectedModelId(next);
							persistPreferences(next, effectiveTargetLang());
						}}
					/>

					<div class="pt-translator-toolbar__lang-group">
						<Select
							size="sm"
							class="pt-translator-toolbar__select"
							aria-label={t("translatorWindow.labels.sourceLanguage")}
							options={sourceLangOptions()}
							value={effectiveSourceLang()}
							onChange={(e) => setSelectedSourceLang(e.currentTarget.value)}
						/>

						<Button
							size="xs"
							variant="ghost"
							iconOnly
							disabled={effectiveSourceLang() === "auto"}
							aria-label={t("translatorWindow.labels.swapLanguages")}
							title={t("translatorWindow.labels.swapLanguages")}
							onClick={handleSwapLanguages}
						>
							<ArrowLeftRight size={14} strokeWidth={1.75} aria-hidden="true" />
						</Button>

						<Select
							size="sm"
							class="pt-translator-toolbar__select"
							aria-label={t("settings.translation.targetLanguage")}
							options={targetLangOptions()}
							value={effectiveTargetLang()}
							onChange={(e) => {
								const next = e.currentTarget.value;
								setSelectedTargetLang(next);
								persistPreferences(effectiveModelId(), next);
							}}
						/>
					</div>
				</div>

				<div class="pt-translator-toolbar__actions">
					<Button
						size="sm"
						variant={renderMarkdown() ? "primary" : "outline"}
						aria-pressed={renderMarkdown() ? "true" : "false"}
						aria-label={t("translatorWindow.controls.toggleMarkdown")}
						onClick={() => setRenderMarkdown((prev) => !prev)}
					>
						<Code2 size={14} strokeWidth={1.75} aria-hidden="true" />
						<span>{t("translatorWindow.labels.markdown")}</span>
					</Button>

					<Button
						size="sm"
						variant={historyOpen() ? "secondary" : "outline"}
						aria-expanded={historyOpen() ? "true" : "false"}
						aria-label={t("translatorWindow.history.toggle")}
						onClick={() => setHistoryOpen((prev) => !prev)}
					>
						<History size={14} strokeWidth={1.75} aria-hidden="true" />
						<span>
							{t("translatorWindow.history.title")} ({history().length})
						</span>
					</Button>
				</div>
			</header>

			<div class="pt-translator-banner">
				<SettingsRecoveryBanner />
			</div>

			<main class="pt-translator-main">
				<div class="pt-translator-workspace">
					<section class="pt-translator-pane pt-translator-pane--source">
						<div class="pt-translator-pane__head">
							<span class="pt-translator-pane__label">
								{t("translatorWindow.labels.source")}
							</span>
							<div class="pt-row">
								<span class="pt-translator-meta pt-tabular">
									{t("translatorWindow.labels.charCount", [
										String(draftText().length),
									])}
								</span>
								<Button
									size="xs"
									variant="ghost"
									aria-label={t("translatorWindow.labels.paste")}
									onClick={() => void handlePaste()}
								>
									<ClipboardPaste
										size={13}
										strokeWidth={1.75}
										aria-hidden="true"
									/>
									<span>{t("translatorWindow.labels.paste")}</span>
								</Button>
								<Show when={draftText().length > 0}>
									<Button
										size="xs"
										variant="ghost"
										iconOnly
										aria-label={t("common.clear")}
										title={t("common.clear")}
										onClick={() => {
											setDraftText("");
											setActiveRequest(null);
											setInputError("");
										}}
									>
										<X size={13} strokeWidth={1.75} aria-hidden="true" />
									</Button>
								</Show>
							</div>
						</div>

						<div class="pt-translator-pane__body">
							<textarea
								class="pt-translator-textarea"
								aria-label={t("translatorWindow.title.inputBox")}
								placeholder={t("translatorWindow.placeholders.input")}
								value={draftText()}
								onInput={(e) => {
									setDraftText(e.currentTarget.value);
									if (inputError()) setInputError("");
								}}
								onKeyDown={(e) => {
									if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
										e.preventDefault();
										handleTranslate();
									}
								}}
							/>
							<Show when={inputError()}>
								<Alert variant="warning" size="sm" description={inputError()} />
							</Show>
						</div>

						<div class="pt-translator-pane__footer">
							<div class="pt-row pt-translator-meta">
								<Kbd>{isApple() ? "⌘" : "Ctrl"}</Kbd>
								<span>+</span>
								<Kbd>Enter</Kbd>
							</div>
							<Button
								variant="primary"
								size="sm"
								loading={translation.loading()}
								onClick={handleTranslate}
							>
								<Show when={!translation.loading()}>
									<Send size={14} strokeWidth={1.75} aria-hidden="true" />
								</Show>
								<span>{t("translatorWindow.actions.translate")}</span>
							</Button>
						</div>
					</section>

					<section class="pt-translator-pane">
						<div class="pt-translator-pane__head">
							<div class="pt-row">
								<span class="pt-translator-pane__label">
									{t("translatorWindow.labels.translation")}
								</span>
								<Show when={statusBadge()}>
									{(badge) => (
										<Badge
											size="xs"
											variant={badge().variant}
											pulse={badge().pulse}
										>
											{badge().label}
										</Badge>
									)}
								</Show>
							</div>

							<div class="pt-row">
								<Button
									size="xs"
									variant="ghost"
									disabled={!translation.data()}
									aria-label={t("translatorWindow.controls.copy")}
									title={t("translatorWindow.controls.copy")}
									onClick={() => void handleCopy()}
								>
									<Show
										when={copyState() === "copied"}
										fallback={
											<Copy size={13} strokeWidth={1.75} aria-hidden="true" />
										}
									>
										<Check size={13} strokeWidth={1.75} aria-hidden="true" />
									</Show>
									<span>
										{copyState() === "copied"
											? t("translatorWindow.messages.copied")
											: copyState() === "error"
												? t("translatorWindow.messages.copyFailed")
												: t("translatorWindow.controls.copy")}
									</span>
								</Button>
							</div>
						</div>

						<div class="pt-translator-pane__body">
							<Show when={translation.reasoning()}>
								{(reasoning) => (
									<ScrollableReasoning
										text={reasoning()}
										defaultOpen={false}
										streaming={translation.reasoningStreaming()}
									/>
								)}
							</Show>

							<Show when={translation.error()}>
								{(err) => (
									<Alert
										variant="danger"
										size="sm"
										description={err().message}
										actions={
											<Button
												size="xs"
												variant="danger"
												onClick={() => translation.retry()}
											>
												<RotateCcw
													size={12}
													strokeWidth={1.75}
													aria-hidden="true"
												/>
												<span>{t("common.retry")}</span>
											</Button>
										}
									/>
								)}
							</Show>

							<Show when={translation.loading() && !translation.data()}>
								<div class="pt-row">
									<Spinner size="sm" variant="accent" />
									<span class="pt-text-sm pt-muted">
										{t("common.processing")}
									</span>
								</div>
							</Show>

							<Show
								when={translation.data()}
								fallback={
									<Show when={!translation.loading() && !translation.error()}>
										<div class="pt-translator-output pt-translator-output--empty">
											{t("translatorWindow.placeholders.result")}
										</div>
									</Show>
								}
							>
								{(output) => (
									<div class="pt-translator-output">
										<Show
											when={renderMarkdown()}
											fallback={<span>{output()}</span>}
										>
											<MdStyled text={output()} />
										</Show>
									</div>
								)}
							</Show>
						</div>
					</section>
				</div>

				<Show when={historyOpen()}>
					<section
						class="pt-history-drawer"
						aria-label={t("translatorWindow.history.title")}
					>
						<div class="pt-history-drawer__head">
							<span class="pt-history-drawer__title">
								<History size={14} strokeWidth={1.75} aria-hidden="true" />
								<span>{t("translatorWindow.history.title")}</span>
							</span>
							<Button
								size="xs"
								variant="ghost"
								disabled={history().length === 0}
								onClick={() => void handleClearHistory()}
							>
								<Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
								<span>{t("translatorWindow.history.clear")}</span>
							</Button>
						</div>

						<Show
							when={history().length > 0}
							fallback={
								<p class="pt-text-sm pt-muted">
									{t("translatorWindow.history.empty")}
								</p>
							}
						>
							<div class="pt-history-grid">
								<For each={history()} keyed={false}>
									{(item) => {
										const modelLabel = () => {
											const id = item().modelId;
											return id ? (settings.services[id]?.name ?? id) : "";
										};
										const langLabel = () => {
											const code = item().targetLang;
											return code ? getNativeName(code) : "";
										};
										return (
											<button
												type="button"
												class="pt-history-card"
												onClick={() => handleSelectHistory(item())}
											>
												<div class="pt-history-card__meta">
													<span>
														{[modelLabel(), langLabel()]
															.filter(Boolean)
															.join(" · ")}
													</span>
													<span class="pt-tabular">
														{new Date(item().createdAt).toLocaleTimeString([], {
															hour: "2-digit",
															minute: "2-digit",
														})}
													</span>
												</div>
												<div class="pt-history-card__source">{item().text}</div>
												<div class="pt-history-card__target">
													{item().translation}
												</div>
											</button>
										);
									}}
								</For>
							</div>
						</Show>
					</section>
				</Show>
			</main>
		</div>
	);
};

export default () => (
	<SettingsProvider
		fallback={
			<div class="pt-fullscreen-loading">
				<Spinner size="lg" variant="accent" />
			</div>
		}
	>
		<TranslatorApp />
	</SettingsProvider>
);
