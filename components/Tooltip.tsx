import type { JSX } from "@solidjs/web";
import { omit, Show } from "solid-js";

export interface TooltipProps extends JSX.HTMLAttributes<HTMLDivElement> {
	tip: string;
	position?: "top" | "bottom" | "left" | "right";
}

export const Tooltip = (props: TooltipProps) => {
	const rest = omit(props, "tip", "position", "class", "children");
	return (
		<div {...rest} class={["pt-tooltip-wrap", props.class]}>
			{props.children}
			<Show when={props.tip}>
				<span
					role="tooltip"
					class={["pt-tooltip", `pt-tooltip--${props.position ?? "top"}`]}
				>
					{props.tip}
				</span>
			</Show>
		</div>
	);
};
