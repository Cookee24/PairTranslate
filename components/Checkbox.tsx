import type { JSX } from "@solidjs/web";
import { createEffect, createUniqueId, omit, Show } from "solid-js";

export interface CheckboxProps
	extends Omit<JSX.InputHTMLAttributes<HTMLInputElement>, "type" | "size"> {
	label?: JSX.Element;
	hint?: JSX.Element;
	indeterminate?: boolean;
}

export const Checkbox = (props: CheckboxProps) => {
	const rest = omit(
		props,
		"label",
		"hint",
		"indeterminate",
		"id",
		"class",
		"ref",
	);
	const generatedId = createUniqueId();
	const inputId = () => props.id ?? generatedId;

	const CheckboxControl = () => {
		let inputEl: HTMLInputElement | undefined;

		createEffect(
			() => Boolean(props.indeterminate),
			(indeterminate) => {
				if (inputEl) {
					inputEl.indeterminate = indeterminate;
				}
			},
		);

		return (
			<input
				{...rest}
				id={inputId()}
				type="checkbox"
				ref={[(el) => (inputEl = el), props.ref]}
				class={["pt-checkbox", props.class]}
			/>
		);
	};

	return (
		<Show when={props.label || props.hint} fallback={<CheckboxControl />}>
			<div class="pt-check-row">
				<div class="pt-check-row__text">
					<Show when={props.label}>
						<label class="pt-check-row__label" for={inputId()}>
							{props.label}
						</label>
					</Show>
					<Show when={props.hint}>
						<span class="pt-check-row__hint">{props.hint}</span>
					</Show>
				</div>
				<CheckboxControl />
			</div>
		</Show>
	);
};
