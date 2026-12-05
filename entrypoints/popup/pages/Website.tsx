import { ChevronDown, ExternalLink, Globe, Plus, Trash2 } from "@lucide/solid";
import { createMemo, createSignal, Show } from "solid-js";
import { Badge } from "~/components/Badge";
import { Button } from "~/components/Button";
import { EmptyState } from "~/components/Card";
import { SegmentedControl } from "~/components/SegmentedControl";
import { Tooltip } from "~/components/Tooltip";
import { WebsiteRuleEditor } from "~/components/website-rule/Editor";
import { useSettings } from "~/hooks/settings";
import { matchWebsiteRule } from "~/utils/domain-matcher";
import { t } from "~/utils/i18n";
import { openOptionsPage } from "~/utils/options-page";
import type { WebsiteRuleSettings } from "~/utils/settings/def";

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

const toTriState = (val: boolean | undefined): "default" | "true" | "false" =>
	val === undefined ? "default" : val ? "true" : "false";

const fromTriState = (val: string): boolean | undefined =>
	val === "default" ? undefined : val === "true";

export default (props: WebsiteProps) => {
	const { settings, updateSettings } = useSettings();
	const [moreOpen, setMoreOpen] = createSignal(false);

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

	const mutateMatchedRule = (
		idx: number,
		mutator: (draft: WebsiteRuleSettings) => void,
	) => {
		updateSettings((draft) => {
			const target = draft.websiteRules[idx];
			if (target) mutator(target);
		});
	};

	return (
		<div class="pt-stack pt-stack--sm">
			<div class="pt-popup-domain-bar">
				<div class="pt-row pt-grow pt-truncate">
					<span class="pt-popup-domain-bar__host">
						<Globe size={14} strokeWidth={1.75} aria-hidden="true" />
						<span class="pt-truncate">{props.domain || "—"}</span>
					</span>
					<Badge
						size="xs"
						variant={matchedIndex() !== null ? "accent" : "neutral"}
					>
						{matchedIndex() !== null
							? t("popup.website.matchedRule")
							: t("popup.website.noRuleYet")}
					</Badge>
				</div>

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
								<span>{t("popup.website.createRule")}</span>
							</Button>
						}
					/>
				}
			>
				{(entry) => (
					<Show when={settings.websiteRules[entry().idx]}>
						{(rule) => (
							<div class="pt-stack pt-stack--sm">
								<section class="pt-popup-card">
									<div class="pt-popup-site-field">
										<span class="pt-popup-site-field__label">
											{t("websiteRule.enableTranslation")}
										</span>
										<SegmentedControl
											size="sm"
											full
											aria-label={t("websiteRule.enableTranslation")}
											value={toTriState(rule().enableTranslation)}
											onChange={(val) =>
												mutateMatchedRule(entry().idx, (draft) => {
													draft.enableTranslation = fromTriState(val);
												})
											}
											options={[
												{
													value: "default",
													label: t("popup.website.globalManual"),
												},
												{ value: "true", label: t("common.turnOn") },
												{ value: "false", label: t("common.turnOff") },
											]}
										/>
									</div>

									<div class="pt-popup-site-field">
										<span class="pt-popup-site-field__label">
											{t("websiteRule.translationMode")}
										</span>
										<SegmentedControl
											size="sm"
											full
											aria-label={t("websiteRule.translationMode")}
											value={rule().translateMode ?? "default"}
											onChange={(val) =>
												mutateMatchedRule(entry().idx, (draft) => {
													draft.translateMode =
														val === "default"
															? undefined
															: (val as "parallel" | "replace");
												})
											}
											options={[
												{ value: "default", label: t("common.globalDefault") },
												{
													value: "parallel",
													label: t("websiteRule.modeParallel"),
												},
												{
													value: "replace",
													label: t("websiteRule.modeReplace"),
												},
											]}
										/>
									</div>

									<div class="pt-popup-site-field">
										<span class="pt-popup-site-field__label">
											{t("settings.basic.floatingBallEnabled")}
										</span>
										<SegmentedControl
											size="sm"
											full
											aria-label={t("settings.basic.floatingBallEnabled")}
											value={toTriState(rule().floatingBallEnabled)}
											onChange={(val) =>
												mutateMatchedRule(entry().idx, (draft) => {
													draft.floatingBallEnabled = fromTriState(val);
												})
											}
											options={[
												{ value: "default", label: t("common.globalDefault") },
												{ value: "true", label: t("common.show") },
												{ value: "false", label: t("common.hide") },
											]}
										/>
									</div>
								</section>

								<div
									class={[
										"pt-disclosure",
										{ "pt-disclosure--open": moreOpen() },
									]}
								>
									<button
										type="button"
										class="pt-disclosure__trigger"
										aria-expanded={moreOpen() ? "true" : "false"}
										onClick={() => setMoreOpen((prev) => !prev)}
									>
										<span>
											{t("popup.website.moreSettings")} (
											{rule().urlPatterns.length})
										</span>
										<ChevronDown
											size={14}
											strokeWidth={1.75}
											class="pt-disclosure__chevron"
											aria-hidden="true"
										/>
									</button>

									<Show when={moreOpen()}>
										<div class="pt-disclosure__body">
											<WebsiteRuleEditor
												s={rule()}
												onSave={(updated) => {
													updateSettings((draft) => {
														draft.websiteRules[entry().idx] = updated;
													});
												}}
											/>
										</div>
									</Show>
								</div>

								<div class="pt-popup-footer-link">
									<Button
										size="xs"
										variant="ghost"
										onClick={() => {
											void openOptionsPage("website-rules").then(() =>
												window.close(),
											);
										}}
									>
										<span>{t("popup.website.manageAllRules")}</span>
										<ExternalLink
											size={12}
											strokeWidth={1.75}
											aria-hidden="true"
										/>
									</Button>
								</div>
							</div>
						)}
					</Show>
				)}
			</Show>
		</div>
	);
};
