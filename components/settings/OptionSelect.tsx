import { createUniqueId, For, omit, Show } from "solid-js";
import {
	Select,
	type SelectOption,
	type SelectProps,
} from "~/components/Select";
import { FormField } from "./FormField";

export type { SelectOption };

export interface OptionSelectProps
	extends Omit<SelectProps, "error" | "options" | "id"> {
	id?: string;
	label?: string;
	helperText?: string;
	error?: string;
	required?: boolean;
	hint?: string;
	options: readonly SelectOption[];
	placeholder?: string;
}

export const OptionSelect = (props: OptionSelectProps) => {
	const selectProps = omit(
		props,
		"id",
		"label",
		"helperText",
		"error",
		"required",
		"hint",
		"options",
		"placeholder",
		"class",
	);

	const fallbackId = createUniqueId();
	const fieldId = () => props.id ?? fallbackId;

	return (
		<FormField
			controlId={fieldId()}
			label={props.label}
			helperText={props.helperText}
			error={props.error}
			required={props.required}
			disabled={Boolean(props.disabled)}
			hint={props.hint}
			class={props.class}
		>
			{(ctx) => (
				<Select
					{...selectProps}
					id={ctx.id}
					error={Boolean(props.error)}
					aria-describedby={ctx.describedBy}
				>
					<Show when={props.placeholder}>
						<option value="" disabled>
							{props.placeholder}
						</option>
					</Show>
					<For each={props.options} keyed={false}>
						{(option) => (
							<option
								value={option().value}
								disabled={option().disabled}
								selected={String(props.value ?? "") === String(option().value)}
							>
								{option().label}
							</option>
						)}
					</For>
				</Select>
			)}
		</FormField>
	);
};
