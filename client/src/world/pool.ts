import type { Job } from './world.worker';

/** A few workers behind one queue. `rank` is asked again whenever a worker gets free, so the nearest work goes first. */
interface Task { job: Job; rank: () => number; done: (r: never) => void; fail: (e: Error) => void }
export class Pool {
  private readonly idle: Worker[] = []; private readonly all: Worker[] = []; private queue: Task[] = []; private readonly running = new Map<Worker, Task>(); private id = 0;
  constructor(readonly size: number) { for (let i = 0; i < size; i++) { const w = new Worker(new URL('./world.worker.ts', import.meta.url), { type: 'module' }); w.onmessage = (e: MessageEvent<{ r?: never; error?: string }>) => this.end(w, e.data); w.onerror = (e) => this.end(w, { error: e.message }); this.all.push(w); } }
  private end(w: Worker, d: { r?: never; error?: string }) { const t = this.running.get(w); this.running.delete(w); this.idle.push(w); if (t) { if (d.error) t.fail(new Error(d.error)); else t.done(d.r as never); } this.next(); }
  /** Runs a job on one given worker, before it joins the queue. */
  direct<T>(i: number, job: Job): Promise<T> { const w = this.all[i]!; return new Promise<T>((done, fail) => { this.running.set(w, { job, rank: () => 0, done: done as Task['done'], fail }); w.postMessage({ id: this.id++, job }); }); }
  run<T>(job: Job, rank: () => number = () => 0): Promise<T> { return new Promise<T>((done, fail) => { this.queue.push({ job, rank, done: done as Task['done'], fail }); this.next(); }); }
  get waiting() { return this.queue.length + this.running.size; }
  private next() {
    while (this.idle.length && this.queue.length) { let b = 0, r = Infinity; this.queue.forEach((t, i) => { const v = t.rank(); if (v < r) { r = v; b = i; } }); const t = this.queue.splice(b, 1)[0]!, w = this.idle.pop()!; this.running.set(w, t); w.postMessage({ id: this.id++, job: t.job }); }
  }
  dispose() { for (const w of this.all) w.terminate(); this.queue = []; this.running.clear(); }
}
