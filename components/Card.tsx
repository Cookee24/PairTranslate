import type { JSX } from "@solidjs/web";
import { omit, Show } from "solid-js";

export interface CardProps extends JSX.HTMLAttributes<HTMLDivElement> {
	variant?: "default" | "subtle";
	interactive?: boolean;
	compact?: boolean;
}

export const Card = (props: CardProps) => {
	const rest = omit(props, "variant", "interactive", "compact", "class");
	return (
		<div
			{...rest}
			class={[
				"pt-card",
				{
					"pt-card--subtle": props.variant === "subtle",
					"pt-card--interactive": Boolean(props.interactive),
					"pt-card--compact": Boolean(props.compact),
				},
				props.class,
			]}
		/>
	);
};

export const CardHeader = (props: JSX.HTMLAttributes<HTMLDivElement>) => {
	const rest = omit(props, "class");
	return <div {...rest} class={["pt-card__header", props.class]} />;
};

export interface CardTitleProps extends JSX.HTMLAttributes<HTMLHeadingElement> {
	as?: "h2" | "h3" | "h4";
}

export const CardTitle = (props: CardTitleProps) => {
	const rest = omit(props, "as", "class");
	// Use consistent semantic heading level without branching outside tracking
	return <h3 {...rest} class={["pt-card__title", props.class]} />;
};

export const CardBody = (props: JSX.HTMLAttributes<HTMLDivElement>) => {
	const rest = omit(props, "class");
	return <div {...rest} class={["pt-card__body", props.class]} />;
};

export const CardFooter = (props: JSX.HTMLAttributes<HTMLDivElement>) => {
	const rest = omit(props, "class");
	return <div {...rest} class={["pt-card__footer", props.class]} />;
};

export const Divider = (props: JSX.HTMLAttributes<HTMLHRElement>) => {
	const rest = omit(props, "class");
	return <hr {...rest} class={["pt-divider", props.class]} />;
};

export interface EmptyStateProps
	extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "title"> {
	icon?: JSX.Element;
	title: JSX.Element;
	description?: JSX.Element;
	action?: JSX.Element;
}

export const EmptyState = (props: EmptyStateProps) => {
	const rest = omit(props, "icon", "title", "description", "action", "class");
	return (
		<div {...rest} class={["pt-empty-state", props.class]}>
			<Show when={props.icon}>
				<div class="pt-empty-state__icon">{props.icon}</div>
			</Show>
			<div class="pt-empty-state__title">{props.title}</div>
			<Show when={props.description}>
				<p class="pt-empty-state__desc">{props.description}</p>
			</Show>
			<Show when={props.action}>
				<div>{props.action}</div>
			</Show>
		</div>
	);
};
