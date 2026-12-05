import { X } from "@lucide/solid";
import type { JSX } from "@solidjs/web";
import { createEffect, createUniqueId, omit, onSettled, Show } from "solid-js";
import { t } from "~/utils/i18n";
import { Button } from "./Button";

export interface DialogProps
	extends Omit<JSX.DialogHtmlAttributes<HTMLDialogElement>, "title"> {
	open: boolean;
	onClose: () => void;
	title?: JSX.Element;
	size?: "sm" | "md" | "lg" | "xl";
	footer?: JSX.Element;
	closeOnBackdrop?: boolean;
	closeOnEscape?: boolean;
	hideCloseButton?: boolean;
	bodyClass?: string;
}

export const Dialog = (props: DialogProps) => {
	const rest = omit(
		props,
		"open",
		"onClose",
		"title",
		"size",
		"footer",
		"closeOnBackdrop",
		"closeOnEscape",
		"hideCloseButton",
		"class",
		"bodyClass",
		"children",
		"ref",
	);

	let dialogEl: HTMLDialogElement | undefined;
	const titleId = createUniqueId();

	const syncOpen = (isOpen: boolean) => {
		if (!dialogEl) return;
		if (isOpen) {
			if (!dialogEl.open) {
				dialogEl.showModal();
			}
		} else if (dialogEl.open) {
			dialogEl.close();
		}
	};

	createEffect(
		() => Boolean(props.open),
		(isOpen) => {
			syncOpen(isOpen);
		},
	);

	onSettled(() => {
		syncOpen(Boolean(props.open));
		return () => {
			if (dialogEl?.open) {
				dialogEl.close();
			}
		};
	});

	return (
		<dialog
			{...rest}
			ref={[(el) => (dialogEl = el), props.ref]}
			aria-labelledby={props.title ? titleId : undefined}
			data-state={props.open ? "open" : "closed"}
			class={[
				"pt-dialog",
				props.size ? `pt-dialog--${props.size}` : undefined,
				props.class,
			]}
			onCancel={(e) => {
				e.preventDefault();
				if (props.closeOnEscape ?? true) {
					props.onClose();
				}
			}}
			onKeyDown={(e) => {
				if (e.key === "Escape" && (props.closeOnEscape ?? true)) {
					e.preventDefault();
					props.onClose();
				}
			}}
			onClick={(e) => {
				if ((props.closeOnBackdrop ?? true) && e.target === dialogEl) {
					props.onClose();
				}
			}}
		>
			<Show when={props.title || !props.hideCloseButton}>
				<header class="pt-dialog__header">
					<Show when={props.title} fallback={<span />}>
						<h2 id={titleId} class="pt-dialog__title">
							{props.title}
						</h2>
					</Show>
					<Show when={!props.hideCloseButton}>
						<Button
							variant="ghost"
							size="sm"
							iconOnly
							circle
							onClick={() => props.onClose()}
							aria-label={t("common.close")}
						>
							<X size={16} strokeWidth={1.75} aria-hidden="true" />
						</Button>
					</Show>
				</header>
			</Show>

			<div class={["pt-dialog__body", props.bodyClass]}>{props.children}</div>

			<Show when={props.footer}>
				<footer class="pt-dialog__footer">{props.footer}</footer>
			</Show>
		</dialog>
	);
};
