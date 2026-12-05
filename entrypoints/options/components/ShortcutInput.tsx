import { createEffect, createSignal, Show } from "solid-js";
import { Button } from "~/components/Button";
import { Input } from "~/components/Input";
import { FormField } from "~/components/settings/FormField";
import { Toggle } from "~/components/Toggle";
import { formatShortcut, isValidShortcut } from "~/hooks/keyboard-shortcut";
import { t } from "~/utils/i18n";

export interface ShortcutInputProps {
	value: string;
	enabled: boolean;
	onChange: (value: string) => void;
	onEnabledChange: (enabled: boolean) => void;
	disabled?: boolean;
}

export default (props: ShortcutInputProps) => {
	const [recording, setRecording] = createSignal(false);
	const [tempShortcut, setTempShortcut] = createSignal("");
	const [error, setError] = createSignal("");
	let inputEl: HTMLInputElement | undefined;

	const stopRecording = () => {
		setRecording(false);
		setTempShortcut("");
	};

	const handleKeyDown = (e: KeyboardEvent) => {
		if (!recording()) return;

		e.preventDefault();
		e.stopPropagation();

		if (e.key === "Escape") {
			stopRecording();
			setError("");
			return;
		}

		const modifiers: string[] = [];
		if (e.ctrlKey) modifiers.push("Ctrl");
		if (e.altKey) modifiers.push("Alt");
		if (e.shiftKey) modifiers.push("Shift");
		if (e.metaKey) modifiers.push("Cmd");

		if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) {
			setTempShortcut(modifiers.join("+"));
			return;
		}

		let mainKey = e.key;
		if (mainKey === " ") mainKey = "Space";
		else if (mainKey.length === 1) mainKey = mainKey.toUpperCase();

		const fullShortcut = [...modifiers, mainKey].join("+");
		if (!isValidShortcut(fullShortcut)) {
			setError(t("settings.basic.keyboardShortcutInvalid"));
			stopRecording();
			return;
		}

		setError("");
		props.onChange(fullShortcut);
		stopRecording();
	};

	createEffect(recording, (isRecording) => {
		if (!isRecording) return;
		window.addEventListener("keydown", handleKeyDown, true);
		return () => {
			window.removeEventListener("keydown", handleKeyDown, true);
		};
	});

	const handleManualChange = (raw: string) => {
		setError("");
		props.onChange(raw);
		if (raw && !isValidShortcut(raw)) {
			setError(t("settings.basic.keyboardShortcutInvalid"));
		}
	};

	return (
		<div class="pt-stack pt-stack--sm">
			<div class="pt-between">
				<span class="pt-field__label">
					{t("settings.basic.keyboardShortcut")}
				</span>
				<Toggle
					size="sm"
					disabled={props.disabled}
					aria-label={t("settings.basic.keyboardShortcutEnabled")}
					checked={props.enabled}
					onChange={(e) => props.onEnabledChange(e.currentTarget.checked)}
				/>
			</div>

			<FormField
				helperText={t("settings.basic.keyboardShortcutDesc")}
				error={error()}
			>
				{(ctx) => (
					<div class="pt-inline-row">
						<div class="pt-inline-row__grow">
							<Input
								id={ctx.id}
								ref={(el) => (inputEl = el)}
								disabled={props.disabled || !props.enabled}
								readonly={recording()}
								aria-describedby={ctx.describedBy}
								aria-label={t("settings.basic.keyboardShortcut")}
								placeholder={t("settings.basic.keyboardShortcutHint")}
								error={Boolean(error())}
								value={
									recording()
										? tempShortcut() || t("shortcuts.pressCombination")
										: props.value
								}
								onInput={(e) => handleManualChange(e.currentTarget.value)}
							/>
						</div>
						<Button
							size="md"
							disabled={props.disabled || !props.enabled}
							variant={recording() ? "danger" : "outline"}
							onClick={() => {
								if (recording()) {
									stopRecording();
									setError("");
								} else {
									setTempShortcut("");
									setError("");
									setRecording(true);
									inputEl?.focus();
								}
							}}
						>
							{recording() ? t("shortcuts.cancel") : t("shortcuts.record")}
						</Button>
					</div>
				)}
			</FormField>

			<Show when={props.value && !error()}>
				<p class="pt-text-xs pt-muted pt-mono">{formatShortcut(props.value)}</p>
			</Show>
		</div>
	);
};
