import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { t } from "~/utils/i18n";

export interface SpinnerProps extends JSX.HTMLAttributes<HTMLSpanElement> {
	size?: "xs" | "sm" | "md" | "lg" | "xl";
	variant?: "default" | "accent";
}

export const Spinner = (props: SpinnerProps) => {
	const rest = omit(props, "size", "variant", "class", "aria-label");

	return (
		<span
			{...rest}
			role="status"
			aria-label={props["aria-label"] ?? t("common.loading")}
			class={[
				"pt-spinner",
				`pt-spinner--${props.size ?? "md"}`,
				{ "pt-spinner--accent": props.variant === "accent" },
				props.class,
			]}
		/>
	);
};

export interface SkeletonProps extends JSX.HTMLAttributes<HTMLDivElement> {
	width?: string;
	height?: string;
}

export const Skeleton = (props: SkeletonProps) => {
	const rest = omit(props, "width", "height", "class", "style");

	return (
		<div
			{...rest}
			aria-hidden="true"
			class={["pt-skeleton", props.class]}
			style={{
				...(typeof props.style === "object" && props.style !== null
					? props.style
					: undefined),
				...(props.width !== undefined ? { width: props.width } : undefined),
				...(props.height !== undefined ? { height: props.height } : undefined),
			}}
		/>
	);
};
