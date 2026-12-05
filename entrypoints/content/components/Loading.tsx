import { CircleAlert } from "@lucide/solid";
import type { JSX } from "@solidjs/web";
import { omit, Show } from "solid-js";
import { Spinner } from "~/components/Spinner";
import { t } from "~/utils/i18n";

export interface ContentLoadingProps
	extends JSX.HTMLAttributes<HTMLDivElement> {
	len?: number;
	error?: string;
}

export const Loading = (props: ContentLoadingProps) => {
	const rest = omit(props, "len", "error", "class");

	return (
		<div
			{...rest}
			class={[
				"pt-loading-bar",
				{ "pt-loading-bar--error": Boolean(props.error) },
				props.class,
			]}
			role={props.error ? "alert" : "status"}
		>
			<Show
				when={props.error}
				fallback={
					<>
						<Spinner size="xs" variant="accent" />
						<span class="pt-tabular">
							↓ {props.len ?? 0} {t("common.loading")}
						</span>
					</>
				}
			>
				{(err) => (
					<>
						<CircleAlert size={14} strokeWidth={1.75} aria-hidden="true" />
						<span>{err()}</span>
					</>
				)}
			</Show>
		</div>
	);
};
