import {
	Cpu,
	Languages,
	MousePointerClick,
	Server,
	Shield,
	SlidersHorizontal,
	Wrench,
	X,
} from "@lucide/solid";
import type { JSX } from "@solidjs/web";
import { createMemo, For, Show } from "solid-js";
import { Button } from "~/components/Button";
import type { OptionsRoute } from "~/hooks/hash-route";
import { useSettings } from "~/hooks/settings";
import { t } from "~/utils/i18n";

declare const __APP_VERSION__: string;

export interface NavProps {
	activeRoute: OptionsRoute;
	onNavigate: (route: OptionsRoute) => void;
	mobileOpen: boolean;
	onCloseMobile: () => void;
}

interface NavGroup {
	label: () => string;
	items: {
		id: OptionsRoute;
		label: () => string;
		icon: () => JSX.Element;
	}[];
}

const NAV_GROUPS: NavGroup[] = [
	{
		label: () => t("options.nav.groupPreferences"),
		items: [
			{
				id: "general",
				label: () => t("nav.general"),
				icon: () => (
					<SlidersHorizontal size={16} strokeWidth={1.75} aria-hidden="true" />
				),
			},
			{
				id: "translation",
				label: () => t("nav.translation"),
				icon: () => (
					<Languages size={16} strokeWidth={1.75} aria-hidden="true" />
				),
			},
			{
				id: "interactions",
				label: () => t("nav.interactions"),
				icon: () => (
					<MousePointerClick size={16} strokeWidth={1.75} aria-hidden="true" />
				),
			},
		],
	},
	{
		label: () => t("options.nav.groupEngines"),
		items: [
			{
				id: "services",
				label: () => t("nav.services"),
				icon: () => <Server size={16} strokeWidth={1.75} aria-hidden="true" />,
			},
			{
				id: "website-rules",
				label: () => t("nav.websiteRules"),
				icon: () => <Shield size={16} strokeWidth={1.75} aria-hidden="true" />,
			},
		],
	},
	{
		label: () => t("options.nav.groupSystem"),
		items: [
			{
				id: "system",
				label: () => t("nav.system"),
				icon: () => <Wrench size={16} strokeWidth={1.75} aria-hidden="true" />,
			},
		],
	},
];

export default (props: NavProps) => {
	const { saving, error } = useSettings();

	const statusInfo = createMemo(() => {
		const err = error();
		if (err) {
			return { variant: "error" as const, label: err };
		}
		if (saving()) {
			return { variant: "saving" as const, label: t("common.saving") };
		}
		return { variant: "saved" as const, label: t("common.allChangesSaved") };
	});

	return (
		<>
			<Show when={props.mobileOpen}>
				<button
					type="button"
					tabindex={-1}
					class="pt-sidebar-backdrop"
					aria-label={t("options.nav.closeMenu")}
					onClick={() => props.onCloseMobile()}
				/>
			</Show>

			<aside
				aria-label={t("settings.title")}
				class={["pt-sidebar", { "pt-sidebar--open": props.mobileOpen }]}
			>
				<div class="pt-sidebar__header">
					<div class="pt-sidebar__brand-row">
						<div class="pt-sidebar__brand">
							<span class="pt-sidebar__logo" aria-hidden="true">
								<Cpu size={16} strokeWidth={1.75} />
							</span>
							<div class="pt-stack pt-stack--xs">
								<span class="pt-sidebar__title">{t("meta.name")}</span>
								<span class="pt-sidebar__version">v{__APP_VERSION__}</span>
							</div>
						</div>

						<Button
							size="xs"
							variant="ghost"
							iconOnly
							class="pt-sidebar__close"
							aria-label={t("options.nav.closeMenu")}
							onClick={() => props.onCloseMobile()}
						>
							<X size={16} strokeWidth={1.75} aria-hidden="true" />
						</Button>
					</div>

					<div
						class={[
							"pt-status-pill",
							`pt-status-pill--${statusInfo().variant}`,
						]}
						role="status"
					>
						<span class="pt-status-pill__dot" aria-hidden="true" />
						<span class="pt-truncate">{statusInfo().label}</span>
					</div>
				</div>

				<nav class="pt-sidebar__nav">
					<For each={NAV_GROUPS} keyed={false}>
						{(group) => (
							<div class="pt-sidebar__group">
								<span class="pt-sidebar__group-label">{group().label()}</span>
								<For each={group().items} keyed={false}>
									{(item) => {
										const isActive = () => props.activeRoute === item().id;
										return (
											<a
												href={`#/${item().id}`}
												data-section={item().id}
												aria-current={isActive() ? "page" : undefined}
												class={[
													"pt-sidebar__link",
													{ "pt-sidebar__link--active": isActive() },
												]}
												onClick={(e) => {
													e.preventDefault();
													props.onNavigate(item().id);
												}}
											>
												{item().icon()}
												<span>{item().label()}</span>
											</a>
										);
									}}
								</For>
							</div>
						)}
					</For>
				</nav>
			</aside>
		</>
	);
};
