import {
	type Accessor,
	createMemo,
	createSignal,
	deep,
	snapshot,
} from "solid-js";
import type { WebsiteRuleSettings } from "~/utils/settings/def";

export interface UseWebsiteRuleManagementReturn {
	rules: Accessor<[number, WebsiteRuleSettings][]>;
	showModal: Accessor<boolean>;
	editingRule: Accessor<[number, WebsiteRuleSettings] | undefined>;
	handleAddRule: () => void;
	handleEditRule: (index: number) => void;
	handleDeleteRule: (index: number) => void;
	handleSaveRule: (config: WebsiteRuleSettings) => void;
	handleCloseModal: () => void;
}

export function useWebsiteRuleManagement(
	getRules: () => readonly WebsiteRuleSettings[],
	mutateRules: (mutator: (draft: WebsiteRuleSettings[]) => void) => void,
): UseWebsiteRuleManagementReturn {
	const [showModal, setShowModal] = createSignal(false);
	const [editingRule, setEditingRule] = createSignal<
		[number, WebsiteRuleSettings] | undefined
	>();

	const rules = createMemo(() =>
		deep(getRules()).map(
			(rule, index) => [index, rule] as [number, WebsiteRuleSettings],
		),
	);

	const handleAddRule = () => {
		setEditingRule(undefined);
		setShowModal(true);
	};

	const handleEditRule = (index: number) => {
		const rule = getRules()[index];
		if (rule) {
			setEditingRule([index, structuredClone(snapshot(rule))]);
			setShowModal(true);
		}
	};

	const handleDeleteRule = (index: number) => {
		mutateRules((draft) => {
			draft.splice(index, 1);
		});
	};

	const handleSaveRule = (config: WebsiteRuleSettings) => {
		const current = editingRule();
		const plain = structuredClone(snapshot(config));
		mutateRules((draft) => {
			if (current) {
				draft[current[0]] = plain;
			} else {
				draft.push(plain);
			}
		});
	};

	const handleCloseModal = () => {
		setShowModal(false);
		setEditingRule(undefined);
	};

	return {
		rules,
		showModal,
		editingRule,
		handleAddRule,
		handleEditRule,
		handleDeleteRule,
		handleSaveRule,
		handleCloseModal,
	};
}
