import {
	ArrowDown,
	ArrowUp,
	GlobeLock,
	Pencil,
	Plus,
	Trash2,
} from "@lucide/solid";
import { createEffect, createSignal, For, Show, snapshot } from "solid-js";
import { Badge } from "~/components/Badge";
import { Button } from "~/components/Button";
import { EmptyState } from "~/components/Card";
import { Dialog } from "~/components/Dialog";
import { SectionResetButton } from "~/components/settings/SectionResetButton";
import { Tooltip } from "~/components/Tooltip";
import { WebsiteRuleEditor } from "~/components/website-rule/Editor";
import { useSettings } from "~/hooks/settings";
import { t } from "~/utils/i18n";
import { generateWebsiteRuleSettings } from "~/utils/settings";
import type { WebsiteRuleSettings } from "~/utils/settings/def";
import { useWebsiteRuleManagement } from "../hooks/useWebsiteRuleManagement";

const cloneRule = (rule: WebsiteRuleSettings): WebsiteRuleSettings => {
	const raw = snapshot(rule);
	return {
		...raw,
		urlPatterns: [...raw.urlPatterns],
		translationStyle: raw.translationStyle
			? { ...raw.translationStyle }
			: undefined,
	};
};

export default (props: { navId: string }) => {
	const { settings, updateSettings } = useSettings();
	const [showConfirmClose, setShowConfirmClose] = createSignal(false);
	const [draftRule, setDraftRule] = createSignal<WebsiteRuleSettings>({
		urlPatterns: [],
	});
	const [initialSnapshot, setInitialSnapshot] = createSignal("");
	const [patternRequiredError, setPatternRequiredError] = createSignal("");

	const ruleMgmt = useWebsiteRuleManagement(
		() => settings.websiteRules,
		(mutator) =>
			updateSettings((draft) => {
				mutator(draft.websiteRules);
			}),
	);

	createEffect(
		() => [ruleMgmt.showModal(), ruleMgmt.editingRule()] as const,
		([isOpen, editing]) => {
			if (!isOpen) return;
			const seed: WebsiteRuleSettings = editing
				? cloneRule(editing[1])
				: { urlPatterns: [] };
			setDraftRule(seed);
			setInitialSnapshot(JSON.stringify(seed));
			setShowConfirmClose(false);
			setPatternRequiredError("");
		},
	);

	const isDirty = () => JSON.stringify(draftRule()) !== initialSnapshot();

	const handleAttemptClose = () => {
		if (isDirty()) {
			setShowConfirmClose(true);
		} else {
			ruleMgmt.handleCloseModal();
		}
	};

	const handleConfirmSave = () => {
		if (draftRule().urlPatterns.length === 0) {
			setPatternRequiredError(t("websiteRule.errorPatternsRequired"));
			return;
		}
		setPatternRequiredError("");
		ruleMgmt.handleSaveRule(draftRule());
		ruleMgmt.handleCloseModal();
	};

	const handleDiscardChanges = () => {
		setShowConfirmClose(false);
		ruleMgmt.handleCloseModal();
	};

	const handleReset = () => {
		updateSettings((draft) => {
			draft.websiteRules = generateWebsiteRuleSettings();
		});
	};

	return (
		<div class="pt-stack pt-stack--lg" data-section={props.navId}>
			<header class="pt-page-header">
				<div class="pt-page-header__text">
					<h1 class="pt-page-header__title">
						{t("options.websiteRules.title")}
					</h1>
					<p class="pt-page-header__subtitle">
						{t("options.websiteRules.description")}
					</p>
				</div>
				<div class="pt-page-header__actions">
					<SectionResetButton onReset={handleReset} />
					<Button
						variant="primary"
						size="sm"
						onClick={() => ruleMgmt.handleAddRule()}
					>
						<Plus size={15} strokeWidth={1.75} aria-hidden="true" />
						<span>{t("options.websiteRules.addRule")}</span>
					</Button>
				</div>
			</header>

			<Show
				when={ruleMgmt.rules().length > 0}
				fallback={
					<EmptyState
						icon={<GlobeLock size={24} strokeWidth={1.75} aria-hidden="true" />}
						title={t("options.websiteRules.noRulesConfigured")}
						description={t("options.websiteRules.noRulesDesc")}
						action={
							<Button
								variant="primary"
								size="sm"
								onClick={() => ruleMgmt.handleAddRule()}
							>
								<Plus size={15} strokeWidth={1.75} aria-hidden="true" />
								<span>{t("options.websiteRules.addRule")}</span>
							</Button>
						}
					/>
				}
			>
				<div class="pt-table-wrap">
					<table class="pt-table">
						<thead>
							<tr>
								<th>{t("options.websiteRules.urlPatterns")}</th>
								<th>{t("options.websiteRules.translationMode")}</th>
								<th>{t("options.websiteRules.languages")}</th>
								<th class="pt-table__actions">
									<span class="pt-sr-only">
										{`${t("common.edit")}/${t("common.delete")}`}
									</span>
								</th>
							</tr>
						</thead>
						<tbody>
							<For each={ruleMgmt.rules()} keyed={false}>
								{(entry) => (
									<tr>
										<td>
											<div class="pt-row">
												<Show
													when={entry()[1].urlPatterns.length > 0}
													fallback={
														<span class="pt-muted pt-text-xs">
															{t("websiteRule.noPatterns")}
														</span>
													}
												>
													<For each={entry()[1].urlPatterns} keyed={false}>
														{(pattern) => (
															<Badge size="xs" variant="accent" class="pt-mono">
																{pattern()}
															</Badge>
														)}
													</For>
												</Show>
											</div>
										</td>
										<td>
											<div class="pt-stack pt-stack--xs">
												<Show when={entry()[1].enableTranslation !== undefined}>
													<span class="pt-text-xs">
														{t("websiteRule.enableTranslation")}:{" "}
														<strong>
															{entry()[1].enableTranslation
																? t("common.yes")
																: t("common.no")}
														</strong>
													</span>
												</Show>
												<span class="pt-text-xs">
													{t("options.websiteRules.translationMode")}:{" "}
													<strong>
														{entry()[1].translateMode === "parallel"
															? t("websiteRule.modeParallel")
															: entry()[1].translateMode === "replace"
																? t("websiteRule.modeReplace")
																: t("common.globalDefault")}
													</strong>
												</span>
												<Show
													when={entry()[1].floatingBallEnabled !== undefined}
												>
													<span class="pt-text-xs">
														{t("settings.basic.floatingBallEnabled")}:{" "}
														<strong>
															{entry()[1].floatingBallEnabled
																? t("common.show")
																: t("common.hide")}
														</strong>
													</span>
												</Show>
												<Show
													when={(() => {
														const id = entry()[1].inTextTranslateModel;
														return id ? settings.services[id] : undefined;
													})()}
												>
													{(svc) => (
														<span class="pt-text-xs">
															{t("settings.translation.inTextTranslateModel")}:{" "}
															<strong>{svc().name}</strong>
														</span>
													)}
												</Show>
												<Show when={entry()[1].translateFullPage !== undefined}>
													<span class="pt-text-xs">
														{t("settings.translation.translateFullPage")}:{" "}
														<strong>
															{entry()[1].translateFullPage
																? t("settings.translation.fullPage")
																: t("settings.translation.visible")}
														</strong>
													</span>
												</Show>
											</div>
										</td>
										<td>
											<span class="pt-text-xs pt-mono">
												{entry()[1].sourceLang ||
													t("settings.translation.autoDetect")}{" "}
												→ {entry()[1].targetLang || t("common.globalDefault")}
											</span>
										</td>
										<td class="pt-table__actions">
											<div class="pt-row">
												<Tooltip tip={t("websiteRule.moveUp")}>
													<Button
														size="xs"
														variant="ghost"
														iconOnly
														disabled={entry()[0] === 0}
														aria-label={`${t("websiteRule.moveUp")} #${entry()[0] + 1}`}
														onClick={() =>
															ruleMgmt.handleMoveRule(entry()[0], -1)
														}
													>
														<ArrowUp
															size={14}
															strokeWidth={1.75}
															aria-hidden="true"
														/>
													</Button>
												</Tooltip>
												<Tooltip tip={t("websiteRule.moveDown")}>
													<Button
														size="xs"
														variant="ghost"
														iconOnly
														disabled={
															entry()[0] === ruleMgmt.rules().length - 1
														}
														aria-label={`${t("websiteRule.moveDown")} #${entry()[0] + 1}`}
														onClick={() =>
															ruleMgmt.handleMoveRule(entry()[0], 1)
														}
													>
														<ArrowDown
															size={14}
															strokeWidth={1.75}
															aria-hidden="true"
														/>
													</Button>
												</Tooltip>
												<Tooltip tip={t("common.edit")}>
													<Button
														size="xs"
														variant="ghost"
														iconOnly
														aria-label={`${t("common.edit")} #${entry()[0] + 1}`}
														onClick={() => ruleMgmt.handleEditRule(entry()[0])}
													>
														<Pencil
															size={14}
															strokeWidth={1.75}
															aria-hidden="true"
														/>
													</Button>
												</Tooltip>
												<Tooltip tip={t("common.delete")}>
													<Button
														size="xs"
														variant="ghost"
														iconOnly
														aria-label={`${t("common.delete")} #${entry()[0] + 1}`}
														onClick={() =>
															ruleMgmt.handleDeleteRule(entry()[0])
														}
													>
														<Trash2
															size={14}
															strokeWidth={1.75}
															aria-hidden="true"
														/>
													</Button>
												</Tooltip>
											</div>
										</td>
									</tr>
								)}
							</For>
						</tbody>
					</table>
				</div>
			</Show>

			<Dialog
				open={ruleMgmt.showModal()}
				onClose={handleAttemptClose}
				size="lg"
				title={
					ruleMgmt.editingRule()
						? t("options.websiteRules.editRule")
						: t("options.websiteRules.addRule")
				}
				footer={
					<>
						<Button variant="ghost" onClick={handleAttemptClose}>
							{t("common.cancel")}
						</Button>
						<Button variant="primary" onClick={handleConfirmSave}>
							{t("common.save")}
						</Button>
					</>
				}
			>
				<WebsiteRuleEditor
					s={draftRule()}
					patternRequiredError={patternRequiredError()}
					onSave={(next) => {
						setDraftRule(next);
						if (next.urlPatterns.length > 0 && patternRequiredError()) {
							setPatternRequiredError("");
						}
					}}
				/>
			</Dialog>

			<Dialog
				open={showConfirmClose()}
				onClose={() => setShowConfirmClose(false)}
				size="sm"
				title={t("options.websiteRules.unsavedChanges")}
				footer={
					<>
						<Button variant="ghost" onClick={() => setShowConfirmClose(false)}>
							{t("common.cancel")}
						</Button>
						<Button variant="danger" onClick={handleDiscardChanges}>
							{t("options.websiteRules.discardChanges")}
						</Button>
					</>
				}
			>
				<p class="pt-text-sm">{t("options.websiteRules.unsavedChangesDesc")}</p>
			</Dialog>
		</div>
	);
};
