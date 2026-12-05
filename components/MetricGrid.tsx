import type { JSX } from "@solidjs/web";
import { omit, Show } from "solid-js";

export const MetricGrid = (props: JSX.HTMLAttributes<HTMLDivElement>) => {
	const rest = omit(props, "class");
	return <div {...rest} class={["pt-metric-grid", props.class]} />;
};

export interface MetricItemProps extends JSX.HTMLAttributes<HTMLDivElement> {
	label: JSX.Element;
	value: JSX.Element;
	hint?: JSX.Element;
	override?: boolean;
}

export const MetricItem = (props: MetricItemProps) => {
	const rest = omit(props, "label", "value", "hint", "override", "class");
	return (
		<div {...rest} class={["pt-metric-grid__item", props.class]}>
			<span class="pt-metric-grid__label">{props.label}</span>
			<span
				class={[
					"pt-metric-grid__value",
					{ "pt-metric-grid__value--override": Boolean(props.override) },
				]}
			>
				{props.value}
			</span>
			<Show when={props.hint}>
				<span class="pt-metric-grid__hint">{props.hint}</span>
			</Show>
		</div>
	);
};
