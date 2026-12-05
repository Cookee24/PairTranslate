import { createSignal, onSettled } from "solid-js";

export interface MousePosition {
	x: number;
	y: number;
	known: boolean;
}

export function useMousePosition() {
	const [pos, setPos] = createSignal<MousePosition>({
		x: 0,
		y: 0,
		known: false,
	});

	const handleMouseMove = (event: MouseEvent) => {
		setPos({ x: event.clientX, y: event.clientY, known: true });
	};

	onSettled(() => {
		document.addEventListener("mousemove", handleMouseMove, { passive: true });
		return () => {
			document.removeEventListener("mousemove", handleMouseMove);
		};
	});

	return pos;
}
