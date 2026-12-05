import {
	BookOpen,
	ExternalLink,
	Languages,
	List,
	RotateCcw,
	Trash2,
	Volume2,
	VolumeX,
} from "@lucide/solid";
import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { useSettings } from "~/hooks/settings";
import { createTranslation } from "~/hooks/translation";
import type { DictionaryEntry } from "~/utils/dictionary";
import { t } from "~/utils/i18n";
import { getIframeClient } from "~/utils/rpc/iframe-def";
import { Alert } from "./Alert";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { MdStyled } from "./MD";
import { SegmentedControl } from "./SegmentedControl";
import { Spinner } from "./Spinner";

const formatMeaningsAsMarkdown = (meanings: DictionaryEntry["meanings"]) => {
	const lines: string[] = [];
	meanings.forEach((meaning, meaningIndex) => {
		const heading = meaning.partOfSpeech
			? `## ${meaning.partOfSpeech}`
			: `## ${t("dictionary.labels.meaning", [String(meaningIndex + 1)])}`;
		lines.push(heading);
		meaning.definitions.forEach((definition, defIndex) => {
			lines.push(`${defIndex + 1}. ${definition.definition}`);
			if (definition.example) {
				lines.push(
					`   - ${t("dictionary.labels.example")}: ${definition.example}`,
				);
			}
			if (definition.synonyms.length > 0) {
				lines.push(
					`   - ${t("dictionary.labels.synonyms")}: ${definition.synonyms.map((s) => `\`${s}\``).join(", ")}`,
				);
			}
			if (definition.antonyms.length > 0) {
				lines.push(
					`   - ${t("dictionary.labels.antonyms")}: ${definition.antonyms.map((a) => `\`${a}\``).join(", ")}`,
				);
			}
		});
		if (meaning.synonyms.length > 0) {
			lines.push(
				`${t("dictionary.labels.synonyms")}: ${meaning.synonyms.map((s) => `\`${s}\``).join(", ")}`,
			);
		}
		if (meaning.antonyms.length > 0) {
			lines.push(
				`${t("dictionary.labels.antonyms")}: ${meaning.antonyms.map((a) => `\`${a}\``).join(", ")}`,
			);
		}
		lines.push("");
	});
	return lines.join("\n").trim();
};

export default (props: DictionaryEntry) => {
	const { settings } = useSettings();
	const [activeTab, setActiveTab] = createSignal<"overview" | "definitions">(
		"overview",
	);
	const [playingAudio, setPlayingAudio] = createSignal<string | null>(null);
	const [shouldTranslate, setShouldTranslate] = createSignal(false);

	const markdownPayload = createMemo(() =>
		formatMeaningsAsMarkdown(props.meanings),
	);

	const translation = createTranslation(
		() => (shouldTranslate() ? markdownPayload() : ""),
		{
			stream: true,
			promptId: "dictionaryTranslate",
			modelId: () =>
				settings.translate.floatingTranslateModel ??
				settings.translate.inTextTranslateModel,
			srcLang: () => settings.translate.sourceLang,
			dstLang: () => settings.translate.targetLang,
			ctx: () => ({ word: props.word }),
		},
	);

	onSettled(() => {
		return () => {
			if (playingAudio()) {
				void getIframeClient()
					.then((c) => c.stop())
					.catch(() => {});
			}
		};
	});

	const toggleAudio = async (audioUrl: string) => {
		try {
			const client = await getIframeClient();
			if (playingAudio() === audioUrl) {
				await client.stop();
				setPlayingAudio(null);
				return;
			}
			setPlayingAudio(audioUrl);
			try {
				await client.play(audioUrl);
			} finally {
				if (playingAudio() === audioUrl) {
					setPlayingAudio(null);
				}
			}
		} catch (error) {
			console.error("Failed to toggle dictionary audio:", error);
			setPlayingAudio(null);
		}
	};

	const audioPhonetics = createMemo(() =>
		props.phonetics.filter((p) => Boolean(p.audio)),
	);

	const tabOptions = [
		{
			value: "overview" as const,
			label: t("dictionary.tabs.overview"),
			icon: <BookOpen size={13} strokeWidth={1.75} aria-hidden="true" />,
		},
		{
			value: "definitions" as const,
			label: t("dictionary.tabs.definitions"),
			icon: <List size={13} strokeWidth={1.75} aria-hidden="true" />,
		},
	];

	return (
		<div class="pt-dict">
			<div class="pt-dict__topbar">
				<div class="pt-dict__head">
					<span class="pt-dict__headword">{props.word}</span>
					<Show when={props.phonetic}>
						<span class="pt-dict__phonetic">{props.phonetic}</span>
					</Show>
				</div>
				<SegmentedControl
					size="sm"
					role="tablist"
					options={tabOptions}
					value={activeTab()}
					onChange={(val) => setActiveTab(val)}
				/>
			</div>

			<Show when={activeTab() === "overview"}>
				<Show when={audioPhonetics().length > 0}>
					<div class="pt-dict__audio-list">
						<For each={audioPhonetics()} keyed={false}>
							{(phonetic) => {
								const audioUrl = () => phonetic().audio || "";
								const isPlaying = () => playingAudio() === audioUrl();
								return (
									<div class="pt-dict__audio-item">
										<Button
											size="xs"
											variant={isPlaying() ? "primary" : "outline"}
											iconOnly
											circle
											aria-label={
												isPlaying()
													? t("actions.stopAudio")
													: t("actions.playAudio")
											}
											onClick={() => void toggleAudio(audioUrl())}
										>
											<Show
												when={isPlaying()}
												fallback={
													<Volume2
														size={13}
														strokeWidth={1.75}
														aria-hidden="true"
													/>
												}
											>
												<VolumeX
													size={13}
													strokeWidth={1.75}
													aria-hidden="true"
												/>
											</Show>
										</Button>
										<div class="pt-dict__audio-meta">
											<span class="pt-dict__phonetic">
												{phonetic().text || props.phonetic || props.word}
											</span>
											<Show when={phonetic().sourceUrl}>
												{(sourceUrl) => (
													<a
														href={sourceUrl()}
														target="_blank"
														rel="noopener noreferrer"
														class="pt-dict__source-link"
													>
														<span>{t("dictionary.labels.source")}</span>
														<ExternalLink
															size={11}
															strokeWidth={1.75}
															aria-hidden="true"
														/>
													</a>
												)}
											</Show>
										</div>
									</div>
								);
							}}
						</For>
					</div>
				</Show>

				<Show when={props.sourceUrls.length > 0}>
					<div class="pt-dict__source-links">
						<For each={props.sourceUrls} keyed={false}>
							{(url) => (
								<a
									href={url()}
									target="_blank"
									rel="noopener noreferrer"
									class="pt-dict__source-link"
								>
									<span>{t("dictionary.labels.source")}</span>
									<ExternalLink
										size={11}
										strokeWidth={1.75}
										aria-hidden="true"
									/>
								</a>
							)}
						</For>
					</div>
				</Show>
			</Show>

			<Show when={activeTab() === "definitions"}>
				<div class="pt-dict__meanings-bar">
					<span class="pt-dict__meanings-label">
						{t("dictionary.sections.meanings")}
					</span>
					<div class="pt-row">
						<Show when={!shouldTranslate() || Boolean(translation.error())}>
							<Button
								size="xs"
								variant="primary"
								loading={translation.loading()}
								onClick={() => {
									if (translation.error()) {
										translation.retry();
									} else {
										setShouldTranslate(true);
									}
								}}
							>
								<Show when={!translation.loading()}>
									<Show
										when={translation.error()}
										fallback={
											<Languages
												size={13}
												strokeWidth={1.75}
												aria-hidden="true"
											/>
										}
									>
										<RotateCcw
											size={13}
											strokeWidth={1.75}
											aria-hidden="true"
										/>
									</Show>
								</Show>
								<span>
									{translation.error()
										? t("common.retry")
										: t("actions.translate")}
								</span>
							</Button>
						</Show>
						<Show when={shouldTranslate()}>
							<Button
								size="xs"
								variant="ghost"
								onClick={() => setShouldTranslate(false)}
								aria-label={t("common.clear")}
							>
								<Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
								<span>{t("common.clear")}</span>
							</Button>
						</Show>
					</div>
				</div>

				<Show when={shouldTranslate()}>
					<Show when={translation.error()}>
						{(err) => (
							<Alert variant="danger" size="sm" description={err().message} />
						)}
					</Show>
					<Show when={translation.data() || translation.loading()}>
						<div class="pt-dict__translated-box">
							<Show when={translation.loading() && !translation.data()}>
								<div class="pt-row">
									<Spinner size="xs" variant="accent" />
									<span class="pt-text-xs pt-muted">
										{t("common.processing")}
									</span>
								</div>
							</Show>
							<Show when={translation.data()}>
								{(translated) => <MdStyled text={translated()} />}
							</Show>
						</div>
					</Show>
				</Show>

				<Show
					when={props.meanings.length > 0}
					fallback={
						<p class="pt-text-sm pt-muted">
							{t("dictionary.messages.noDefinitions")}
						</p>
					}
				>
					<For each={props.meanings} keyed={false}>
						{(meaning, meaningIdx) => (
							<div class="pt-dict__meaning-block">
								<div class="pt-dict__pos">
									<Badge size="xs" variant="accent">
										{meaning().partOfSpeech ||
											t("dictionary.labels.meaningShort", [
												String(meaningIdx + 1),
											])}
									</Badge>
									<span class="pt-dict__pos-count">
										({meaning().definitions.length})
									</span>
								</div>
								<ol class="pt-dict__defs">
									<For each={meaning().definitions} keyed={false}>
										{(def, defIdx) => (
											<li class="pt-dict__def-item">
												<div>
													<span class="pt-muted">{defIdx + 1}. </span>
													<span>{def().definition}</span>
												</div>
												<Show when={def().example}>
													{(ex) => (
														<div class="pt-dict__example">
															{t("dictionary.labels.examplePrefix")}: {ex()}
														</div>
													)}
												</Show>
												<Show when={def().synonyms.length > 0}>
													<div class="pt-dict__chips">
														<span class="pt-text-xs pt-muted">
															{t("dictionary.labels.synonyms")}:
														</span>
														<For each={def().synonyms} keyed={false}>
															{(syn) => <Badge size="xs">{syn()}</Badge>}
														</For>
													</div>
												</Show>
												<Show when={def().antonyms.length > 0}>
													<div class="pt-dict__chips">
														<span class="pt-text-xs pt-muted">
															{t("dictionary.labels.antonyms")}:
														</span>
														<For each={def().antonyms} keyed={false}>
															{(ant) => <Badge size="xs">{ant()}</Badge>}
														</For>
													</div>
												</Show>
											</li>
										)}
									</For>
								</ol>
							</div>
						)}
					</For>
				</Show>
			</Show>
		</div>
	);
};
