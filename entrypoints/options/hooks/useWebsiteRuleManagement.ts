import { type Accessor, createMemo, createSignal, snapshot } from "solid-js";
import type { WebsiteRuleSettings } from "~/utils/settings/def";

export interface UseWebsiteRuleManagementReturn {
	rules: Accessor<[number, WebsiteRuleSettings][]>;
	showModal: Accessor<boolean>;
	editingRule: Accessor<[number, WebsiteRuleSettings] | undefined>;
	handleAddRule: () => void;
	handleEditRule: (index: number) => void;
	handleDeleteRule: (index: number) => void;
	handleMoveRule: (index: number, direction: -1 | 1) => void;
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
		getRules().map(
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

	const handleMoveRule = (index: number, direction: -1 | 1) => {
		const target = index + direction;
		mutateRules((draft) => {
			if (
				index < 0 ||
				index >= draft.length ||
				target < 0 ||
				target >= draft.length
			) {
				return;
			}
			const current = draft[index];
			const adjacent = draft[target];
			if (!current || !adjacent) return;
			draft[index] = adjacent;
			draft[target] = current;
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
		handleMoveRule,
		handleSaveRule,
		handleCloseModal,
	};
}
