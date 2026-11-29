// `@smoores/epub` imports `randomUUID` from Node's crypto module.
export const randomUUID = () => globalThis.crypto.randomUUID();
