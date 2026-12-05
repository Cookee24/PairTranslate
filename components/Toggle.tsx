import type { JSX } from "@solidjs/web";
import { createUniqueId, omit, Show } from "solid-js";

export interface ToggleProps
	extends Omit<JSX.InputHTMLAttributes<HTMLInputElement>, "type" | "size"> {
	label?: JSX.Element;
	hint?: JSX.Element;
	size?: "sm" | "md";
	variant?: "accent" | "success" | "danger";
}

export const Toggle = (props: ToggleProps) => {
	const rest = omit(props, "label", "hint", "size", "variant", "id", "class");
	const generatedId = createUniqueId();
	const inputId = () => props.id ?? generatedId;

	const ToggleControl = () => (
		<input
			{...rest}
			id={inputId()}
			type="checkbox"
			role="switch"
			aria-checked={props.checked ? "true" : "false"}
			class={[
				"pt-toggle",
				props.size === "sm" ? "pt-toggle--sm" : undefined,
				props.variant && props.variant !== "accent"
					? `pt-toggle--${props.variant}`
					: undefined,
				props.class,
			]}
		/>
	);

	return (
		<Show when={props.label || props.hint} fallback={<ToggleControl />}>
			<div
				class={[
					"pt-check-row",
					{ "pt-check-row--disabled": Boolean(props.disabled) },
				]}
			>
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
				<ToggleControl />
			</div>
		</Show>
	);
};
