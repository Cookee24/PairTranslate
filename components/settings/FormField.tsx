import type { JSX } from "@solidjs/web";
import { createMemo, createUniqueId, omit, Show } from "solid-js";

export interface FormFieldProps
	extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "children"> {
	label?: string;
	helperText?: string;
	error?: string;
	required?: boolean;
	disabled?: boolean;
	hint?: string;
	controlId?: string;
	isGroup?: boolean;
	"data-testid"?: string;
	children:
		| JSX.Element
		| ((ctx: { id: string; describedBy?: string }) => JSX.Element);
}

export const FormField = (props: FormFieldProps) => {
	const rest = omit(
		props,
		"label",
		"helperText",
		"error",
		"required",
		"disabled",
		"hint",
		"controlId",
		"isGroup",
		"class",
		"children",
	);

	const generatedId = createUniqueId();
	const errorId = createUniqueId();
	const helperId = createUniqueId();
	const resolvedId = createMemo(() => props.controlId ?? generatedId);
	const describedBy = createMemo(() => {
		if (props.error) return errorId;
		if (props.helperText) return helperId;
		return undefined;
	});

	const ctx = {
		get id() {
			return resolvedId();
		},
		get describedBy() {
			return describedBy();
		},
	};

	return (
		<div
			{...rest}
			class={[
				"pt-field",
				{ "pt-field--disabled": Boolean(props.disabled) },
				props.class,
			]}
		>
			<Show when={props.label || props.hint}>
				<div class="pt-field__head">
					<Show when={props.label}>
						<Show
							when={props.isGroup}
							fallback={
								<label for={resolvedId()} class="pt-field__label">
									<span>{props.label}</span>
									<Show when={props.required}>
										<span class="pt-field__required" aria-hidden="true">
											*
										</span>
									</Show>
								</label>
							}
						>
							<span id={resolvedId()} class="pt-field__label">
								<span>{props.label}</span>
								<Show when={props.required}>
									<span class="pt-field__required" aria-hidden="true">
										*
									</span>
								</Show>
							</span>
						</Show>
					</Show>
					<Show when={props.hint}>
						<span class="pt-field__hint">{props.hint}</span>
					</Show>
				</div>
			</Show>

			{typeof props.children === "function"
				? props.children(ctx)
				: props.children}

			<Show when={props.helperText && !props.error}>
				<p id={helperId} class="pt-field__hint">
					{props.helperText}
				</p>
			</Show>

			<Show when={props.error}>
				<p id={errorId} class="pt-field__error" role="alert">
					{props.error}
				</p>
			</Show>
		</div>
	);
};
