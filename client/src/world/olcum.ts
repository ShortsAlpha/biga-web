/** Marks for the phases of loading: they show up in the Performance panel and in `performance.getEntriesByType('measure')`, all starting with "biga ". */
export function took(name: string, from: number): void { performance.measure(`biga ${name}`, { start: from, end: performance.now() }); }
/** Measures from now until the promise is settled. */
export function timed<T>(name: string, p: Promise<T>): Promise<T> { const t = performance.now(), end = () => took(name, t); p.then(end, end); return p; }
/** Measures a piece of work on the main thread. */
export function work<T>(name: string, f: () => T): T { const t = performance.now(); try { return f(); } finally { took(name, t); } }
