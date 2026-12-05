import { onSettled } from "solid-js";

export interface FourFingerTapProps {
	onToggle?: () => void;
}

export default (props: FourFingerTapProps) => {
	onSettled(() => {
		let maxTouches = 0;
		let startTime = 0;

		const onTouchStart = (e: TouchEvent) => {
			if (e.touches.length >= 4) {
				maxTouches = Math.max(maxTouches, e.touches.length);
				if (startTime === 0) {
					startTime = Date.now();
				}
			}
		};

		const onTouchEnd = (e: TouchEvent) => {
			if (e.touches.length === 0) {
				if (maxTouches >= 4 && Date.now() - startTime <= 600) {
					props.onToggle?.();
				}
				maxTouches = 0;
				startTime = 0;
			}
		};

		document.addEventListener("touchstart", onTouchStart, { passive: true });
		document.addEventListener("touchend", onTouchEnd, { passive: true });
		return () => {
			document.removeEventListener("touchstart", onTouchStart);
			document.removeEventListener("touchend", onTouchEnd);
		};
	});

	return null;
};
