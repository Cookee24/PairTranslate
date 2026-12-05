import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";

export type BadgeVariant =
	| "neutral"
	| "accent"
	| "success"
	| "warning"
	| "danger"
	| "info";

export interface BadgeProps extends JSX.HTMLAttributes<HTMLSpanElement> {
	variant?: BadgeVariant;
	size?: "xs" | "sm" | "md";
	outline?: boolean;
	pulse?: boolean;
}

export const Badge = (props: BadgeProps) => {
	const rest = omit(props, "variant", "size", "outline", "pulse", "class");

	return (
		<span
			{...rest}
			class={[
				"pt-badge",
				props.variant && props.variant !== "neutral"
					? `pt-badge--${props.variant}`
					: undefined,
				props.size ? `pt-badge--${props.size}` : undefined,
				{
					"pt-badge--outline": Boolean(props.outline),
					"pt-badge--pulse": Boolean(props.pulse),
				},
				props.class,
			]}
		/>
	);
};

export interface KbdProps extends JSX.HTMLAttributes<HTMLElement> {
	onAccent?: boolean;
}

export const Kbd = (props: KbdProps) => {
	const rest = omit(props, "onAccent", "class");
	return (
		<kbd
			{...rest}
			class={[
				"pt-kbd",
				{ "pt-kbd--on-accent": Boolean(props.onAccent) },
				props.class,
			]}
		/>
	);
};
