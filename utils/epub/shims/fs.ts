// `@smoores/epub` imports Node's filesystem for its file-path APIs. The
// extension only opens books from bytes, so these are never called.
const unavailable = () => {
	throw new Error("File system access is not available in the browser");
};

export const mkdir = unavailable;
export const writeFile = unavailable;
export const open = unavailable;
export const streamFile = unavailable;
