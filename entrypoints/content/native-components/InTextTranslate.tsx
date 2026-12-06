import { CircleX, Languages } from "@lucide/solid";
import {
	createEffect,
	createMemo,
	createSignal,
	For,
	Match,
	onCleanup,
	Show,
	Switch,
} from "solid-js";
import { Md } from "~/components/MD/Md";
import { TranslateNodePortal } from "~/components/MPortal";
import { usePageStyles } from "~/components/Style";
import { onElementEvent } from "~/hooks/interactions";
import { useSettings } from "~/hooks/settings";
import { createIdleDebounce } from "~/hooks/throttle";
import {
	type BatchTranslationEntry,
	createBatchTranslation,
} from "~/hooks/translation";
import { useWebsiteRule } from "~/hooks/website-rule";
import {
	DATA_TRANSLATION_ICON,
	DATA_TRANSLATION_TEXT,
} from "~/utils/constants";
import { copyToClipboard } from "~/utils/copy";
import { t } from "~/utils/i18n";
import {
	getMarkdownWithUrlsFromSection,
	restoreMarkdownUrls,
} from "~/utils/markdown";
import { getPageContext } from "~/utils/page-context";
import type { DOMSection } from "~/utils/parser/types";
import { estimateTokens } from "~/utils/token-estimate";
import InTextTooltip from "../components/InTextTooltip";
import type { Position } from "../types";
import { NativeLoading } from "./Loading";

interface BatchChunk {
	sections: DOMSection[];
	texts: string[];
	urls: string[][];
}

interface TooltipPayload {
	text?: string;
	error?: string;
	isDone?: boolean;
	onRetry: () => void;
	onDelete: () => void;
}

interface TooltipState extends TooltipPayload {
	section: DOMSection;
	pos: Position;
}

const TAP_MOVE_THRESHOLD = 12;
const TOUCH_COMPAT_GUARD_MS = 450;
const HOVER_HIDE_DELAY_MS = 180;

const onTapEvent = (
	handler: (el: Element, event: TouchEvent) => void,
): Array<(el: Element) => void> => {
	let startPos: { x: number; y: number } | undefined;

	return [
		onElementEvent(
			"touchstart",
			(e) => {
				if (e.touches.length === 1 && e.touches[0]) {
					startPos = {
						x: e.touches[0].clientX,
						y: e.touches[0].clientY,
					};
				} else {
					startPos = undefined;
				}
			},
			{ passive: true },
		),
		onElementEvent("touchend", (e) => {
			const origin = startPos;
			startPos = undefined;
			if (!origin || e.changedTouches.length !== 1 || !e.changedTouches[0]) {
				return;
			}
			const touch = e.changedTouches[0];
			const dist = Math.hypot(
				touch.clientX - origin.x,
				touch.clientY - origin.y,
			);
			if (dist <= TAP_MOVE_THRESHOLD) {
				handler(e.currentTarget as Element, e);
			}
		}),
		onElementEvent(
			"touchcancel",
			() => {
				startPos = undefined;
			},
			{ passive: true },
		),
	];
};

const TranslatedItem = (props: {
	section: DOMSection;
	entry: BatchTranslationEntry | undefined;
	urls: string[];
	hideOriginal: boolean;
	iconVisible: boolean;
	onRetry: () => void;
	onDelete: () => void;
	onTextEnter: (
		section: DOMSection,
		textEl: Element,
		iconEl: Element | undefined,
	) => void;
	onTextLeave: (section: DOMSection) => void;
	onTextTouch: (
		section: DOMSection,
		textEl: Element,
		iconEl: Element | undefined,
	) => void;
	onIconEnter: (
		section: DOMSection,
		iconEl: Element,
		data: TooltipPayload,
	) => void;
	onIconLeave: (section: DOMSection) => void;
	onIconTouch: (
		section: DOMSection,
		iconEl: Element,
		data: TooltipPayload,
	) => void;
	onIconActivate: (
		section: DOMSection,
		iconEl: Element,
		data: TooltipPayload,
	) => void;
}) => {
	let iconEl: Element | undefined;

	const restoredText = createMemo(() => {
		const raw = props.entry?.text;
		return raw ? restoreMarkdownUrls(raw, props.urls) : raw;
	});

	const buildPayload = (isDone: boolean): TooltipPayload => {
		const entry = props.entry;
		return {
			text: restoredText(),
			error: entry?.error?.message,
			isDone,
			onRetry: props.onRetry,
			onDelete: props.onDelete,
		};
	};

	const onTextEnter = onElementEvent("mouseenter", (e) => {
		props.onTextEnter(props.section, e.currentTarget as Element, iconEl);
	});
	const onTextLeave = onElementEvent("mouseleave", () => {
		props.onTextLeave(props.section);
	});
	const onTextTap = onTapEvent((el) => {
		props.onTextTouch(props.section, el, iconEl);
	});

	const onDoneIconEnter = onElementEvent("mouseenter", (e) => {
		if (!props.iconVisible) return;
		props.onIconEnter(
			props.section,
			e.currentTarget as Element,
			buildPayload(true),
		);
	});
	const onDoneIconLeave = onElementEvent("mouseleave", () => {
		props.onIconLeave(props.section);
	});
	const onDoneIconTap = onTapEvent((el, e) => {
		if (!props.iconVisible) return;
		e.preventDefault();
		e.stopPropagation();
		props.onIconTouch(props.section, el, buildPayload(true));
	});

	const onErrorIconEnter = onElementEvent("mouseenter", (e) => {
		props.onIconEnter(
			props.section,
			e.currentTarget as Element,
			buildPayload(false),
		);
	});
	const onErrorIconLeave = onElementEvent("mouseleave", () => {
		props.onIconLeave(props.section);
	});
	const onErrorIconTap = onTapEvent((el, e) => {
		e.preventDefault();
		e.stopPropagation();
		props.onIconTouch(props.section, el, buildPayload(false));
	});

	return (
		<TranslateNodePortal
			section={props.section}
			hideOriginal={props.hideOriginal}
		>
			<Show when={!props.hideOriginal}> </Show>
			<Switch fallback={<NativeLoading />}>
				<Match when={props.entry?.status === "error" ? props.entry : undefined}>
					{(errEntry) => (
						<button
							type="button"
							ref={[onErrorIconEnter, onErrorIconLeave, ...onErrorIconTap]}
							title={errEntry().error?.message}
							aria-label={errEntry().error?.message ?? "Translation error"}
							onClick={() => props.onRetry()}
							style={{
								display: "inline-flex",
								"align-items": "center",
								gap: "3px",
								color: "#b9382c",
								background: "transparent",
								border: "0",
								padding: "0 2px",
								cursor: "pointer",
								"vertical-align": "middle",
							}}
						>
							<CircleX size={14} strokeWidth={1.75} aria-hidden="true" />
						</button>
					)}
				</Match>
				<Match when={props.entry?.status === "done" ? props.entry : undefined}>
					{() => (
						<>
							<span
								ref={[onTextEnter, onTextLeave, ...onTextTap]}
								{...{ [DATA_TRANSLATION_TEXT]: "" }}
							>
								{(restoredText()?.length || 0) > 8 && <br />}
								<Md text={restoredText() ?? ""} />
							</span>
							<button
								type="button"
								ref={[
									(el) => {
										iconEl = el;
									},
									onDoneIconEnter,
									onDoneIconLeave,
									...onDoneIconTap,
								]}
								tabindex={props.iconVisible ? 0 : -1}
								aria-label={t("actions.translationActions")}
								{...{ [DATA_TRANSLATION_ICON]: "" }}
								data-visible={props.iconVisible ? "" : undefined}
								onClick={(e) => {
									if (!props.iconVisible) return;
									props.onIconActivate(
										props.section,
										e.currentTarget,
										buildPayload(true),
									);
								}}
							>
								<Languages size={14} strokeWidth={1.75} aria-hidden="true" />
							</button>
						</>
					)}
				</Match>
			</Switch>
		</TranslateNodePortal>
	);
};

const BatchChunkView = (props: {
	chunk: BatchChunk;
	activeSet: Set<DOMSection>;
	hideOriginal: boolean;
	revealedSection: DOMSection | null;
	modelId: () => string | undefined;
	srcLang: () => string;
	dstLang: () => string;
	onDeleteSection: (section: DOMSection) => void;
	onTextEnter: (
		section: DOMSection,
		textEl: Element,
		iconEl: Element | undefined,
	) => void;
	onTextLeave: (section: DOMSection) => void;
	onTextTouch: (
		section: DOMSection,
		textEl: Element,
		iconEl: Element | undefined,
	) => void;
	onIconEnter: (
		section: DOMSection,
		iconEl: Element,
		data: TooltipPayload,
	) => void;
	onIconLeave: (section: DOMSection) => void;
	onIconTouch: (
		section: DOMSection,
		iconEl: Element,
		data: TooltipPayload,
	) => void;
	onIconActivate: (
		section: DOMSection,
		iconEl: Element,
		data: TooltipPayload,
	) => void;
}) => {
	const { entries, retry } = createBatchTranslation(() => props.chunk.texts, {
		promptId: "batchTranslate",
		modelId: props.modelId,
		srcLang: props.srcLang,
		dstLang: props.dstLang,
		ctx: () => ({ page: getPageContext() }),
	});

	return (
		<For each={props.chunk.sections}>
			{(section, index) => (
				<Show when={props.activeSet.has(section)}>
					<TranslatedItem
						section={section}
						entry={entries[index()]}
						urls={props.chunk.urls[index()] ?? []}
						hideOriginal={props.hideOriginal}
						iconVisible={props.revealedSection === section}
						onRetry={() => retry(index())}
						onDelete={() => props.onDeleteSection(section)}
						onTextEnter={props.onTextEnter}
						onTextLeave={props.onTextLeave}
						onTextTouch={props.onTextTouch}
						onIconEnter={props.onIconEnter}
						onIconLeave={props.onIconLeave}
						onIconTouch={props.onIconTouch}
						onIconActivate={props.onIconActivate}
					/>
				</Show>
			)}
		</For>
	);
};

export interface BatchInTextTranslationProps {
	sections: DOMSection[];
	onDelete?: (section: DOMSection) => void;
}

export const BatchInTextTranslation = (props: BatchInTextTranslationProps) => {
	const { settings } = useSettings();
	const websiteRule = useWebsiteRule();
	usePageStyles(() => props.sections.length > 0);

	const modelId = createMemo(() => {
		const ruleModel = websiteRule.inTextTranslateModel;
		if (ruleModel && settings.services[ruleModel]) {
			return ruleModel;
		}
		return settings.translate.inTextTranslateModel;
	});
	const srcLang = createMemo(
		() => websiteRule.sourceLang ?? settings.translate.sourceLang,
	);
	const dstLang = createMemo(
		() => websiteRule.targetLang ?? settings.translate.targetLang,
	);
	const hideOriginal = createMemo(
		() =>
			(websiteRule.translateMode ?? settings.translate.translationMode) ===
			"replace",
	);

	const effectiveQueueLimits = createMemo(() => {
		const id = modelId();
		const svcQueue = id ? settings.services[id]?.queue : undefined;
		return {
			maxBatchSize: svcQueue?.maxBatchSize ?? settings.queue.maxBatchSize,
			maxTokensPerBatch:
				svcQueue?.maxTokensPerBatch ?? settings.queue.maxTokensPerBatch,
		};
	});

	const [chunks, setChunks] = createSignal<BatchChunk[]>([]);
	const committedSections = new Set<DOMSection>();
	const activeSet = createMemo(() => new Set(props.sections));

	const [revealedSection, setRevealedSection] = createSignal<DOMSection | null>(
		null,
	);
	const [tooltipState, setTooltipState] = createSignal<TooltipState | null>(
		null,
	);

	let tooltipEl: HTMLDivElement | undefined;
	let activeTextEl: Element | null = null;
	let activeIconEl: Element | null = null;
	let hoveredTextSection: DOMSection | null = null;
	let hoveredIconSection: DOMSection | null = null;
	let tooltipHovered = false;
	let touchRevealed = false;
	let lastTouchTime = 0;
	let iconHideTimer: ReturnType<typeof setTimeout> | undefined;
	let tooltipHideTimer: ReturnType<typeof setTimeout> | undefined;

	const clearIconHideTimer = () => {
		if (iconHideTimer !== undefined) {
			clearTimeout(iconHideTimer);
			iconHideTimer = undefined;
		}
	};

	const clearTooltipHideTimer = () => {
		if (tooltipHideTimer !== undefined) {
			clearTimeout(tooltipHideTimer);
			tooltipHideTimer = undefined;
		}
	};

	const clearAllTimers = () => {
		clearIconHideTimer();
		clearTooltipHideTimer();
	};

	onCleanup(clearAllTimers);

	const dismissAll = () => {
		clearAllTimers();
		touchRevealed = false;
		hoveredTextSection = null;
		hoveredIconSection = null;
		tooltipHovered = false;
		activeTextEl = null;
		activeIconEl = null;
		setTooltipState(null);
		setRevealedSection(null);
	};

	const flushPendingSections = (incoming: DOMSection[]) => {
		const unbatched: DOMSection[] = [];
		for (const section of incoming) {
			if (!committedSections.has(section)) {
				unbatched.push(section);
			}
		}
		if (unbatched.length === 0) return;

		const { maxBatchSize, maxTokensPerBatch } = effectiveQueueLimits();
		const nextChunks: BatchChunk[] = [];
		let curSections: DOMSection[] = [];
		let curTexts: string[] = [];
		let curUrls: string[][] = [];
		let curTokens = 0;

		for (const section of unbatched) {
			committedSections.add(section);
			const { text, urls } = getMarkdownWithUrlsFromSection(section);
			const tokens = estimateTokens(text);

			const wouldOverflowCount = curSections.length >= maxBatchSize;
			const wouldOverflowTokens =
				curSections.length > 0 && curTokens + tokens > maxTokensPerBatch;

			if (wouldOverflowCount || wouldOverflowTokens) {
				nextChunks.push({
					sections: curSections,
					texts: curTexts,
					urls: curUrls,
				});
				curSections = [];
				curTexts = [];
				curUrls = [];
				curTokens = 0;
			}

			curSections.push(section);
			curTexts.push(text);
			curUrls.push(urls);
			curTokens += tokens;
		}

		if (curSections.length > 0) {
			nextChunks.push({
				sections: curSections,
				texts: curTexts,
				urls: curUrls,
			});
		}

		setChunks((prev) => [...prev, ...nextChunks]);
	};

	createEffect(
		() => props.sections,
		(list) => {
			if (list.length === 0) {
				committedSections.clear();
				setChunks([]);
				dismissAll();
				return;
			}
			const cancel = createIdleDebounce(() => flushPendingSections(list), 120);
			return cancel;
		},
	);

	createEffect(
		() => revealedSection() !== null || tooltipState() !== null,
		(active) => {
			if (!active) return;
			const onOutsidePointer = (event: MouseEvent | TouchEvent) => {
				if (event.type === "touchstart") {
					lastTouchTime = Date.now();
				}
				const path = event.composedPath();
				if (
					(tooltipEl && path.includes(tooltipEl)) ||
					(activeIconEl && path.includes(activeIconEl)) ||
					(activeTextEl && path.includes(activeTextEl))
				) {
					return;
				}
				dismissAll();
			};
			document.addEventListener("touchstart", onOutsidePointer, {
				passive: true,
			});
			document.addEventListener("mousedown", onOutsidePointer, {
				passive: true,
			});
			return () => {
				document.removeEventListener("touchstart", onOutsidePointer);
				document.removeEventListener("mousedown", onOutsidePointer);
			};
		},
	);

	const showTooltip = (
		el: Element,
		section: DOMSection,
		data: TooltipPayload,
	) => {
		const rect = el.getBoundingClientRect();
		setTooltipState({
			...data,
			section,
			pos: {
				x: rect.left + rect.width / 2,
				y: rect.top,
			},
		});
	};

	const scheduleIconHide = () => {
		clearIconHideTimer();
		iconHideTimer = setTimeout(() => {
			if (touchRevealed) return;
			const sec = revealedSection();
			if (
				sec &&
				hoveredTextSection !== sec &&
				hoveredIconSection !== sec &&
				!(tooltipHovered && tooltipState()?.section === sec)
			) {
				setRevealedSection(null);
			}
		}, HOVER_HIDE_DELAY_MS);
	};

	const scheduleTooltipHide = () => {
		clearTooltipHideTimer();
		tooltipHideTimer = setTimeout(() => {
			if (touchRevealed) return;
			const current = tooltipState();
			if (
				current &&
				!tooltipHovered &&
				hoveredIconSection !== current.section
			) {
				setTooltipState(null);
				scheduleIconHide();
			}
		}, HOVER_HIDE_DELAY_MS);
	};

	const handleTextEnter = (
		section: DOMSection,
		textEl: Element,
		iconEl: Element | undefined,
	) => {
		if (Date.now() - lastTouchTime < TOUCH_COMPAT_GUARD_MS) return;
		clearIconHideTimer();
		touchRevealed = false;
		hoveredTextSection = section;
		activeTextEl = textEl;
		activeIconEl = iconEl ?? null;
		setRevealedSection(section);
		const currentTooltip = tooltipState();
		if (currentTooltip && currentTooltip.section !== section) {
			scheduleTooltipHide();
		}
	};

	const handleTextLeave = (section: DOMSection) => {
		if (hoveredTextSection === section) {
			hoveredTextSection = null;
		}
		if (!touchRevealed) {
			scheduleIconHide();
		}
	};

	const handleTextTouch = (
		section: DOMSection,
		textEl: Element,
		iconEl: Element | undefined,
	) => {
		lastTouchTime = Date.now();
		clearAllTimers();
		touchRevealed = true;
		hoveredTextSection = null;
		hoveredIconSection = null;
		tooltipHovered = false;
		activeTextEl = textEl;
		activeIconEl = iconEl ?? null;
		setRevealedSection(section);
		setTooltipState(null);
	};

	const handleIconEnter = (
		section: DOMSection,
		iconEl: Element,
		data: TooltipPayload,
	) => {
		if (Date.now() - lastTouchTime < TOUCH_COMPAT_GUARD_MS) return;
		clearAllTimers();
		touchRevealed = false;
		hoveredIconSection = section;
		activeIconEl = iconEl;
		if (data.isDone) {
			setRevealedSection(section);
		}
		showTooltip(iconEl, section, data);
	};

	const handleIconLeave = (section: DOMSection) => {
		if (hoveredIconSection === section) {
			hoveredIconSection = null;
		}
		if (!touchRevealed) {
			scheduleTooltipHide();
			scheduleIconHide();
		}
	};

	const handleIconTouch = (
		section: DOMSection,
		iconEl: Element,
		data: TooltipPayload,
	) => {
		lastTouchTime = Date.now();
		clearAllTimers();
		touchRevealed = true;
		activeIconEl = iconEl;
		if (data.isDone) {
			setRevealedSection(section);
		}
		showTooltip(iconEl, section, data);
	};

	const handleIconActivate = (
		section: DOMSection,
		iconEl: Element,
		data: TooltipPayload,
	) => {
		if (Date.now() - lastTouchTime < TOUCH_COMPAT_GUARD_MS) return;
		clearAllTimers();
		activeIconEl = iconEl;
		if (data.isDone) {
			setRevealedSection(section);
		}
		showTooltip(iconEl, section, data);
	};

	const handleDelete = (section: DOMSection) => {
		dismissAll();
		props.onDelete?.(section);
	};

	return (
		<>
			<For each={chunks()}>
				{(chunk) => (
					<BatchChunkView
						chunk={chunk}
						activeSet={activeSet()}
						hideOriginal={hideOriginal()}
						revealedSection={revealedSection()}
						modelId={modelId}
						srcLang={srcLang}
						dstLang={dstLang}
						onDeleteSection={handleDelete}
						onTextEnter={handleTextEnter}
						onTextLeave={handleTextLeave}
						onTextTouch={handleTextTouch}
						onIconEnter={handleIconEnter}
						onIconLeave={handleIconLeave}
						onIconTouch={handleIconTouch}
						onIconActivate={handleIconActivate}
					/>
				)}
			</For>

			<InTextTooltip
				ref={(el) => {
					tooltipEl = el;
				}}
				show={Boolean(tooltipState())}
				pos={tooltipState()?.pos}
				error={tooltipState()?.error}
				onCopy={() => {
					const text = tooltipState()?.text;
					if (text) void copyToClipboard(text);
				}}
				onRetry={() => {
					tooltipState()?.onRetry();
					dismissAll();
				}}
				onDelete={() => {
					tooltipState()?.onDelete();
				}}
				onMouseEnter={() => {
					clearAllTimers();
					tooltipHovered = true;
				}}
				onMouseLeave={() => {
					tooltipHovered = false;
					if (!touchRevealed) {
						scheduleTooltipHide();
					}
				}}
			/>
		</>
	);
};
