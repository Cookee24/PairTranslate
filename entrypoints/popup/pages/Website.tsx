import { Globe, Plus, Trash2 } from "@lucide/solid";
import { createMemo, Show } from "solid-js";
import { Button } from "~/components/Button";
import { EmptyState } from "~/components/Card";
import { Tooltip } from "~/components/Tooltip";
import { WebsiteRuleEditor } from "~/components/website-rule/Editor";
import { useSettings } from "~/hooks/settings";
import { matchWebsiteRule } from "~/utils/domain-matcher";
import { t } from "~/utils/i18n";

interface WebsiteProps {
	domain: string;
}

const buildDefaultPattern = (domain: string): string => {
	if (!domain) return "";
	const parts = domain.split(".");
	if (parts.length > 2) {
		return `*.${parts.slice(-2).join(".")}`;
	}
	return domain;
};

export default (props: WebsiteProps) => {
	const { settings, updateSettings } = useSettings();

	const matchedIndex = createMemo(() => {
		if (!props.domain) return null;
		return matchWebsiteRule(settings.websiteRules, props.domain);
	});

	const handleAddRule = () => {
		const pattern = buildDefaultPattern(props.domain);
		updateSettings((draft) => {
			draft.websiteRules.push({
				urlPatterns: pattern ? [pattern] : [],
			});
		});
	};

	const handleDeleteRule = () => {
		const idx = matchedIndex();
		if (idx === null) return;
		updateSettings((draft) => {
			draft.websiteRules.splice(idx, 1);
		});
	};

	return (
		<div class="pt-stack">
			<div class="pt-popup-domain-bar">
				<span class="pt-popup-domain-bar__host">
					<Globe size={14} strokeWidth={1.75} aria-hidden="true" />
					<span class="pt-truncate">{props.domain || "—"}</span>
				</span>

				<Show
					when={matchedIndex() !== null}
					fallback={
						<Tooltip tip={t("websiteRule.addRule")} position="left">
							<Button
								size="xs"
								variant="primary"
								iconOnly
								aria-label={t("websiteRule.addRule")}
								onClick={handleAddRule}
							>
								<Plus size={14} strokeWidth={1.75} aria-hidden="true" />
							</Button>
						</Tooltip>
					}
				>
					<Tooltip tip={t("websiteRule.deleteRule")} position="left">
						<Button
							size="xs"
							variant="danger"
							iconOnly
							aria-label={t("websiteRule.deleteRule")}
							onClick={handleDeleteRule}
						>
							<Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
						</Button>
					</Tooltip>
				</Show>
			</div>

			<Show
				when={(() => {
					const idx = matchedIndex();
					return idx !== null ? { idx } : undefined;
				})()}
				fallback={
					<EmptyState
						icon={<Globe size={24} strokeWidth={1.75} aria-hidden="true" />}
						title={t("options.websiteRules.noRulesConfigured")}
						description={t("options.websiteRules.noRulesDesc")}
						action={
							<Button variant="primary" size="sm" onClick={handleAddRule}>
								<Plus size={14} strokeWidth={1.75} aria-hidden="true" />
								<span>{t("websiteRule.addRule")}</span>
							</Button>
						}
					/>
				}
			>
				{(entry) => (
					<Show when={settings.websiteRules[entry().idx]}>
						{(rule) => (
							<WebsiteRuleEditor
								s={rule()}
								onSave={(updated) => {
									updateSettings((draft) => {
										draft.websiteRules[entry().idx] = updated;
									});
								}}
							/>
						)}
					</Show>
				)}
			</Show>
		</div>
	);
};
