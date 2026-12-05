import { createUniqueId, omit } from "solid-js";
import { Input, type InputProps } from "~/components/Input";
import { FormField } from "./FormField";

export interface NumberInputProps
	extends Omit<InputProps, "type" | "error" | "id"> {
	id?: string;
	label?: string;
	helperText?: string;
	error?: string;
	required?: boolean;
	hint?: string;
	onValueChange?: (value: number) => void;
}

export const NumberInput = (props: NumberInputProps) => {
	const inputProps = omit(
		props,
		"id",
		"label",
		"helperText",
		"error",
		"required",
		"hint",
		"class",
		"wrapperClass",
		"onValueChange",
		"onInput",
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
			hint={props.hint}
			class={props.class}
		>
			{(ctx) => (
				<Input
					{...inputProps}
					id={ctx.id}
					type="number"
					wrapperClass={props.wrapperClass}
					error={Boolean(props.error)}
					aria-describedby={ctx.describedBy}
					onInput={(e) => {
						if (typeof props.onInput === "function") {
							props.onInput(e);
						}
						if (props.onValueChange) {
							const raw = e.currentTarget.value.trim();
							if (raw !== "") {
								const parsed = Number(raw);
								if (!Number.isNaN(parsed)) {
									props.onValueChange(parsed);
								}
							}
						}
					}}
				/>
			)}
		</FormField>
	);
};
