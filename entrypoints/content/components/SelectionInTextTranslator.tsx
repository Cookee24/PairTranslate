import { createSignal } from "solid-js";
import { blinkHighlight } from "~/hooks/interactions";
import type { DOMSection } from "~/utils/parser/types";
import { BatchInTextTranslation } from "../native-components/InTextTranslate";
import ModifierFloat from "./ModifierFloat";
import TripleTouch from "./TripleTouch";

export default () => {
	const [sections, setSections] = createSignal<DOMSection[]>([]);

	const handleSelect = (incoming: DOMSection[]) => {
		if (incoming.length === 0) return;

		setSections((prev) => {
			const next = [...prev];
			for (const sec of incoming) {
				if (!next.some((s) => s[0] === sec[0] && s[1] === sec[1])) {
					next.push(sec);
					const el = sec[0] instanceof Element ? sec[0] : sec[0].parentElement;
					if (el) {
						blinkHighlight(el);
					}
				}
			}
			return next;
		});
	};

	const handleDelete = (target: DOMSection) => {
		setSections((prev) => prev.filter((item) => item !== target));
	};

	return (
		<>
			<ModifierFloat onSelect={handleSelect} />
			<TripleTouch onSelect={handleSelect} />
			<BatchInTextTranslation sections={sections()} onDelete={handleDelete} />
		</>
	);
};
