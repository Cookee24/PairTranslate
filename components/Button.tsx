import type { JSX } from "@solidjs/web";
import { omit, Show } from "solid-js";
import { Spinner } from "./Spinner";

export type ButtonVariant =
	| "primary"
	| "secondary"
	| "outline"
	| "ghost"
	| "danger"
	| "success"
	| "warning";

export type ButtonSize = "xs" | "sm" | "md" | "lg";

export interface ButtonProps
	extends JSX.ButtonHTMLAttributes<HTMLButtonElement> {
	variant?: ButtonVariant;
	size?: ButtonSize;
	iconOnly?: boolean;
	circle?: boolean;
	full?: boolean;
	loading?: boolean;
}

export const Button = (props: ButtonProps) => {
	const rest = omit(
		props,
		"variant",
		"size",
		"iconOnly",
		"circle",
		"full",
		"loading",
		"disabled",
		"type",
		"class",
		"children",
	);

	return (
		<button
			{...rest}
			type={props.type ?? "button"}
			disabled={Boolean(props.disabled || props.loading)}
			aria-busy={props.loading ? "true" : undefined}
			class={[
				"pt-btn",
				props.variant ? `pt-btn--${props.variant}` : undefined,
				`pt-btn--${props.size ?? "md"}`,
				{
					"pt-btn--icon": Boolean(props.iconOnly),
					"pt-btn--circle": Boolean(props.circle),
					"pt-btn--full": Boolean(props.full),
				},
				props.class,
			]}
		>
			<Show when={props.loading}>
				<Spinner size="xs" aria-hidden="true" />
			</Show>
			{props.children}
		</button>
	);
};

export interface ButtonGroupProps extends JSX.HTMLAttributes<HTMLDivElement> {}

export const ButtonGroup = (props: ButtonGroupProps) => {
	const rest = omit(props, "class");
	return <div {...rest} class={["pt-btn-group", props.class]} />;
};
