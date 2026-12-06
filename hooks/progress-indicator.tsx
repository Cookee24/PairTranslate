import type { JSX } from "@solidjs/web";
import type { Accessor } from "solid-js";
import {
	createContext,
	createEffect,
	createMemo,
	createSignal,
	useContext,
} from "solid-js";
import { subscribeQueueStatus } from "~/utils/messaging";
import type { TranslateQueueStatus } from "~/utils/types";
import { useSettings } from "./settings";

export type ProgressIndicatorContextValue = {
	counter: Accessor<number>;
	modelId: Accessor<string | undefined>;
	status: Accessor<TranslateQueueStatus | undefined>;
	beginRequest(modelId: string): () => void;
	enabled: Accessor<boolean>;
};

const ProgressIndicatorContext =
	createContext<ProgressIndicatorContextValue | null>(null);

export function ProgressIndicatorProvider(props: { children: JSX.Element }) {
	const { settings } = useSettings();
	const [requests, setRequests] = createSignal<
		[key: symbol, modelId: string][]
	>([]);
	const [status, setStatus] = createSignal<TranslateQueueStatus>();
	const enabled = () => settings.general.progressIndicationEnabled;

	const beginRequest = (id: string) => {
		const key = Symbol();
		setRequests((prev) => [...prev, [key, id]]);
		return () => setRequests((prev) => prev.filter(([k]) => k !== key));
	};

	const activeModel = createMemo(() => {
		const reqs = requests();
		return reqs[reqs.length - 1]?.[1];
	});

	createEffect(activeModel, (currentModel) => {
		if (!currentModel) {
			setStatus(undefined);
			return;
		}

		setStatus(undefined);
		let cancelled = false;
		const subscription = subscribeQueueStatus(currentModel);

		void (async () => {
			try {
				for await (const update of subscription) {
					if (cancelled) break;
					setStatus(update);
				}
			} catch (error) {
				console.debug("Queue status subscription stopped", error);
			}
		})();

		return () => {
			cancelled = true;
			void subscription.return?.();
		};
	});

	const contextValue: ProgressIndicatorContextValue = {
		counter: () => requests().length,
		modelId: activeModel,
		status,
		beginRequest,
		enabled,
	};

	return (
		<ProgressIndicatorContext value={contextValue}>
			{props.children}
		</ProgressIndicatorContext>
	);
}

export function useProgressIndicator(): ProgressIndicatorContextValue {
	const context = useContext(ProgressIndicatorContext);
	if (!context) {
		throw new Error(
			"useProgressIndicator must be used within a ProgressIndicatorProvider",
		);
	}
	return context;
}

export function mightUseProgressIndicator(): ProgressIndicatorContextValue | null {
	return useContext(ProgressIndicatorContext);
}
