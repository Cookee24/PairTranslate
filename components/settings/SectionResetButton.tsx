import { RotateCcw } from "@lucide/solid";
import { Button } from "~/components/Button";
import { t } from "~/utils/i18n";

export interface SectionResetButtonProps {
	onReset: () => void;
	confirmMessage?: string;
	disabled?: boolean;
	size?: "xs" | "sm" | "md";
}

export const SectionResetButton = (props: SectionResetButtonProps) => {
	const handleReset = () => {
		if (!confirm(props.confirmMessage ?? t("settings.sectionResetConfirm"))) {
			return;
		}
		props.onReset();
	};

	return (
		<Button
			variant="ghost"
			size={props.size ?? "sm"}
			disabled={props.disabled}
			onClick={handleReset}
		>
			<RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
			<span>{t("common.resetSection")}</span>
		</Button>
	);
};
