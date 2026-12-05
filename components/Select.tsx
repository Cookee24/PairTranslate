import type { JSX } from "@solidjs/web";
import { createEffect, For, omit, Show } from "solid-js";

export interface SelectOption {
	value: string;
	label: string;
	disabled?: boolean;
}

export interface SelectProps
	extends Omit<JSX.SelectHTMLAttributes<HTMLSelectElement>, "size"> {
	options?: readonly SelectOption[];
	size?: "xs" | "sm" | "md" | "lg";
	variant?: "default" | "ghost";
	error?: boolean;
}

export const Select = (props: SelectProps) => {
	const rest = omit(
		props,
		"options",
		"size",
		"variant",
		"error",
		"class",
		"children",
		"value",
		"aria-invalid",
		"ref",
	);

	let selectEl: HTMLSelectElement | undefined;

	createEffect(
		() => [props.value, props.options, props.children] as const,
		([value]) => {
			if (!selectEl || value === undefined || value === null) return;
			const target = String(value);
			if (selectEl.value !== target) {
				selectEl.value = target;
			}
		},
	);

	return (
		<select
			{...rest}
			ref={[(el) => (selectEl = el), props.ref]}
			value={props.value ?? ""}
			aria-invalid={props.error ? "true" : props["aria-invalid"]}
			class={[
				"pt-select",
				props.size && props.size !== "md"
					? `pt-select--${props.size}`
					: undefined,
				{ "pt-select--ghost": props.variant === "ghost" },
				props.class,
			]}
		>
			<Show when={props.options} fallback={props.children}>
				{(opts) => (
					<For each={opts()} keyed={false}>
						{(opt) => (
							<option
								value={opt().value}
								disabled={opt().disabled}
								selected={String(props.value ?? "") === String(opt().value)}
							>
								{opt().label}
							</option>
						)}
					</For>
				)}
			</Show>
		</select>
	);
};
