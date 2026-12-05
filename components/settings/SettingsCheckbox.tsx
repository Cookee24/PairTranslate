import { omit, Show } from "solid-js";
import { Checkbox, type CheckboxProps } from "~/components/Checkbox";

export interface SettingsCheckboxProps
	extends Omit<CheckboxProps, "label" | "hint"> {
	label: string;
	helperText?: string;
	error?: string;
}

export const SettingsCheckbox = (props: SettingsCheckboxProps) => {
	const checkboxProps = omit(props, "label", "helperText", "error", "class");

	return (
		<div class={["pt-stack pt-stack--xs", props.class]}>
			<Checkbox
				{...checkboxProps}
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
