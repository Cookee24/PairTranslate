import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";

export interface FormGridProps extends JSX.HTMLAttributes<HTMLDivElement> {
	cols?: 1 | 2 | 3 | 4;
	gap?: "sm" | "md" | "lg";
}

export const FormGrid = (props: FormGridProps) => {
	const rest = omit(props, "cols", "gap", "class");

	return (
		<div
			{...rest}
			class={[
				"pt-form-grid",
				props.cols && props.cols > 1
					? `pt-form-grid--cols-${props.cols}`
					: undefined,
				`pt-form-grid--gap-${props.gap ?? "md"}`,
				props.class,
			]}
		/>
	);
};
