import {
	BookOpen,
	Check,
	Copy,
	Cpu,
	FileText,
	Languages,
	Lightbulb,
	RotateCcw,
	Settings,
} from "@lucide/solid";
import type { JSX } from "@solidjs/web";
import {
	createMemo,
	createSignal,
	Errored,
	For,
	Loading,
	Show,
} from "solid-js";
import { browser } from "#imports";
import { Badge } from "~/components/Badge";
import { Button } from "~/components/Button";
import Dict from "~/components/Dict";
import { MdStyled } from "~/components/MD";
import { ScrollableReasoning } from "~/components/Reasoning";
import { SegmentedControl } from "~/components/SegmentedControl";
import { createDictionary } from "~/hooks/dictionary";
import { useSettings } from "~/hooks/settings";
import { createTranslation } from "~/hooks/translation";
import { useWebsiteRule } from "~/hooks/website-rule";
import { copyToClipboard } from "~/utils/copy";
import { t } from "~/utils/i18n";
import { autoParseJson, jsonAutocomplete } from "~/utils/json-autocomplete";
import { getPageContext } from "~/utils/page-context";
import type { ExplainOutput } from "~/utils/prompt";
import type { TextContext } from "~/utils/types";
import { Loading as ContentLoading } from "./Loading";

export interface FloatTranslationProps {
	mode: "translate" | "explain";
	textContext: TextContext;
}

const openExtensionSettings = (route: "services" | "translation") => {
	void browser.runtime
		.sendMessage({ type: "openOptionsPage", route })
		.catch(() => {});
};

const ContextStrip = (props: { context: TextContext }) => (
	<Show when={props.context.surr?.before || props.context.surr?.after}>
		<div class="pt-context-strip">
			<Show when={props.context.surr?.before}>
				{(before) => <span>{before()} </span>}
			</Show>
			<mark class="pt-context-strip__focus">{props.context.text}</mark>
			<Show when={props.context.surr?.after}>
				{(after) => <span> {after()}</span>}
			</Show>
		</div>
	</Show>
);

const ExplainSection = (props: {
	title: string;
	icon: JSX.Element;
	children: JSX.Element;
}) => (
	<section class="pt-float-section">
		<div class="pt-float-section__title">
			{props.icon}
			<span>{props.title}</span>
		</div>
		{props.children}
	</section>
);

const TranslateModeView = (props: { textContext: TextContext }) => {
	const { settings } = useSettings();
	const websiteRule = useWebsiteRule();
	const [copied, setCopied] = createSignal(false);

	const modelId = createMemo(
		() =>
			settings.translate.floatingTranslateModel ??
			settings.translate.inTextTranslateModel,
	);

	const modelName = createMemo(() => {
		const id = modelId();
		return id ? settings.services[id]?.name : undefined;
	});

	const translation = createTranslation(() => props.textContext.text, {
		stream: true,
		promptId: "translate",
		modelId,
		srcLang: () => websiteRule.sourceLang ?? settings.translate.sourceLang,
		dstLang: () => websiteRule.targetLang ?? settings.translate.targetLang,
		ctx: () => ({
			page: getPageContext(),
			surr: props.textContext.surr,
		}),
	});

	const handleCopy = () => {
		const output = translation.data();
		if (!output) return;
		void copyToClipboard(output);
		setCopied(true);
		window.setTimeout(() => setCopied(false), 1200);
	};

	return (
		<>
			<ExplainSection
				title={t("floatingTranslator.sections.translation")}
				icon={<Languages size={14} strokeWidth={1.75} aria-hidden="true" />}
			>
				<Show when={translation.reasoning()}>
					{(reasoning) => (
						<ScrollableReasoning
							text={reasoning()}
							defaultOpen={false}
							streaming={translation.reasoningStreaming()}
						/>
					)}
				</Show>

				<Show when={translation.data()}>
					{(output) => <MdStyled text={output()} />}
				</Show>

				<Show when={translation.loading() || Boolean(translation.error())}>
					<ContentLoading
						len={translation.len()}
						error={translation.error()?.message}
					/>
				</Show>
			</ExplainSection>

			<div class="pt-float-footer">
				<span class="pt-float-model pt-truncate">
					<Show when={modelName()}>
						{(name) => (
							<>
								<Cpu size={12} strokeWidth={1.75} aria-hidden="true" />
								<span class="pt-truncate">{name()}</span>
							</>
						)}
					</Show>
				</span>

				<div class="pt-float-footer__actions">
					<Show when={translation.data()}>
						<Button size="xs" variant="ghost" onClick={handleCopy}>
							<Show
								when={copied()}
								fallback={
									<Copy size={12} strokeWidth={1.75} aria-hidden="true" />
								}
							>
								<Check size={12} strokeWidth={1.75} aria-hidden="true" />
							</Show>
							<span>{t("common.copy")}</span>
						</Button>
					</Show>

					<Button
						size="xs"
						variant={translation.error() ? "danger" : "ghost"}
						disabled={translation.loading()}
						onClick={() => translation.retry()}
					>
						<RotateCcw size={12} strokeWidth={1.75} aria-hidden="true" />
						<span>{t("common.retry")}</span>
					</Button>
				</div>
			</div>
		</>
	);
};

const ExplainModeView = (props: { textContext: TextContext }) => {
	const { settings } = useSettings();
	const websiteRule = useWebsiteRule();
	const [copied, setCopied] = createSignal(false);

	const modelId = createMemo(
		() =>
			settings.translate.floatingExplainModel ??
			settings.translate.floatingTranslateModel ??
			settings.translate.inTextTranslateModel,
	);

	const modelName = createMemo(() => {
		const id = modelId();
		return id ? settings.services[id]?.name : undefined;
	});

	const dictionary = createDictionary(() => {
		const word = props.textContext.text.trim();
		if (!word || /\s/.test(word) || word.length > 48) return "";
		return word;
	});

	const explainTx = createTranslation(() => props.textContext.text, {
		stream: true,
		promptId: "explain",
		modelId,
		srcLang: () => websiteRule.sourceLang ?? settings.translate.sourceLang,
		dstLang: () => websiteRule.targetLang ?? settings.translate.targetLang,
		ctx: () => ({
			page: getPageContext(),
			surr: props.textContext.surr,
		}),
	});

	const parsed = createMemo<Partial<ExplainOutput> | null>((prev) => {
		const raw = explainTx.data();
		if (!raw) return null;
		const attempt = autoParseJson<Partial<ExplainOutput>>(
			jsonAutocomplete(raw),
		);
		return attempt ?? prev ?? null;
	});

	const handleCopy = () => {
		const data = parsed();
		if (!data) return;
		const parts = [
			data.context_explanation,
			data.text_explanation,
			...(data.examples ?? []).map((ex) => `${ex.text}\n${ex.translation}`),
		].filter(Boolean);
		if (parts.length === 0) return;
		void copyToClipboard(parts.join("\n\n"));
		setCopied(true);
		window.setTimeout(() => setCopied(false), 1200);
	};

	const needsLlmConfig = createMemo(() => {
		const id = modelId();
		if (!id) return true;
		return settings.services[id]?.type !== "llm";
	});

	return (
		<>
			<Errored fallback={() => null}>
				<Loading fallback={<ContentLoading />}>
					<Show when={dictionary()}>
						{(entries) => (
							<For each={entries()}>
								{(entry) => (
									<ExplainSection
										title={t("floatingTranslator.sections.dictionary")}
										icon={
											<BookOpen
												size={14}
												strokeWidth={1.75}
												aria-hidden="true"
											/>
										}
									>
										<Dict {...entry} />
									</ExplainSection>
								)}
							</For>
						)}
					</Show>
				</Loading>
			</Errored>

			<Show when={explainTx.reasoning()}>
				{(reasoning) => (
					<ScrollableReasoning
						text={reasoning()}
						defaultOpen={false}
						streaming={explainTx.reasoningStreaming()}
					/>
				)}
			</Show>

			<Show when={parsed()?.context_explanation}>
				{(ctxExp) => (
					<ExplainSection
						title={t("floatingTranslator.sections.contextExplanation")}
						icon={<Lightbulb size={14} strokeWidth={1.75} aria-hidden="true" />}
					>
						<MdStyled text={ctxExp()} />
					</ExplainSection>
				)}
			</Show>

			<Show when={parsed()?.text_explanation}>
				{(textExp) => (
					<ExplainSection
						title={t("floatingTranslator.sections.textExplanation")}
						icon={<FileText size={14} strokeWidth={1.75} aria-hidden="true" />}
					>
						<MdStyled text={textExp()} />
					</ExplainSection>
				)}
			</Show>

			<Show
				when={(() => {
					const examples = parsed()?.examples;
					return examples && examples.length > 0 ? examples : undefined;
				})()}
			>
				{(examples) => (
					<ExplainSection
						title={t("floatingTranslator.sections.examples")}
						icon={<Languages size={14} strokeWidth={1.75} aria-hidden="true" />}
					>
						<div class="pt-example-list">
							<For each={examples()} keyed={false}>
								{(ex, idx) => (
									<div class="pt-example-item">
										<div class="pt-row">
											<Badge size="xs" variant="accent">
												{idx + 1}
											</Badge>
											<span class="pt-text-sm">{ex().text}</span>
										</div>
										<p class="pt-text-xs pt-secondary">{ex().translation}</p>
									</div>
								)}
							</For>
						</div>
					</ExplainSection>
				)}
			</Show>

			<Show when={explainTx.loading() || Boolean(explainTx.error())}>
				<div class="pt-stack pt-stack--xs">
					<ContentLoading
						len={explainTx.len()}
						error={explainTx.error()?.message}
					/>
					<Show when={Boolean(explainTx.error()) && needsLlmConfig()}>
						<div>
							<Button
								size="xs"
								variant="outline"
								onClick={() => openExtensionSettings("services")}
							>
								<Settings size={12} strokeWidth={1.75} aria-hidden="true" />
								<span>{t("floatingTranslator.actions.openSettings")}</span>
							</Button>
						</div>
					</Show>
				</div>
			</Show>

			<div class="pt-float-footer">
				<span class="pt-float-model pt-truncate">
					<Show when={modelName()}>
						{(name) => (
							<>
								<Cpu size={12} strokeWidth={1.75} aria-hidden="true" />
								<span class="pt-truncate">{name()}</span>
							</>
						)}
					</Show>
				</span>

				<div class="pt-float-footer__actions">
					<Show when={parsed()}>
						<Button size="xs" variant="ghost" onClick={handleCopy}>
							<Show
								when={copied()}
								fallback={
									<Copy size={12} strokeWidth={1.75} aria-hidden="true" />
								}
							>
								<Check size={12} strokeWidth={1.75} aria-hidden="true" />
							</Show>
							<span>{t("common.copy")}</span>
						</Button>
					</Show>

					<Button
						size="xs"
						variant={explainTx.error() ? "danger" : "ghost"}
						disabled={explainTx.loading()}
						onClick={() => explainTx.retry()}
					>
						<RotateCcw size={12} strokeWidth={1.75} aria-hidden="true" />
						<span>{t("common.retry")}</span>
					</Button>
				</div>
			</div>
		</>
	);
};

export default (props: FloatTranslationProps) => {
	const [activeMode, setActiveMode] = createSignal<"translate" | "explain">(
		() => props.mode,
	);

	return (
		<div class="pt-float-content">
			<SegmentedControl
				size="sm"
				full
				value={activeMode()}
				onChange={(val) => setActiveMode(val)}
				options={[
					{
						value: "translate",
						label: t("floatingTranslator.actions.switchToTranslate"),
						icon: <Languages size={13} strokeWidth={1.75} aria-hidden="true" />,
					},
					{
						value: "explain",
						label: t("floatingTranslator.actions.switchToExplain"),
						icon: <Lightbulb size={13} strokeWidth={1.75} aria-hidden="true" />,
					},
				]}
			/>

			<ContextStrip context={props.textContext} />

			<Show
				when={activeMode() === "explain"}
				fallback={<TranslateModeView textContext={props.textContext} />}
			>
				<ExplainModeView textContext={props.textContext} />
			</Show>
		</div>
	);
};
