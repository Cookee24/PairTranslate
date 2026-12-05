import type { JSX } from "@solidjs/web";
import { omit, Show } from "solid-js";

export type InputSize = "xs" | "sm" | "md" | "lg";

export interface InputProps
	extends Omit<JSX.InputHTMLAttributes<HTMLInputElement>, "size"> {
	size?: InputSize;
	error?: boolean;
	icon?: JSX.Element;
	suffix?: JSX.Element;
	wrapperClass?: string;
}

export const Input = (props: InputProps) => {
	const rest = omit(
		props,
		"size",
		"error",
		"icon",
		"suffix",
		"class",
		"wrapperClass",
		"disabled",
		"aria-invalid",
	);

	return (
		<Show
			when={Boolean(props.icon || props.suffix)}
			fallback={
				<input
					{...rest}
					disabled={props.disabled}
					aria-invalid={props.error ? "true" : props["aria-invalid"]}
					class={[
						"pt-input",
						"pt-input--standalone",
						props.size && props.size !== "md"
							? `pt-input--${props.size}`
							: undefined,
						props.class,
					]}
				/>
			}
		>
			<div
				class={[
					"pt-input-wrap",
					props.size && props.size !== "md"
						? `pt-input-wrap--${props.size}`
						: undefined,
					{
						"pt-input-wrap--invalid": Boolean(props.error),
						"pt-input-wrap--disabled": Boolean(props.disabled),
					},
					props.wrapperClass,
					props.class,
				]}
			>
				<Show when={props.icon}>
					<span class="pt-input-wrap__icon">{props.icon}</span>
				</Show>
				<input
					{...rest}
					disabled={props.disabled}
					aria-invalid={props.error ? "true" : props["aria-invalid"]}
					class="pt-input"
				/>
				<Show when={props.suffix}>
					<span class="pt-input-wrap__suffix">{props.suffix}</span>
				</Show>
			</div>
		</Show>
	);
};

export interface TextareaProps
	extends JSX.TextareaHTMLAttributes<HTMLTextAreaElement> {
	error?: boolean;
}

export const Textarea = (props: TextareaProps) => {
	const rest = omit(props, "error", "class", "aria-invalid");
	return (
		<textarea
			{...rest}
			aria-invalid={props.error ? "true" : props["aria-invalid"]}
			class={["pt-textarea", props.class]}
		/>
	);
};
