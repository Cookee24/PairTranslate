import type { JSX } from "@solidjs/web";
import {
	type Accessor,
	createContext,
	createMemo,
	createSignal,
	createStore,
	Loading,
	onSettled,
	reconcile,
	type Store,
	snapshot,
	untrack,
	useContext,
} from "solid-js";
import type * as s from "~/utils/settings/def";
import { generateDefaultSettings } from "~/utils/settings/default";
import {
	getSettings,
	listenSettings,
	saveSettings,
} from "~/utils/settings/helper";

export interface SettingsContextValue {
	settings: Store<s.SettingsSchema>;
	updateSettings: (mutator: (draft: s.SettingsSchema) => void) => void;
	replaceSettings: (next: s.SettingsSchema) => void;
	saving: Accessor<boolean>;
	error: Accessor<string | null>;
}

const SettingsContext = createContext<SettingsContextValue>();

export interface SettingsProviderProps {
	children: JSX.Element;
	fallback?: JSX.Element;
	loader?: () => Promise<s.SettingsSchema | undefined>;
	saver?: (next: s.SettingsSchema) => Promise<void>;
	listener?: (cb: (next: s.SettingsSchema) => void) => () => void;
}

const defaultLoader = async (): Promise<s.SettingsSchema> => {
	const existing = await getSettings();
	return existing ?? generateDefaultSettings();
};

export function SettingsProvider(props: SettingsProviderProps) {
	const load = props.loader ?? defaultLoader;
	const initial = createMemo(async () => {
		const loaded = await load();
		return loaded ?? generateDefaultSettings();
	});

	return (
		<Loading fallback={props.fallback}>
			<SettingsBoundary
				initial={initial()}
				saver={props.saver}
				listener={props.listener}
			>
				{props.children}
			</SettingsBoundary>
		</Loading>
	);
}

function SettingsBoundary(props: {
	initial: s.SettingsSchema;
	saver?: (next: s.SettingsSchema) => Promise<void>;
	listener?: (cb: (next: s.SettingsSchema) => void) => () => void;
	children: JSX.Element;
}) {
	const save = props.saver ?? saveSettings;
	const listen = props.listener ?? listenSettings;

	const [settings, setSettings] = createStore<s.SettingsSchema>(
		structuredClone(untrack(() => props.initial)),
	);
	const [saving, setSaving] = createSignal(false);
	const [error, setError] = createSignal<string | null>(null);
	let saveSeq = 0;

	onSettled(() =>
		listen((next) => {
			if (!next) return;
			setSettings(reconcile(structuredClone(next), null));
		}),
	);

	const persist = (plain: s.SettingsSchema) => {
		const token = ++saveSeq;
		setSaving(true);
		setError(null);
		void save(plain)
			.catch((err: unknown) => {
				if (token === saveSeq) {
					setError(err instanceof Error ? err.message : String(err));
				}
			})
			.finally(() => {
				if (token === saveSeq) {
					setSaving(false);
				}
			});
	};

	const updateSettings = (mutator: (draft: s.SettingsSchema) => void) => {
		setSettings(mutator);
		persist(snapshot(settings));
	};

	const replaceSettings = (next: s.SettingsSchema) => {
		setSettings(reconcile(structuredClone(next), null));
		persist(snapshot(settings));
	};

	return (
		<SettingsContext
			value={{
				settings,
				updateSettings,
				replaceSettings,
				saving,
				error,
			}}
		>
			{props.children}
		</SettingsContext>
	);
}

export function useSettings(): SettingsContextValue {
	return useContext(SettingsContext);
}
