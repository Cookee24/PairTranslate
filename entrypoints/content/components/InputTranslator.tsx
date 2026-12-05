import { Brain, Check, Copy, RotateCcw, X } from "@lucide/solid";
import {
	createEffect,
	createMemo,
	createSignal,
	onSettled,
	Show,
} from "solid-js";
import { Button } from "~/components/Button";
import { ScrollableReasoning } from "~/components/Reasoning";
import { Select, type SelectOption } from "~/components/Select";
import { Spinner } from "~/components/Spinner";
import { useSettings } from "~/hooks/settings";
import { createTranslation } from "~/hooks/translation";
import { SUPPORTED_LANGUAGES } from "~/utils/constants";
import { copyToClipboard } from "~/utils/copy";
import { t } from "~/utils/i18n";
import { getPageContext } from "~/utils/page-context";
import { usePopup } from "./Popup";

const extractEditableText = (node: Node): string => {
	if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
	if (!(node instanceof Element)) return "";
	if (node.tagName === "BR") return "\n";
	let out = "";
	node.childNodes.forEach((child, idx) => {
		const chunk = extractEditableText(child);
		const isBlock =
			child instanceof Element &&
			(child.tagName === "DIV" || child.tagName === "P") &&
			idx > 0 &&
			!out.endsWith("\n");
		if (isBlock) out += "\n";
		out += chunk;
	});
	return out;
};

const getInputElementValue = (el: HTMLElement): string => {
	if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
		return el.value;
	}
	return extractEditableText(el);
};

const setInputElementValue = (el: HTMLElement, text: string) => {
	if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
		el.value = text;
	} else {
		el.textContent = text;
	}
	el.dispatchEvent(new Event("input", { bubbles: true }));
	el.dispatchEvent(new Event("change", { bubbles: true }));
};

const extractElementAttributes = (el: HTMLElement): Record<string, string> => {
	const attrs: Record<string, string> = {};
	for (const attr of Array.from(el.attributes)) {
		if (
			["type", "placeholder", "name", "aria-label", "title"].includes(attr.name)
		) {
			attrs[attr.name] = attr.value;
		}
	}
	return attrs;
};

const TranslateElement = (props: {
	element: HTMLElement;
	onClose: () => void;
}) => {
	const { settings } = useSettings();
	const [targetLang, setTargetLang] = createSignal(
		() =>
			settings.translate.inputTranslateLang || settings.translate.targetLang,
	);
	const [copied, setCopied] = createSignal(false);

	const sourceText = createMemo(() => getInputElementValue(props.element));

	const modelId = createMemo(
		() =>
			settings.translate.inputTranslateModel ??
			settings.translate.floatingTranslateModel ??
			settings.translate.inTextTranslateModel,
	);

	const translation = createTranslation(sourceText, {
		stream: true,
		promptId: "inputTranslate",
		modelId,
		srcLang: () => "auto",
		dstLang: targetLang,
		ctx: () => ({
			page: getPageContext(),
			element: {
				tag: props.element.tagName.toLowerCase(),
				attrs: extractElementAttributes(props.element),
			},
		}),
	});

	const langOptions = createMemo<SelectOption[]>(() =>
		SUPPORTED_LANGUAGES.map((lang) => ({
			value: lang.code,
			label: `${lang.nativeName} (${lang.name})`,
		})),
	);

	onSettled(() => {
		const handleKeydown = (event: KeyboardEvent) => {
			if (event.ctrlKey || event.metaKey || event.altKey) return;
			const key = event.key.toLowerCase();
			if (key === "escape") {
				event.preventDefault();
				event.stopPropagation();
				props.onClose();
			}
		};
		document.addEventListener("keydown", handleKeydown, true);
		return () => {
			document.removeEventListener("keydown", handleKeydown, true);
		};
	});

	const handleCopy = () => {
		const text = translation.data();
		if (!text) return;
		void copyToClipboard(text);
		setCopied(true);
		window.setTimeout(() => setCopied(false), 1200);
	};

	const handleConfirm = () => {
		const text = translation.data();
		if (text) {
			setInputElementValue(props.element, text);
		}
		props.onClose();
	};

	return (
		<div class="pt-input-translator">
			<Show when={translation.reasoning()}>
				{(reasoning) => (
					<div class="pt-stack pt-stack--xs">
						<div class="pt-row pt-text-xs pt-muted">
							<Brain size={13} strokeWidth={1.75} aria-hidden="true" />
							<span>{t("floatingTranslator.sections.reasoning")}</span>
						</div>
						<ScrollableReasoning
							text={reasoning()}
							defaultOpen={false}
							streaming={translation.reasoningStreaming()}
						/>
					</div>
				)}
			</Show>

			<pre
				class={[
					"pt-input-translator__preview",
					{
						"pt-input-translator__preview--error": Boolean(translation.error()),
					},
				]}
			>
				<Show
					when={translation.error()}
					fallback={
						<Show
							when={translation.data()}
							fallback={
								<span class="pt-muted">
									{translation.loading()
										? t("common.loading")
										: t("translatorWindow.placeholders.result")}
								</span>
							}
						>
							{(output) => <>{output()}</>}
						</Show>
					}
				>
					{(err) => <>{err().message}</>}
				</Show>
			</pre>

			<div class="pt-input-translator__footer">
				<div class="pt-grow">
					<Select
						size="xs"
						aria-label={t("settings.translation.targetLanguage")}
						options={langOptions()}
						value={targetLang()}
						onChange={(e) => setTargetLang(e.currentTarget.value)}
					/>
				</div>

				<Show when={translation.loading()}>
					<Spinner size="xs" variant="accent" />
				</Show>

				<Show when={translation.error()}>
					<Button
						size="xs"
						variant="danger"
						onClick={() => translation.retry()}
					>
						<RotateCcw size={12} strokeWidth={1.75} aria-hidden="true" />
						<span>{t("common.retry")}</span>
					</Button>
				</Show>

				<Button
					size="xs"
					variant="ghost"
					disabled={!translation.data()}
					onClick={handleCopy}
				>
					<Show
						when={copied()}
						fallback={<Copy size={12} strokeWidth={1.75} aria-hidden="true" />}
					>
						<Check size={12} strokeWidth={1.75} aria-hidden="true" />
					</Show>
					<span>{t("common.copy")}</span>
				</Button>

				<Button size="xs" variant="ghost" onClick={props.onClose}>
					<X size={12} strokeWidth={1.75} aria-hidden="true" />
					<span>{t("common.close")}</span>
				</Button>

				<Button
					size="xs"
					variant="primary"
					disabled={!translation.data() || translation.loading()}
					onClick={handleConfirm}
				>
					<Check size={12} strokeWidth={1.75} aria-hidden="true" />
					<span>{t("common.confirm")}</span>
				</Button>
			</div>
		</div>
	);
};

export interface InputTranslatorProps {
	element?: HTMLElement;
	onClose?: () => void;
}

const calculatePopupPosition = (element: HTMLElement) => {
	const rect = element.getBoundingClientRect();
	const popupWidth = 400;
	const popupHeight = 320;
	const viewportWidth = window.innerWidth;
	const viewportHeight = window.innerHeight;

	let x = rect.left;
	let y = rect.bottom + 8;

	if (x + popupWidth > viewportWidth) {
		x = Math.max(8, viewportWidth - popupWidth - 8);
	}
	if (y + popupHeight > viewportHeight) {
		const above = rect.top - popupHeight - 8;
		y = above >= 8 ? above : Math.max(8, viewportHeight - popupHeight - 8);
	}

	return { x, y, width: popupWidth, height: popupHeight };
};

export default (props: InputTranslatorProps) => {
	const { addPopup } = usePopup();

	createEffect(
		() => props.element,
		(element) => {
			if (!element) return;
			const pos = calculatePopupPosition(element);
			const popup = addPopup({
				...pos,
				pinned: true,
				content: () => (
					<TranslateElement
						element={element}
						onClose={() => {
							popup.close();
							props.onClose?.();
						}}
					/>
				),
			});
			return () => popup.close();
		},
	);

	return null;
};
