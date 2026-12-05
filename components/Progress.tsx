import type { JSX } from "@solidjs/web";
import { createMemo, omit } from "solid-js";

export interface ProgressProps extends JSX.HTMLAttributes<HTMLDivElement> {
	value?: number;
	max?: number;
	variant?: "accent" | "success" | "warning" | "danger";
	indeterminate?: boolean;
}

export const Progress = (props: ProgressProps) => {
	const rest = omit(props, "value", "max", "variant", "indeterminate", "class");

	const isIndeterminate = createMemo(
		() => Boolean(props.indeterminate) || props.value === undefined,
	);

	const percent = createMemo(() => {
		if (isIndeterminate()) return undefined;
		const max = props.max ?? 100;
		if (max <= 0) return 0;
		return Math.min(100, Math.max(0, ((props.value ?? 0) / max) * 100));
	});

	return (
		<div
			{...rest}
			role="progressbar"
			aria-valuemin={0}
			aria-valuemax={props.max ?? 100}
			aria-valuenow={isIndeterminate() ? undefined : (props.value ?? 0)}
			class={[
				"pt-progress",
				{ "pt-progress--indeterminate": isIndeterminate() },
				props.class,
			]}
		>
			<div
				class={[
					"pt-progress__fill",
					props.variant && props.variant !== "accent"
						? `pt-progress__fill--${props.variant}`
						: undefined,
				]}
				style={percent() !== undefined ? { width: `${percent()}%` } : undefined}
			/>
		</div>
	);
};
