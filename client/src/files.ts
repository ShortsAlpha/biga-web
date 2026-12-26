/**
 * Where the files of client/public are. A published build gives each folder an address that contains a print of its contents
 * (vite.config.ts), so browsers may keep them for good: other contents, other address. While developing they lie where they are.
 */
/** Set by vite.config.ts; empty on the development server, missing in tests. */
declare const __FILES__: Partial<Record<string, string>> | undefined;
export type Folder = 'world' | 'zemin' | 'tex' | 'ses' | 'facades' | 'hazir';
/** Address of a folder with a slash at its end. `hazir`: what the build has worked out beforehand; it exists only there. */
export const files = (folder: Folder): string => import.meta.env.BASE_URL + ((typeof __FILES__ === 'undefined' ? undefined : __FILES__[folder]) ?? `${folder}/`);
/** The same with the host, for workers, which have an address of their own. */
export const filesFrom = (folder: Folder): string => new URL(files(folder), location.href).href;
