import {
	CircleAlert,
	CircleCheck,
	Info,
	TriangleAlert,
	X,
} from "@lucide/solid";
import type { JSX } from "@solidjs/web";
import { Match, omit, Show, Switch } from "solid-js";
import { t } from "~/utils/i18n";
import { Button } from "./Button";

export type AlertVariant =
	| "info"
	| "success"
	| "warning"
	| "danger"
	| "neutral";

export interface AlertProps
	extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "title"> {
	variant?: AlertVariant;
	size?: "sm" | "md" | "lg";
	title?: JSX.Element;
	description?: JSX.Element;
	icon?: JSX.Element | false;
	closable?: boolean;
	onClose?: () => void;
	actions?: JSX.Element;
}

const DefaultAlertIcon = (props: { variant: AlertVariant }) => (
	<Switch fallback={<Info size={16} strokeWidth={1.75} aria-hidden="true" />}>
		<Match when={props.variant === "success"}>
			<CircleCheck size={16} strokeWidth={1.75} aria-hidden="true" />
		</Match>
		<Match when={props.variant === "warning"}>
			<TriangleAlert size={16} strokeWidth={1.75} aria-hidden="true" />
		</Match>
		<Match when={props.variant === "danger"}>
			<CircleAlert size={16} strokeWidth={1.75} aria-hidden="true" />
		</Match>
	</Switch>
);

export const Alert = (props: AlertProps) => {
	const rest = omit(
		props,
		"variant",
		"size",
		"title",
		"description",
		"icon",
		"closable",
		"onClose",
		"actions",
		"class",
		"children",
	);

	return (
		<div
			{...rest}
			role={
				props.variant === "danger" || props.variant === "warning"
					? "alert"
					: "status"
			}
			class={[
				"pt-alert",
				`pt-alert--${props.variant ?? "info"}`,
				props.size && props.size !== "md"
					? `pt-alert--${props.size}`
					: undefined,
				props.class,
			]}
		>
			<Show when={props.icon !== false}>
				<span class="pt-alert__icon">
					<Show
						when={props.icon}
						fallback={<DefaultAlertIcon variant={props.variant ?? "info"} />}
					>
						{(customIcon) => customIcon()}
					</Show>
				</span>
			</Show>

			<div class="pt-alert__body">
				<Show when={props.title}>
					<div class="pt-alert__title">{props.title}</div>
				</Show>
				<Show when={props.description}>
					<div class="pt-alert__desc">{props.description}</div>
				</Show>
				{props.children}
			</div>

			<Show when={props.actions || props.closable}>
				<div class="pt-alert__actions">
					{props.actions}
					<Show when={props.closable}>
						<Button
							variant="ghost"
							size="xs"
							iconOnly
							onClick={() => props.onClose?.()}
							aria-label={t("common.close")}
						>
							<X size={14} strokeWidth={1.75} aria-hidden="true" />
						</Button>
					</Show>
				</div>
			</Show>
		</div>
	);
};
