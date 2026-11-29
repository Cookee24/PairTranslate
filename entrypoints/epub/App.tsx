import { trackStore } from "@solid-primitives/deep";
import {
	BookOpen,
	Download,
	Pause,
	Play,
	RotateCcw,
	Upload,
} from "lucide-solid";
import {
	createEffect,
	createMemo,
	createSignal,
	on,
	onCleanup,
	Show,
} from "solid-js";
import { unwrap } from "solid-js/store";
import { browser } from "#imports";
import { Button } from "~/components/Button";
import { Loading } from "~/components/Loading";
import { Select, type SelectOption } from "~/components/Select";
import { SettingsRecoveryBanner } from "~/components/SettingsRecoveryBanner";
import { SettingsProvider, useSettings } from "~/hooks/settings";
import { createTheme } from "~/hooks/theme";
import { SUPPORTED_LANGUAGES } from "~/utils/constants";
import { type Book, openBook } from "~/utils/epub/book";
import { type ChapterInfo, chapterFrameApi } from "~/utils/epub/chapter-api";
import { epubOutputName } from "~/utils/epub/filename";
import { t } from "~/utils/i18n";
import { getTextDirection } from "~/utils/language";
import { selectServicesByType } from "~/utils/settings/services";
import { getThemeClass } from "~/utils/theme";
import { createEpubJob, type EpubJob, type JobConfig } from "./job";

interface LoadedBook {
	book: Book;
	chapters: ChapterInfo[];
	/** The original XHTML of each chapter. */
	sources: string[];
	resources: Map<string, string>;
	job: EpubJob;
}

const CHAPTER_PAGE = "/epub-chapter.html";

const formatTokens = (value: number) =>
	new Intl.NumberFormat(undefined, { notation: "compact" }).format(value);

const formatCost = (value: number) => `$${value.toFixed(value < 1 ? 4 : 2)}`;

const label =
	"text-xs font-semibold uppercase tracking-wide text-base-content/70";

const EpubTranslator = () => {
	const settingsCtx = useSettings();
	const settings = settingsCtx.settings;
	const theme = createTheme();
	createEffect(() => {
		document.documentElement.setAttribute(
			"data-theme",
			getThemeClass(theme()) || "",
		);
	});

	const [loaded, setLoaded] = createSignal<LoadedBook>();
	const [opening, setOpening] = createSignal(false);
	const [openError, setOpenError] = createSignal<string>();
	const [dragging, setDragging] = createSignal(false);
	const [selected, setSelected] = createSignal(0);
	const [follow, setFollow] = createSignal(true);

	let scanFrame!: HTMLIFrameElement;
	let originalFrame!: HTMLIFrameElement;
	let liveFrame!: HTMLIFrameElement;
	let viewerFrame!: HTMLIFrameElement;
	const chapterPage = browser.runtime.getURL(CHAPTER_PAGE);

	const modelId = () => settings.translate.inTextTranslateModel ?? "";
	const dstLang = () => settings.translate.targetLang;
	const mode = () => settings.translate.translationMode;

	const modelOptions = createMemo<SelectOption[]>(() => {
		trackStore(settings.services);
		const services = unwrap(settings.services);
		return [
			...Object.entries(selectServicesByType(services, "llm")),
			...Object.entries(selectServicesByType(services, "traditional")),
		].map(([uuid, service]) => ({
			value: uuid,
			label:
				"model" in service && service.model
					? `${service.name} · ${service.model}`
					: service.name,
		}));
	});

	const jobConfig = (): JobConfig => {
		const service = settings.services[modelId()];
		const queue = service?.queue;
		return {
			modelId: modelId(),
			srcLang: settings.translate.sourceLang || "auto",
			dstLang: dstLang(),
			mode: mode(),
			dir: getTextDirection(dstLang()),
			maxBatchSize: queue?.maxBatchSize || settings.queue.maxBatchSize,
			concurrency:
				queue?.requestConcurrency || settings.queue.requestConcurrency,
			pricing:
				service?.type === "llm" && service.pricing
					? { ...service.pricing }
					: undefined,
		};
	};

	const chapterTitle = (book: Book, index: number) =>
		`${book.title} — ${
			book.chapters[index].isNav
				? t("epubTranslator.contents")
				: `${t("epubTranslator.chapter")} ${index + 1}`
		}`;

	const openFile = async (file: File) => {
		setOpening(true);
		setOpenError(undefined);
		try {
			const book = await openBook(
				new Uint8Array(await file.arrayBuffer()),
				file.name,
			);
			const resources = await book.resourceUrls();
			const sources = await Promise.all(
				book.chapters.map((chapter) => book.readChapter(chapter)),
			);
			// Count each chapter's paragraphs with the extension's own parser,
			// for the progress bar and the cost projection.
			const scan = await chapterFrameApi(scanFrame);
			const chapters: ChapterInfo[] = [];
			for (const chapter of book.chapters) {
				chapters.push(
					await scan.load({
						xhtml: sources[chapter.index],
						href: chapter.href,
						title: book.title,
						resources,
						purpose: "count",
					}),
				);
			}
			await scan.load({
				xhtml: "<html><body></body></html>",
				href: "",
				title: "",
				resources,
				purpose: "show",
			});

			const job = createEpubJob({
				chapters,
				config: jobConfig,
				loadLiveChapter: async (index, callbacks) => {
					const api = await chapterFrameApi(liveFrame);
					await api.load({
						xhtml: sources[index],
						href: book.chapters[index].href,
						title: chapterTitle(book, index),
						resources,
						purpose: "translate",
						...callbacks,
					});
					return api;
				},
			});

			const previous = loaded();
			if (previous) {
				for (const url of previous.resources.values()) URL.revokeObjectURL(url);
			}
			setSelected(0);
			setFollow(true);
			setLoaded({ book, chapters, sources, resources, job });
		} catch (error) {
			setOpenError(error instanceof Error ? error.message : String(error));
		} finally {
			setOpening(false);
		}
	};

	const status = () => loaded()?.job.state.status ?? "idle";
	const busy = () => status() === "running" || status() === "paused";

	const totals = createMemo(() => {
		const current = loaded();
		const sum = { total: 0, done: 0, failed: 0, chars: 0, doneChars: 0 };
		if (!current) return sum;
		for (const chapter of current.chapters) {
			sum.total += chapter.sections;
			sum.chars += chapter.chars;
		}
		for (const progress of Object.values(current.job.state.progress)) {
			sum.done += progress.done;
			sum.failed += progress.failed;
			sum.doneChars += progress.doneChars;
		}
		return sum;
	});

	/** Linear projection from the billed calls so far to the rest of the book. */
	const projection = createMemo(() => {
		const usage = loaded()?.job.state.usage;
		if (!usage || usage.billedChars === 0) return undefined;
		const scale =
			Math.max(0, totals().chars - totals().doneChars) / usage.billedChars;
		const tokens = usage.promptTokens + usage.completionTokens;
		return { tokens: tokens * (1 + scale), cost: usage.cost * (1 + scale) };
	});

	createEffect(() => {
		const job = loaded()?.job;
		if (job && follow() && job.state.status !== "idle") {
			setSelected(job.state.current);
		}
	});

	/** The live frame is shown while it holds the selected chapter. */
	const showLive = () => {
		const job = loaded()?.job;
		return (
			!!job &&
			busy() &&
			selected() === job.state.current &&
			job.state.results[selected()] === undefined
		);
	};

	// Original pane, and the translated pane when it isn't the live frame.
	createEffect(
		on([loaded, selected], async ([current, index]) => {
			if (!current) return;
			const chapter = current.book.chapters[index];
			const api = await chapterFrameApi(originalFrame);
			await api.load({
				xhtml: current.sources[index],
				href: chapter.href,
				title: chapterTitle(current.book, index),
				resources: current.resources,
				purpose: "show",
			});
		}),
	);
	createEffect(
		on(
			[loaded, selected, () => loaded()?.job.state.results[selected()]],
			async ([current, index, result]) => {
				if (!current) return;
				const chapter = current.book.chapters[index];
				const api = await chapterFrameApi(viewerFrame);
				await api.load({
					xhtml: result ?? current.sources[index],
					href: chapter.href,
					title: chapterTitle(current.book, index),
					resources: current.resources,
					purpose: "show",
				});
			},
		),
	);

	const handleBeforeUnload = (event: BeforeUnloadEvent) => {
		if (busy()) event.preventDefault();
	};
	window.addEventListener("beforeunload", handleBeforeUnload);
	onCleanup(() =>
		window.removeEventListener("beforeunload", handleBeforeUnload),
	);

	const download = async () => {
		const current = loaded();
		const jobSettings = current?.job.state.settings;
		if (!current || !jobSettings) return;
		for (const chapter of current.book.chapters) {
			const result = current.job.state.results[chapter.index];
			if (result) await current.book.writeChapter(chapter, result);
		}
		const lang =
			jobSettings.mode === "replace"
				? jobSettings.dstLang
				: current.book.language;
		if (lang) await current.book.setLanguage(lang);
		const url = URL.createObjectURL(await current.book.toBlob());
		const link = document.createElement("a");
		link.href = url;
		link.download = epubOutputName(current.book.fileName, jobSettings.dstLang);
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 10_000);
	};

	const chapterOptions = createMemo<SelectOption[]>(() => {
		const current = loaded();
		if (!current) return [];
		return current.book.chapters.map((chapter) => {
			const heading = new DOMParser()
				.parseFromString(current.sources[chapter.index], "text/html")
				.querySelector("h1, h2, h3, title")
				?.textContent?.trim();
			const name = chapter.isNav
				? t("epubTranslator.contents")
				: heading || chapter.href.split("/").pop() || "";
			return {
				value: chapter.index,
				label: `${chapter.index + 1}. ${name.slice(0, 60)}`,
			};
		});
	});

	return (
		<div class="min-h-screen bg-base-200">
			<div class="mx-auto flex max-w-[1600px] flex-col gap-4 p-4 pb-8">
				<SettingsRecoveryBanner />
				<header class="flex flex-wrap items-center justify-between gap-3 rounded-box bg-base-100/80 px-4 py-3">
					<div class="flex items-center gap-2 text-lg font-semibold">
						<BookOpen size={18} />
						{t("epubTranslator.title")}
					</div>
					<Show when={loaded()}>
						{(current) => (
							<div class="text-sm text-base-content/70">
								<span class="font-semibold text-base-content">
									{current().book.title}
								</span>
								{` · ${current().book.fileName} · `}
								{t("epubTranslator.summary", [
									String(current().book.chapterCount),
									String(totals().total),
								])}
							</div>
						)}
					</Show>
				</header>

				<label
					class="flex cursor-pointer items-center justify-center gap-3 rounded-box border-2 border-dashed border-base-300 bg-base-100 p-6 text-base-content/70 transition hover:border-primary"
					classList={{ "border-primary bg-primary/5": dragging() }}
					onDragOver={(event) => {
						event.preventDefault();
						setDragging(true);
					}}
					onDragLeave={() => setDragging(false)}
					onDrop={(event) => {
						event.preventDefault();
						setDragging(false);
						const file = event.dataTransfer?.files[0];
						if (file && !busy() && !opening()) void openFile(file);
					}}
				>
					<Show when={opening()} fallback={<Upload size={18} />}>
						<Loading size="sm" />
					</Show>
					{opening()
						? t("epubTranslator.analyzing")
						: loaded()
							? t("epubTranslator.chooseAnother")
							: t("epubTranslator.choose")}
					<input
						type="file"
						accept=".epub,application/epub+zip"
						class="hidden"
						disabled={busy() || opening()}
						onChange={(event) => {
							const file = event.currentTarget.files?.[0];
							if (file) void openFile(file);
							event.currentTarget.value = "";
						}}
					/>
				</label>
				<Show when={openError()}>
					{(message) => (
						<div class="alert alert-error">
							{t("epubTranslator.loadFailed", [message()])}
						</div>
					)}
				</Show>

				<Show when={loaded()}>
					{(current) => {
						const job = () => current().job;
						const usage = () => job().state.usage;
						return (
							<div class="grid gap-4 lg:grid-cols-[2fr_1fr]">
								<div class="flex flex-col gap-4 rounded-box bg-base-100 p-4">
									<div class="grid gap-3 md:grid-cols-3">
										<label class="flex flex-col gap-1">
											<span class={label}>
												{t("settings.translation.targetLanguage")}
											</span>
											<Select
												size="sm"
												class="w-full"
												disabled={status() === "running"}
												options={SUPPORTED_LANGUAGES.map((lang) => ({
													value: lang.code,
													label: lang.nativeName,
												}))}
												value={dstLang()}
												onChange={(e) =>
													settingsCtx.setSettings(
														"translate",
														"targetLang",
														e.currentTarget.value,
													)
												}
											/>
										</label>
										<label class="flex flex-col gap-1">
											<span class={label}>{t("epubTranslator.model")}</span>
											<Select
												size="sm"
												class="w-full"
												disabled={status() === "running"}
												options={modelOptions()}
												value={modelId()}
												placeholder={t("settings.translation.noModel")}
												onChange={(e) =>
													settingsCtx.setSettings(
														"translate",
														"inTextTranslateModel",
														e.currentTarget.value,
													)
												}
											/>
										</label>
										<label class="flex flex-col gap-1">
											<span class={label}>{t("epubTranslator.mode")}</span>
											<Select
												size="sm"
												class="w-full"
												disabled={status() === "running"}
												options={[
													{
														value: "parallel",
														label: t("settings.translation.modeParallel"),
													},
													{
														value: "replace",
														label: t("settings.translation.modeReplace"),
													},
												]}
												value={mode()}
												onChange={(e) =>
													settingsCtx.setSettings(
														"translate",
														"translationMode",
														e.currentTarget.value as JobConfig["mode"],
													)
												}
											/>
										</label>
									</div>
									<Show when={status() === "running"}>
										<span class="text-xs text-base-content/60">
											{t("epubTranslator.settingsLocked")}
										</span>
									</Show>
									<Show when={status() === "paused" && job().settingsChanged()}>
										<span class="text-xs text-warning">
											{t("epubTranslator.startOverNote")}
										</span>
									</Show>

									<div class="flex flex-wrap items-center gap-2">
										<Show when={status() === "idle"}>
											<Button
												variant="primary"
												size="sm"
												disabled={!modelId() || totals().total === 0}
												on:click={() => job().start()}
											>
												<Play size={16} />
												{t("epubTranslator.start")}
											</Button>
										</Show>
										<Show when={status() === "running"}>
											<Button
												variant="warning"
												size="sm"
												on:click={() => job().pause()}
											>
												<Pause size={16} />
												{t("epubTranslator.pause")}
											</Button>
											<Loading size="sm" />
										</Show>
										<Show when={status() === "paused"}>
											<Button
												variant="primary"
												size="sm"
												disabled={!modelId()}
												on:click={() => job().resume()}
											>
												<Play size={16} />
												{t("epubTranslator.resume")}
											</Button>
										</Show>
										<Show when={status() === "done"}>
											<Button
												variant="primary"
												size="sm"
												on:click={() => void download()}
											>
												<Download size={16} />
												{t("epubTranslator.download")}
											</Button>
											<Show when={totals().failed > 0}>
												<Button size="sm" on:click={() => job().retryFailed()}>
													<RotateCcw size={16} />
													{t("epubTranslator.retryFailed")}
												</Button>
											</Show>
										</Show>
										<Show when={status() === "paused" || status() === "done"}>
											<Button
												variant="ghost"
												size="sm"
												on:click={() => job().start()}
											>
												<RotateCcw size={16} />
												{t("epubTranslator.restart")}
											</Button>
										</Show>
									</div>

									<div class="flex flex-col gap-1">
										<progress
											class="progress progress-primary w-full"
											value={totals().done + totals().failed}
											max={Math.max(1, totals().total)}
										/>
										<div class="flex flex-wrap justify-between gap-2 text-xs text-base-content/70">
											<span>
												{t("epubTranslator.progress", [
													String(totals().done + totals().failed),
													String(totals().total),
												])}
												<Show when={totals().failed > 0}>
													{" · "}
													<span class="text-error">
														{t("epubTranslator.failedCount", [
															String(totals().failed),
														])}
													</span>
												</Show>
											</span>
											<Show when={status() !== "idle"}>
												<span>
													{t("epubTranslator.chapterProgress", [
														String(job().state.current + 1),
														String(current().book.chapters.length),
													])}
												</span>
											</Show>
										</div>
									</div>
									<Show when={status() === "paused"}>
										<span class="text-xs text-base-content/60">
											{t("epubTranslator.pausing")}
										</span>
									</Show>
									<Show when={status() === "done"}>
										<div
											class="alert text-sm"
											classList={{
												"alert-success": totals().failed === 0,
												"alert-warning": totals().failed > 0,
											}}
										>
											{totals().failed > 0
												? t("epubTranslator.finishedWithFailures", [
														String(totals().failed),
													])
												: t("epubTranslator.finished")}
										</div>
									</Show>
								</div>

								<div class="flex flex-col gap-2 rounded-box bg-base-100 p-4 text-sm">
									<div class={label}>{t("epubTranslator.usage.title")}</div>
									<div class="grid grid-cols-2 gap-x-4 gap-y-1">
										<span>{t("epubTranslator.usage.input")}</span>
										<span class="text-right font-mono">
											{formatTokens(usage().promptTokens)}
										</span>
										<span>{t("epubTranslator.usage.output")}</span>
										<span class="text-right font-mono">
											{formatTokens(usage().completionTokens)}
										</span>
										<span>{t("epubTranslator.usage.cost")}</span>
										<span class="text-right font-mono">
											{usage().cost > 0 || usage().unpricedCalls === 0
												? formatCost(usage().cost)
												: "—"}
										</span>
										<span>{t("epubTranslator.usage.cached")}</span>
										<span class="text-right font-mono">
											{usage().cachedParagraphs}
										</span>
									</div>
									<Show when={projection()}>
										{(projected) => (
											<div class="mt-1 border-t border-base-200 pt-2">
												<div class="text-xs text-base-content/70">
													{t("epubTranslator.usage.projected")}
												</div>
												<div class="font-mono">
													~{formatTokens(projected().tokens)}
													<Show when={usage().cost > 0}>
														{" · "}~{formatCost(projected().cost)}
													</Show>
												</div>
											</div>
										)}
									</Show>
									<Show when={usage().unpricedCalls > 0}>
										<div class="text-xs text-base-content/60">
											{usage().cost > 0
												? t("epubTranslator.usage.partialCost")
												: t("epubTranslator.usage.costUnknown")}
										</div>
									</Show>
								</div>

								<div class="flex flex-wrap items-center gap-3 lg:col-span-2">
									<span class={label}>{t("epubTranslator.chapter")}</span>
									<Select
										size="sm"
										class="max-w-md"
										options={chapterOptions()}
										value={selected()}
										onChange={(event) => {
											setFollow(false);
											setSelected(Number(event.currentTarget.value));
										}}
									/>
									<label class="flex items-center gap-2 text-sm">
										<input
											type="checkbox"
											class="checkbox checkbox-sm"
											checked={follow()}
											onChange={(event) =>
												setFollow(event.currentTarget.checked)
											}
										/>
										{t("epubTranslator.follow")}
									</label>
								</div>
							</div>
						);
					}}
				</Show>

				{/* The frames stay mounted so the live one keeps translating. */}
				<div
					class="grid gap-4 lg:grid-cols-2"
					classList={{ hidden: !loaded() }}
				>
					<div class="flex flex-col rounded-box bg-base-100">
						<div class={`px-4 py-2 ${label}`}>
							{t("epubTranslator.original")}
						</div>
						<iframe
							ref={originalFrame}
							src={chapterPage}
							title={t("epubTranslator.original")}
							class="h-[70vh] w-full rounded-b-box bg-white"
						/>
					</div>
					<div class="flex flex-col rounded-box bg-base-100">
						<div class={`flex justify-between px-4 py-2 ${label}`}>
							<span>{t("epubTranslator.translated")}</span>
							<Show
								when={
									!showLive() &&
									loaded()?.job.state.results[selected()] === undefined
								}
							>
								<span class="normal-case">
									{t("epubTranslator.notTranslatedYet")}
								</span>
							</Show>
						</div>
						<div class="relative h-[70vh]">
							{/* Stacked rather than hidden: a hidden frame may not get
							    the animation frames the translator waits for. */}
							<iframe
								ref={liveFrame}
								src={chapterPage}
								title={t("epubTranslator.translated")}
								class="absolute inset-0 h-full w-full rounded-b-box bg-white"
								classList={{ "z-10": showLive() }}
							/>
							<iframe
								ref={viewerFrame}
								src={chapterPage}
								title={t("epubTranslator.translated")}
								class="absolute inset-0 h-full w-full rounded-b-box bg-white"
								classList={{ "z-10": !showLive() }}
							/>
						</div>
					</div>
				</div>
				<iframe
					ref={scanFrame}
					src={chapterPage}
					title="scan"
					aria-hidden="true"
					tabindex={-1}
					class="pointer-events-none fixed top-0 -left-[10000px] h-[600px] w-[800px]"
				/>
			</div>
		</div>
	);
};

// `SettingsProvider` renders its children only once settings have loaded.
// Its `loading()` also turns true during every save, so gating on it would
// unmount the page (and the translation) whenever a setting changes.
export default () => (
	<SettingsProvider>
		<EpubTranslator />
	</SettingsProvider>
);
