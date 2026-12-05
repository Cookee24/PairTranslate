import { ChevronDown, Sparkles } from "@lucide/solid";
import { createEffect, createSignal, Show } from "solid-js";
import { t } from "~/utils/i18n";
import { MdStyled } from "./MD";

export interface ScrollableReasoningProps {
	text: string;
	defaultOpen?: boolean;
	streaming?: boolean;
}

export const ScrollableReasoning = (props: ScrollableReasoningProps) => {
	let scrollContainer: HTMLDivElement | undefined;
	const [isSticky, setIsSticky] = createSignal(true);
	const [isOpen, setIsOpen] = createSignal(false);

	createEffect(
		() => props.defaultOpen,
		(open) => {
			if (open !== undefined) {
				setIsOpen(open);
			}
		},
	);

	createEffect(
		() => [props.text, isOpen(), isSticky()] as const,
		([_text, open, sticky]) => {
			if (!scrollContainer || !open || !sticky) return;
			scrollContainer.scrollTop = scrollContainer.scrollHeight;
		},
	);

	const handleScroll = () => {
		if (!scrollContainer) return;
		const { scrollTop, scrollHeight, clientHeight } = scrollContainer;
		setIsSticky(scrollHeight - scrollTop - clientHeight < 20);
	};

	return (
		<details
			class={[
				"pt-reasoning",
				{ "pt-reasoning--streaming": Boolean(props.streaming) },
			]}
			open={isOpen()}
			onToggle={(e) => setIsOpen(e.currentTarget.open)}
		>
			<summary class="pt-reasoning__summary">
				<span class="pt-row">
					<Sparkles
						size={13}
						strokeWidth={1.75}
						class="pt-reasoning__icon"
						aria-hidden="true"
					/>
					<span>{t("floatingTranslator.sections.reasoning")}</span>
					<Show when={props.streaming}>
						<span class="pt-reasoning__dots" aria-hidden="true">
							<span class="pt-reasoning__dot" />
							<span class="pt-reasoning__dot" />
							<span class="pt-reasoning__dot" />
						</span>
					</Show>
				</span>
				<ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
			</summary>
			<div
				ref={(el) => (scrollContainer = el)}
				onScroll={handleScroll}
				class="pt-reasoning__scroll"
			>
				<MdStyled text={props.text} />
			</div>
		</details>
	);
};
