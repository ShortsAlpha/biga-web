/** Marks for the phases of loading: they show up in the Performance panel and in `performance.getEntriesByType('measure')`, all starting with "biga ". */
/** Phones keep a diary of every phase (telefon/kutu.ts): `+` before it begins, `-` when it is over. */
let diary: ((line: string) => void) | null = null;
export const tell = (f: (line: string) => void): void => { diary = f; };
export function took(name: string, from: number): void { diary?.(`-${name}`); performance.measure(`biga ${name}`, { start: from, end: performance.now() }); }
/** Measures from now until the promise is settled. */
export function timed<T>(name: string, p: Promise<T>): Promise<T> { diary?.(`+${name}`); const t = performance.now(), end = () => took(name, t); p.then(end, end); return p; }
/** Measures a piece of work on the main thread. */
export function work<T>(name: string, f: () => T): T { diary?.(`+${name}`); const t = performance.now(); try { return f(); } finally { took(name, t); } }
