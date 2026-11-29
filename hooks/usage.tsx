import { createContext, type JSX, useContext } from "solid-js";
import type { TranslateUsage } from "~/utils/rpc";

export interface UsageReport {
	modelId: string;
	/** The paragraphs the request carried. */
	texts: string[];
	/** Provider token usage; absent for cache hits and traditional services. */
	usage?: TranslateUsage;
	cached: boolean;
}

type UsageReporter = (report: UsageReport) => void;

const UsageContext = createContext<UsageReporter>();

/**
 * Collects the token usage of the translation requests made below it. Pages
 * that don't show usage (content scripts) simply don't provide one.
 */
export function UsageProvider(props: {
	onReport: UsageReporter;
	children: JSX.Element;
}) {
	return (
		<UsageContext.Provider value={(report) => props.onReport(report)}>
			{props.children}
		</UsageContext.Provider>
	);
}

export function mightUseUsageReporter() {
	return useContext(UsageContext);
}
