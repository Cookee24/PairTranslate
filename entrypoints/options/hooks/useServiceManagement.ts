import {
	type Accessor,
	createMemo,
	createSignal,
	deep,
	snapshot,
} from "solid-js";
import type { ServiceSettings, ServicesSettings } from "~/utils/settings";

export interface UseServiceManagementReturn<T extends ServiceSettings> {
	services: Accessor<[string, T][]>;
	showModal: Accessor<boolean>;
	editingService: Accessor<[string, T] | undefined>;
	handleAddService: () => void;
	handleEditService: (serviceId: string) => void;
	handleDeleteService: (serviceId: string) => void;
	handleSaveService: (config: T) => void;
	handleCloseModal: () => void;
}

export function useServiceManagement<T extends ServiceSettings>(
	getServices: () => Record<string, T>,
	mutateServices: (mutator: (draft: ServicesSettings) => void) => void,
): UseServiceManagementReturn<T> {
	const [showModal, setShowModal] = createSignal(false);
	const [editingService, setEditingService] = createSignal<
		[string, T] | undefined
	>();

	const services = createMemo(() => Object.entries(deep(getServices())));

	const handleAddService = () => {
		setEditingService(undefined);
		setShowModal(true);
	};

	const handleEditService = (serviceId: string) => {
		const service = getServices()[serviceId];
		if (service) {
			setEditingService([serviceId, structuredClone(snapshot(service))]);
			setShowModal(true);
		}
	};

	const handleDeleteService = (serviceId: string) => {
		mutateServices((draft) => {
			delete draft[serviceId];
		});
	};

	const handleSaveService = (config: T) => {
		const current = editingService();
		const id = current ? current[0] : crypto.randomUUID();
		mutateServices((draft) => {
			draft[id] = structuredClone(snapshot(config));
		});
	};

	const handleCloseModal = () => {
		setShowModal(false);
		setEditingService(undefined);
	};

	return {
		services,
		showModal,
		editingService,
		handleAddService,
		handleEditService,
		handleDeleteService,
		handleSaveService,
		handleCloseModal,
	};
}
