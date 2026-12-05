import type { JSX } from "@solidjs/web";
import { omit, Show } from "solid-js";
import { Card, CardBody, CardHeader, CardTitle } from "~/components/Card";

export interface SettingsCardProps {
	title: string;
	subtitle?: string;
	navId?: string;
	actions?: JSX.Element;
	icon?: JSX.Element;
	children: JSX.Element;
	class?: string;
}

export const SettingsCard = (props: SettingsCardProps) => {
	const rest = omit(
		props,
		"title",
		"subtitle",
		"navId",
		"actions",
		"icon",
		"children",
		"class",
	);

	return (
		<Card {...rest} data-nav={props.navId} class={props.class}>
			<CardHeader>
				<div class="pt-stack pt-stack--xs pt-grow">
					<CardTitle as="h2">
						<Show when={props.icon}>{props.icon}</Show>
						<span>{props.title}</span>
					</CardTitle>
					<Show when={props.subtitle}>
						<p class="pt-text-xs pt-muted">{props.subtitle}</p>
					</Show>
				</div>
				<Show when={props.actions}>
					<div class="pt-row">{props.actions}</div>
				</Show>
			</CardHeader>
			<CardBody>{props.children}</CardBody>
		</Card>
	);
};
