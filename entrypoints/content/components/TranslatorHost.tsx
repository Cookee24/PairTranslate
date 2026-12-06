import { createEffect, createMemo, createSignal, Show } from "solid-js";
import { createDomainEnabledTimer } from "~/hooks/domain-timer";
import { createKeyboardShortcut } from "~/hooks/keyboard-shortcut";
import { useSettings } from "~/hooks/settings";
import { useWebsiteRule } from "~/hooks/website-rule";
import FloatingBall from "./FloatingBall";
import FourFingerTap from "./FourFingerTap";
import InputTranslator from "./InputTranslator";
import InTextTranslator from "./InTextTranslator";
import SelectionInTextTranslator from "./SelectionInTextTranslator";

export default () => {
	const { settings } = useSettings();
	const websiteRule = useWebsiteRule();

	const [inTextTranslateEnabled, setInTextTranslateEnabled] =
		createSignal(false);
	const [inputTranslateElement, setInputTranslateElement] =
		createSignal<HTMLElement>();
	const [domainTimerRemaining] = createDomainEnabledTimer();

	const inputTranslateEnabled = createMemo(
		() =>
			websiteRule.inputTranslateEnabled ??
			settings.interactions.inputTranslateEnabled,
	);
	const selectionTranslateEnabled = createMemo(
		() =>
			websiteRule.selectionTranslateEnabled ??
			settings.interactions.selectionTranslateEnabled,
	);

	createEffect(
		() =>
			[
				websiteRule.enableTranslation,
				domainTimerRemaining() !== undefined,
			] as const,
		([enabledByRule, timerActive], prev) => {
			if (timerActive) {
				setInTextTranslateEnabled(true);
				return;
			}
			if (enabledByRule !== undefined) {
				setInTextTranslateEnabled(enabledByRule);
				return;
			}
			if (prev && (prev[0] !== undefined || prev[1])) {
				setInTextTranslateEnabled(false);
			}
		},
	);

	createKeyboardShortcut(
		() => settings.interactions.keyboardShortcut,
		(event, inInput) => {
			if (inInput) {
				if (inputTranslateEnabled()) {
					setInputTranslateElement(event.target as HTMLElement);
				}
				return;
			}
			setInTextTranslateEnabled((prev) => !prev);
		},
		{
			enabled: () => settings.interactions.keyboardShortcutEnabled,
			allowInInput: true,
		},
	);

	return (
		<>
			<Show
				when={
					websiteRule.floatingBallEnabled ??
					settings.interactions.floatingBallEnabled
				}
			>
				<FloatingBall
					translateEnabled={inTextTranslateEnabled()}
					onSwitch={() => setInTextTranslateEnabled((prev) => !prev)}
				/>
			</Show>

			<FourFingerTap
				onToggle={() => setInTextTranslateEnabled((prev) => !prev)}
			/>

			<Show when={inTextTranslateEnabled()}>
				<InTextTranslator />
			</Show>

			<Show when={inputTranslateEnabled()}>
				<InputTranslator
					element={inputTranslateElement()}
					onClose={() => setInputTranslateElement(undefined)}
				/>
			</Show>

			<Show when={selectionTranslateEnabled()}>
				<SelectionInTextTranslator />
			</Show>
		</>
	);
};
