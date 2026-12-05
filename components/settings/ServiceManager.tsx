import { Cpu, Pencil, Plus, Trash2 } from "@lucide/solid";
import type { JSX } from "@solidjs/web";
import { For, Show } from "solid-js";
import { Badge } from "~/components/Badge";
import { Button } from "~/components/Button";
import { Card, CardBody, EmptyState } from "~/components/Card";
import { SettingsCard } from "~/components/settings/SettingsCard";
import { t } from "~/utils/i18n";
import type { ServiceSettings } from "~/utils/settings/def";

export interface ServiceManagerProps<T extends ServiceSettings> {
	title: string;
	description?: string;
	navId?: string;
	services: [string, T][];
	onAddService: () => void;
	onEditService: (id: string) => void;
	onDeleteService: (id: string) => void;
	renderServiceCard: (id: string, service: T) => JSX.Element;
	addButtonText: string;
	emptyMessage: string;
	emptyDescription?: string;
	extraActions?: JSX.Element;
	icon?: JSX.Element;
}

export function ServiceManager<T extends ServiceSettings>(
	props: ServiceManagerProps<T>,
) {
	return (
		<SettingsCard
			title={props.title}
			subtitle={props.description}
			navId={props.navId}
			icon={props.icon}
			actions={
				<>
					{props.extraActions}
					<Button
						variant="primary"
						size="sm"
						onClick={() => props.onAddService()}
					>
						<Plus size={15} strokeWidth={1.75} aria-hidden="true" />
						<span>{props.addButtonText}</span>
					</Button>
				</>
			}
		>
			<Show
				when={props.services.length > 0}
				fallback={
					<EmptyState
						icon={<Cpu size={24} strokeWidth={1.75} aria-hidden="true" />}
						title={props.emptyMessage}
						description={props.emptyDescription}
						action={
							<Button
								variant="primary"
								size="sm"
								onClick={() => props.onAddService()}
							>
								<Plus size={15} strokeWidth={1.75} aria-hidden="true" />
								<span>{props.addButtonText}</span>
							</Button>
						}
					/>
				}
			>
				<div class="pt-service-list">
					<For each={props.services} keyed={false}>
						{(entry) => (
							<Card data-testid="service-card" interactive>
								<CardBody class="pt-service-card__body">
									<div class="pt-service-card__head">
										<div class="pt-service-card__identity">
											<div class="pt-service-card__icon" aria-hidden="true">
												{props.icon ?? <Cpu size={18} strokeWidth={1.75} />}
											</div>
											<div class="pt-service-card__title-group">
												<div class="pt-service-card__title-row">
													<h3
														class="pt-service-card__name"
														title={entry()[1].name}
													>
														{entry()[1].name}
													</h3>
													<Badge
														size="xs"
														variant="accent"
														class="pt-service-card__spec"
													>
														{entry()[1].apiSpec}
													</Badge>
												</div>
											</div>
										</div>
										<div class="pt-service-card__actions">
											<Button
												variant="ghost"
												size="sm"
												iconOnly
												onClick={() => props.onEditService(entry()[0])}
												aria-label={`${t("common.edit")}: ${entry()[1].name}`}
												title={t("common.edit")}
											>
												<Pencil
													size={14}
													strokeWidth={1.75}
													aria-hidden="true"
												/>
											</Button>
											<Button
												variant="ghost"
												size="sm"
												iconOnly
												onClick={() => props.onDeleteService(entry()[0])}
												aria-label={`${t("common.delete")}: ${entry()[1].name}`}
												title={t("common.delete")}
											>
												<Trash2
													size={14}
													strokeWidth={1.75}
													aria-hidden="true"
												/>
											</Button>
										</div>
									</div>

									{props.renderServiceCard(entry()[0], entry()[1])}
								</CardBody>
							</Card>
						)}
					</For>
				</div>
			</Show>
		</SettingsCard>
	);
}
