import { Activity, ListOrdered } from "@lucide/solid";
import { createMemo, Show } from "solid-js";
import { Badge } from "~/components/Badge";
import { Spinner } from "~/components/Spinner";
import { useProgressIndicator } from "~/hooks/progress-indicator";
import { useSettings } from "~/hooks/settings";
import { t } from "~/utils/i18n";

export default () => {
	const { settings } = useSettings();
	const { counter, modelId, status, enabled } = useProgressIndicator();

	const modelName = createMemo(() => {
		const id = modelId();
		return id ? settings.services[id]?.name : undefined;
	});

	const fillPercent = createMemo(() => {
		const s = status();
		if (!s) return 20;
		const total = s.running + s.queued;
		if (total <= 0) return 100;
		return Math.min(100, Math.max(15, Math.round((s.running / total) * 100)));
	});

	return (
		<Show when={enabled() && counter() > 0}>
			<div class="pt-progress-pill" role="status" aria-live="polite">
				<div
					class="pt-progress-pill__fill"
					style={{ width: `${fillPercent()}%` }}
				/>
				<div class="pt-progress-pill__inner">
					<span class="pt-progress-pill__model">
						<Spinner size="xs" variant="accent" />
						<span>{modelName() || t("common.processing")}</span>
					</span>

					<Show when={status()}>
						{(st) => (
							<div class="pt-progress-pill__metrics">
								<Badge
									size="xs"
									variant="accent"
									title={`${t("common.running")}: ${st().running}`}
								>
									<Activity size={11} strokeWidth={1.75} aria-hidden="true" />
									<span class="pt-tabular">{st().running}</span>
								</Badge>
								<Badge
									size="xs"
									variant="neutral"
									outline
									title={`${t("common.queue")}: ${st().queued}`}
								>
									<ListOrdered
										size={11}
										strokeWidth={1.75}
										aria-hidden="true"
									/>
									<span class="pt-tabular">{st().queued}</span>
								</Badge>
								<span class="pt-sr-only">
									{t("progress.activeSummary", [
										String(st().running),
										String(st().queued),
									])}
								</span>
							</div>
						)}
					</Show>
				</div>
			</div>
		</Show>
	);
};
