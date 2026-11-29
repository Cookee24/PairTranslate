import { describe, expect, test } from "bun:test";
import type { ChapterProgress } from "~/utils/epub/chapter-api";
import { createEpubJob, type JobConfig, type LoadLiveChapter } from "./job";

const chapters = [
	{ sections: 6, chars: 60 },
	{ sections: 0, chars: 0 },
	{ sections: 4, chars: 40 },
];

/**
 * A stand-in for the chapter frame: every fed batch is translated after
 * `delay` ms, and each "request" reports usage for the paragraphs it carried.
 */
const fakeFrame = (log: string[], delay = 0) => {
	const load: LoadLiveChapter = async (index, callbacks) => {
		log.push(`load ${index}`);
		const total = chapters[index].sections;
		const progress: ChapterProgress = {
			total,
			done: 0,
			failed: 0,
			doneChars: 0,
		};
		let fed = 0;
		return {
			load: async () => chapters[index],
			feed(count) {
				const from = fed;
				fed = Math.min(total, fed + count);
				const batch = fed - from;
				if (batch > 0) {
					log.push(`feed ${index} ${batch}`);
					setTimeout(() => {
						callbacks.onUsage({
							modelId: "m",
							texts: Array.from({ length: batch }, () => "0123456789"),
							usage: {
								promptTokens: 100,
								completionTokens: 50,
								totalTokens: 150,
								cost: 0.01,
							},
							cached: false,
						});
						progress.done += batch;
						progress.doneChars += batch * 10;
						callbacks.onProgress({ ...progress });
					}, delay);
				}
				return fed;
			},
			exportXhtml: (options) =>
				`chapter ${index} ${options.mode} ${options.lang}`,
		};
	};
	return load;
};

const config = (overrides: Partial<JobConfig> = {}): JobConfig => ({
	modelId: "m",
	srcLang: "auto",
	dstLang: "he",
	mode: "parallel",
	maxBatchSize: 2,
	concurrency: 2,
	dir: "rtl",
	...overrides,
});

const until = async (cond: () => boolean) => {
	for (let i = 0; i < 300 && !cond(); i++) {
		await new Promise((r) => setTimeout(r, 2));
	}
	expect(cond()).toBe(true);
};

describe("createEpubJob", () => {
	test("translates every chapter and exports it with the job's settings", async () => {
		const log: string[] = [];
		const job = createEpubJob({
			chapters,
			config: () => config(),
			loadLiveChapter: fakeFrame(log),
		});
		job.start();
		await until(() => job.state.status === "done");
		expect(job.state.results).toEqual({
			0: "chapter 0 parallel he",
			1: "chapter 1 parallel he",
			2: "chapter 2 parallel he",
		});
		expect(
			log
				.filter((l) => l.startsWith("feed"))
				.every((l) => Number(l.split(" ")[2]) <= 2),
		).toBe(true);
		expect(job.state.usage.billedChars).toBe(100);
		expect(job.state.usage.cost).toBeCloseTo(0.05);
	});

	test("resume with unchanged settings continues", async () => {
		const log: string[] = [];
		const job = createEpubJob({
			chapters,
			config: () => config(),
			loadLiveChapter: fakeFrame(log, 15),
		});
		job.start();
		await until(() => (job.state.progress[0]?.done ?? 0) > 0);
		job.pause();
		await new Promise((r) => setTimeout(r, 20));
		const fedWhilePaused = log.length;
		await new Promise((r) => setTimeout(r, 20));
		expect(log.length).toBe(fedWhilePaused);
		expect(job.state.status).toBe("paused");
		job.resume();
		await until(() => job.state.status === "done");
		expect(log.filter((l) => l === "load 0")).toHaveLength(1);
	});

	test("resume after a settings change starts over from chapter 1", async () => {
		const log: string[] = [];
		let current = config();
		const job = createEpubJob({
			chapters,
			config: () => current,
			loadLiveChapter: fakeFrame(log, 15),
		});
		job.start();
		await until(() => job.state.results[0] !== undefined);
		job.pause();
		current = config({ mode: "replace" });
		expect(job.settingsChanged()).toBe(true);
		job.resume();
		expect(job.state.results[0]).toBeUndefined();
		await until(() => job.state.status === "done");
		expect(job.state.results[0]).toBe("chapter 0 replace he");
		expect(log.filter((l) => l === "load 0")).toHaveLength(2);
		// Usage spent before starting over is kept.
		expect(job.state.usage.billedChars).toBeGreaterThan(100);
	});
});
