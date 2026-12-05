import { omit, Show } from "solid-js";
import { Toggle, type ToggleProps } from "~/components/Toggle";

export interface SettingsToggleProps
	extends Omit<ToggleProps, "label" | "hint"> {
	label: string;
	helperText?: string;
	error?: string;
}

export const SettingsToggle = (props: SettingsToggleProps) => {
	const toggleProps = omit(props, "label", "helperText", "error", "class");

	return (
		<div class={["pt-stack pt-stack--xs", props.class]}>
			<Toggle
				{...toggleProps}
				label={props.label}
				hint={props.helperText}
				aria-invalid={props.error ? "true" : undefined}
			/>
			<Show when={props.error}>
				<p class="pt-field__error" role="alert">
					{props.error}
				</p>
			</Show>
		</div>
	);
};
