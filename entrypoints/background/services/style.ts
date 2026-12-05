import { getShadowCss } from "~/utils/css";
import type { StyleService } from "~/utils/rpc";

export const createStyleService = (): StyleService => {
	const promise = getShadowCss();
	return {
		getShadowCss: (): Promise<string> => promise,
	};
};
