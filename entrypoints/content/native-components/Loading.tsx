import { t } from "~/utils/i18n";

export const NativeLoading = () => (
	<span
		role="status"
		aria-label={t("common.loading")}
		style={{
			display: "inline-flex",
			"align-items": "center",
			gap: "4px",
			opacity: "0.72",
			"font-size": "0.875em",
			"vertical-align": "baseline",
		}}
	>
		<svg
			width="14"
			height="14"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<path d="M21 12a9 9 0 1 1-6.219-8.56">
				<animateTransform
					attributeName="transform"
					type="rotate"
					from="0 12 12"
					to="360 12 12"
					dur="0.8s"
					repeatCount="indefinite"
				/>
			</path>
		</svg>
	</span>
);
