import { batch } from "solid-js";
import { createStore, produce, reconcile } from "solid-js/store";
import type { UsageReport } from "~/hooks/usage";
import type {
	ChapterFrameApi,
	ChapterInfo,
	ChapterProgress,
} from "~/utils/epub/chapter-api";
import type { TranslateUsage } from "~/utils/rpc";

export type JobStatus = "idle" | "running" | "paused" | "done";

/** The settings a translation depends on; a change means starting over. */
export interface JobSettings {
	modelId: string;
	srcLang: string;
	dstLang: string;
	mode: "parallel" | "replace";
}

export interface JobConfig extends JobSettings {
	maxBatchSize: number;
	concurrency: number;
	dir: "ltr" | "rtl";
	pricing?: { inputPerM: number; outputPerM: number };
}

export interface JobUsage {
	promptTokens: number;
	completionTokens: number;
	/** USD of the calls whose cost is known. */
	cost: number;
	/** Calls with neither a provider cost nor configured pricing. */
	unpricedCalls: number;
	/** Source characters sent in billed (not cached) calls. */
	billedChars: number;
	cachedParagraphs: number;
}

export interface JobState {
	status: JobStatus;
	settings?: JobSettings;
	/** Chapter being translated. */
	current: number;
	progress: Record<number, ChapterProgress>;
	/** Exported XHTML of finished chapters. */
	results: Record<number, string>;
	usage: JobUsage;
}

/** Loads a chapter into the live frame with the extension's translator. */
export type LoadLiveChapter = (
	index: number,
	callbacks: {
		onProgress: (progress: ChapterProgress) => void;
		onUsage: (report: UsageReport) => void;
	},
) => Promise<ChapterFrameApi>;

const emptyUsage = (): JobUsage => ({
	promptTokens: 0,
	completionTokens: 0,
	cost: 0,
	unpricedCalls: 0,
	billedChars: 0,
	cachedParagraphs: 0,
});

export const callCost = (
	usage: TranslateUsage,
	pricing: JobConfig["pricing"],
): number | undefined => {
	if (usage.cost !== undefined) return usage.cost;
	if (!pricing) return undefined;
	return (
		(usage.promptTokens * pricing.inputPerM +
			usage.completionTokens * pricing.outputPerM) /
		1_000_000
	);
};

const settingsOf = (config: JobConfig): JobSettings => ({
	modelId: config.modelId,
	srcLang: config.srcLang,
	dstLang: config.dstLang,
	mode: config.mode,
});

/**
 * Runs the book through the live chapter frame, one chapter at a time. The
 * frame does the translating; this only decides which paragraphs it gets
 * and when, and collects the exported chapters.
 */
export const createEpubJob = (options: {
	chapters: ChapterInfo[];
	config: () => JobConfig;
	loadLiveChapter: LoadLiveChapter;
}) => {
	const [state, setState] = createStore<JobState>({
		status: "idle",
		current: 0,
		progress: {},
		results: {},
		usage: emptyUsage(),
	});

	/** Bumped on every start, so the loop of an earlier run stops. */
	let generation = 0;
	let api: ChapterFrameApi | undefined;
	let fed = 0;
	let queue: number[] = [];
	let onChapterSettled: (() => void) | undefined;
	let onRunning: (() => void) | undefined;

	const settled = (progress?: ChapterProgress) =>
		!!progress && progress.done + progress.failed >= progress.total;

	/**
	 * Keep about `concurrency` batches in flight: each feed of
	 * `maxBatchSize` paragraphs becomes one batch in the translator.
	 */
	const pump = () => {
		const progress = state.progress[state.current];
		if (state.status !== "running" || !api || !progress) return;
		const config = options.config();
		const ahead = Math.max(1, config.concurrency - 1) * config.maxBatchSize;
		while (
			fed < progress.total &&
			fed - (progress.done + progress.failed) <= ahead
		) {
			fed = api.feed(config.maxBatchSize);
		}
	};

	const recordUsage = (report: UsageReport) => {
		setState(
			"usage",
			produce((usage) => {
				if (report.cached) {
					usage.cachedParagraphs += report.texts.length;
					return;
				}
				if (!report.usage) return;
				usage.promptTokens += report.usage.promptTokens;
				usage.completionTokens += report.usage.completionTokens;
				usage.billedChars += report.texts.reduce((n, t) => n + t.length, 0);
				const cost = callCost(report.usage, options.config().pricing);
				if (cost === undefined) usage.unpricedCalls++;
				else usage.cost += cost;
			}),
		);
	};

	const run = async (gen: number) => {
		while (gen === generation && queue.length > 0) {
			if (state.status !== "running") {
				await new Promise<void>((resolve) => {
					onRunning = resolve;
				});
				continue;
			}
			const index = queue[0];
			const info = options.chapters[index];
			fed = 0;
			batch(() => {
				setState("current", index);
				setState("progress", index, {
					total: info.sections,
					done: 0,
					failed: 0,
					doneChars: 0,
				});
			});
			const chapterDone = new Promise<void>((resolve) => {
				onChapterSettled = resolve;
			});
			api = await options.loadLiveChapter(index, {
				onProgress: (progress) => {
					if (gen !== generation) return;
					setState("progress", index, progress);
					if (settled(progress)) onChapterSettled?.();
					else pump();
				},
				onUsage: (report) => {
					if (gen === generation) recordUsage(report);
				},
			});
			if (gen !== generation) return;
			if (info.sections === 0) onChapterSettled?.();
			pump();
			await chapterDone;
			if (gen !== generation) return;

			const settings = state.settings as JobSettings;
			const config = options.config();
			setState(
				"results",
				index,
				api.exportXhtml({
					mode: settings.mode,
					lang: settings.dstLang,
					dir: config.dir,
				}),
			);
			queue.shift();
		}
		if (gen === generation) setState("status", "done");
	};

	const runChapters = (chapters: number[]) => {
		const gen = ++generation;
		queue = chapters;
		const resolve = onRunning;
		onRunning = undefined;
		batch(() => {
			setState("status", "running");
			setState("settings", settingsOf(options.config()));
		});
		resolve?.();
		void run(gen);
	};

	/** Translate the whole book from the start with the current settings. */
	const start = () => {
		batch(() => {
			setState("progress", reconcile({}));
			setState("results", reconcile({}));
		});
		runChapters(options.chapters.map((_, i) => i));
	};

	const settingsChanged = (): boolean => {
		const settings = state.settings;
		if (!settings) return false;
		const current = settingsOf(options.config());
		return (Object.keys(current) as (keyof JobSettings)[]).some(
			(key) => current[key] !== settings[key],
		);
	};

	return {
		state,
		start,
		settingsChanged,

		/** Stop handing out paragraphs; requests already sent still finish. */
		pause() {
			if (state.status === "running") setState("status", "paused");
		},

		/** Continue, or start over if the settings changed while paused. */
		resume() {
			if (state.status !== "paused") return;
			if (settingsChanged()) {
				start();
				return;
			}
			setState("status", "running");
			const resolve = onRunning;
			onRunning = undefined;
			resolve?.();
			pump();
		},

		/** Translate again the chapters that have failed paragraphs. */
		retryFailed() {
			const failed = Object.entries(state.progress)
				.filter(([, progress]) => progress.failed > 0)
				.map(([index]) => Number(index));
			if (failed.length > 0) runChapters(failed);
		},
	};
};

export type EpubJob = ReturnType<typeof createEpubJob>;
