import { Bold, Highlighter, Italic, RotateCcw, Underline } from "@lucide/solid";
import { Show } from "solid-js";
import { Button, ButtonGroup } from "~/components/Button";
import { nextBackgroundColor } from "~/hooks/translation-style";
import { t } from "~/utils/i18n";
import type { TranslationStyleSettings } from "~/utils/settings/def";

export interface TranslationStyleControlsProps {
	value?: TranslationStyleSettings;
	onChange: (style: TranslationStyleSettings | undefined) => void;
	allowUnset?: boolean;
	showPreview?: boolean;
	disabled?: boolean;
	class?: string;
}

const DEFAULT_STYLE: TranslationStyleSettings = {
	bold: false,
	italic: false,
	underline: false,
};

export const TranslationStyleControls = (
	props: TranslationStyleControlsProps,
) => {
	const current = () => props.value ?? DEFAULT_STYLE;

	const updateField = <K extends keyof TranslationStyleSettings>(
		key: K,
		value: TranslationStyleSettings[K],
	) => {
		const next: TranslationStyleSettings = {
			...current(),
			[key]: value,
		};
		props.onChange(next);
	};

	const isCustomized = () => {
		const v = props.value;
		if (!v) return false;
		return Boolean(v.bold || v.italic || v.underline || v.background);
	};

	return (
		<div class={["pt-stack pt-stack--sm", props.class]}>
			<div class="pt-style-bar">
				<ButtonGroup>
					<Button
						size="sm"
						iconOnly
						disabled={props.disabled}
						variant={current().bold ? "primary" : "ghost"}
						aria-pressed={current().bold ? "true" : "false"}
						aria-label={t("settings.translation.styleBold")}
						title={t("settings.translation.styleBold")}
						onClick={() => updateField("bold", !current().bold)}
					>
						<Bold size={14} strokeWidth={1.75} aria-hidden="true" />
					</Button>
					<Button
						size="sm"
						iconOnly
						disabled={props.disabled}
						variant={current().italic ? "primary" : "ghost"}
						aria-pressed={current().italic ? "true" : "false"}
						aria-label={t("settings.translation.styleItalic")}
						title={t("settings.translation.styleItalic")}
						onClick={() => updateField("italic", !current().italic)}
					>
						<Italic size={14} strokeWidth={1.75} aria-hidden="true" />
					</Button>
					<Button
						size="sm"
						iconOnly
						disabled={props.disabled}
						variant={current().underline ? "primary" : "ghost"}
						aria-pressed={current().underline ? "true" : "false"}
						aria-label={t("settings.translation.styleUnderline")}
						title={t("settings.translation.styleUnderline")}
						onClick={() => updateField("underline", !current().underline)}
					>
						<Underline size={14} strokeWidth={1.75} aria-hidden="true" />
					</Button>
				</ButtonGroup>

				<Button
					size="sm"
					variant={current().background ? "secondary" : "outline"}
					disabled={props.disabled}
					aria-label={t("settings.translation.styleBackgroundDesc")}
					title={t("settings.translation.styleBackgroundDesc")}
					onClick={() =>
						updateField("background", nextBackgroundColor(current().background))
					}
				>
					<Highlighter size={14} strokeWidth={1.75} aria-hidden="true" />
					<span
						style={{
							width: "14px",
							height: "14px",
							"border-radius": "3px",
							border: "1px solid var(--pt-border-strong)",
							"background-color": current().background || "transparent",
						}}
						aria-hidden="true"
					/>
				</Button>

				<Show
					when={props.allowUnset && props.value !== undefined && isCustomized()}
				>
					<Button
						size="sm"
						variant="ghost"
						iconOnly
						disabled={props.disabled}
						aria-label={t("common.reset")}
						title={t("common.reset")}
						onClick={() => props.onChange(undefined)}
					>
						<RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
					</Button>
				</Show>
			</div>

			<Show when={props.showPreview}>
				<div class="pt-style-preview">
					<span class="pt-style-preview__label">
						{t("settings.translation.stylePreviewLabel")}
					</span>
					<p class="pt-style-preview__sample">
						<span>{t("settings.translation.stylePreviewOriginal")} </span>
						<span
							class="pt-style-preview__translated"
							style={{
								"font-weight": current().bold ? "600" : undefined,
								"font-style": current().italic ? "italic" : undefined,
								"text-decoration": current().underline
									? "underline"
									: undefined,
								"background-color": current().background || undefined,
							}}
						>
							{t("settings.translation.stylePreviewTranslated")}
						</span>
					</p>
				</div>
			</Show>
		</div>
	);
};
