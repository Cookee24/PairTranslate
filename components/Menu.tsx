import type { JSX } from "@solidjs/web";
import { createEffect, createSignal, For, omit, Show } from "solid-js";
import { clickOutside } from "~/hooks/interactions";

export interface MenuItem {
	id: string | number;
	label: JSX.Element;
	icon?: JSX.Element;
	disabled?: boolean;
	active?: boolean;
	onClick?: () => void;
}

export interface MenuProps extends JSX.HTMLAttributes<HTMLUListElement> {
	items?: readonly MenuItem[];
	orientation?: "vertical" | "horizontal";
	size?: "sm" | "md";
	onItemSelect?: (item: MenuItem) => void;
}

export const Menu = (props: MenuProps) => {
	const rest = omit(
		props,
		"items",
		"orientation",
		"size",
		"onItemSelect",
		"class",
		"children",
	);

	return (
		<ul
			{...rest}
			role={props.role ?? "menu"}
			class={[
				"pt-menu",
				props.orientation === "horizontal" ? "pt-menu--horizontal" : undefined,
				props.size === "sm" ? "pt-menu--sm" : undefined,
				props.class,
			]}
		>
			<Show when={props.items} fallback={props.children}>
				{(items) => (
					<For each={items()} keyed={false}>
						{(item) => (
							<li class="pt-menu__item" role="none">
								<button
									type="button"
									role="menuitem"
									disabled={item().disabled}
									class={[
										"pt-menu__button",
										{ "pt-menu__button--active": Boolean(item().active) },
									]}
									onClick={() => {
										const current = item();
										if (current.disabled) return;
										current.onClick?.();
										props.onItemSelect?.(current);
									}}
								>
									<Show when={item().icon}>{item().icon}</Show>
									<span>{item().label}</span>
								</button>
							</li>
						)}
					</For>
				)}
			</Show>
		</ul>
	);
};

export interface DropdownMenuProps extends JSX.HTMLAttributes<HTMLDivElement> {
	trigger: (controls: { open: boolean; toggle: () => void }) => JSX.Element;
	items: readonly MenuItem[];
	align?: "start" | "end";
	closeOnSelect?: boolean;
}

export const DropdownMenu = (props: DropdownMenuProps) => {
	const rest = omit(
		props,
		"trigger",
		"items",
		"align",
		"closeOnSelect",
		"class",
	);
	const [open, setOpen] = createSignal(false);

	const outsideRef = clickOutside(() => setOpen(false), open);

	createEffect(open, (isOpen) => {
		if (!isOpen) return;
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				setOpen(false);
			}
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	});

	return (
		<div {...rest} ref={outsideRef} class={["pt-dropdown", props.class]}>
			{props.trigger({
				get open() {
					return open();
				},
				toggle: () => setOpen((prev) => !prev),
			})}
			<Show when={open()}>
				<div
					class={[
						"pt-dropdown__panel",
						props.align === "end" ? "pt-dropdown__panel--end" : undefined,
					]}
				>
					<Menu
						items={props.items}
						onItemSelect={() => {
							if (props.closeOnSelect ?? true) {
								setOpen(false);
							}
						}}
					/>
				</div>
			</Show>
		</div>
	);
};
