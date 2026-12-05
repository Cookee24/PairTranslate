import type { JSX } from "@solidjs/web";
import { For, omit, Show } from "solid-js";

export interface SegmentedOption<T extends string = string> {
	value: T;
	label: JSX.Element;
	icon?: JSX.Element;
	disabled?: boolean;
	title?: string;
}

export interface SegmentedControlProps<T extends string = string>
	extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "onChange"> {
	options: readonly SegmentedOption<T>[];
	value: T;
	onChange: (value: T) => void;
	role?: "group" | "tablist";
	size?: "sm" | "md";
	full?: boolean;
}

export function SegmentedControl<T extends string = string>(
	props: SegmentedControlProps<T>,
) {
	const rest = omit(
		props,
		"options",
		"value",
		"onChange",
		"role",
		"size",
		"full",
		"class",
	);

	return (
		<div
			{...rest}
			role={props.role ?? "group"}
			class={[
				"pt-segmented",
				props.size === "sm" ? "pt-segmented--sm" : undefined,
				{ "pt-segmented--full": Boolean(props.full) },
				props.class,
			]}
		>
			<For each={props.options} keyed={false}>
				{(option) => (
					<Show
						when={props.role === "tablist"}
						fallback={
							<button
								type="button"
								aria-pressed={props.value === option().value ? "true" : "false"}
								disabled={option().disabled}
								title={option().title}
								class={[
									"pt-segmented__item",
									{
										"pt-segmented__item--active":
											props.value === option().value,
									},
								]}
								onClick={() => props.onChange(option().value)}
							>
								<Show when={option().icon}>{option().icon}</Show>
								<span>{option().label}</span>
							</button>
						}
					>
						<button
							type="button"
							role="tab"
							aria-selected={props.value === option().value ? "true" : "false"}
							disabled={option().disabled}
							title={option().title}
							class={[
								"pt-segmented__item",
								{
									"pt-segmented__item--active": props.value === option().value,
								},
							]}
							onClick={() => props.onChange(option().value)}
						>
							<Show when={option().icon}>{option().icon}</Show>
							<span>{option().label}</span>
						</button>
					</Show>
				)}
			</For>
		</div>
	);
}
