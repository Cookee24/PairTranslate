export const getShadowCss = async (): Promise<string> => {
	return (await import("~/styles/shadow.css?inline")).default;
};
