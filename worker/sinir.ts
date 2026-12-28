/** Ne kadar geriye bakılır. */
export const HOUR = 3_600_000;
/** Okullar, yurtlar ve mobil ağlar tek adresten çıkar; bir ziyaretçinin hakkı ile bir adresin hakkı bu yüzden ayrıdır. */
type Entry = [key: string, at: number];

/**
 * Counts what happened in the last hour, also across a sleep of the object, which forgets its memory after ten quiet seconds.
 * Nobody's address is kept: only a keyed digest that cannot be turned back, for an hour at most (see `alarm` of whoever uses it).
 */
export class Sinir {
  private list: Entry[];
  constructor(kept: Entry[] | undefined, private readonly secret: string) {
    this.list = kept ?? [];
  }
  /** Shortened: enough to tell some thousands apart. */
  async mark(what: string): Promise<string> {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(`sinir:${this.secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sum = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(what)));
    return btoa(String.fromCharCode(...sum.subarray(0, 9)));
  }
  count(key: string): number {
    let n = 0;
    for (const e of this.list) if (e[0] === key) n++;
    return n;
  }
  add(...keys: string[]): void {
    const now = Date.now();
    for (const k of keys) this.list.push([k, now]);
    // Far more than the limits let through.
    if (this.list.length > 8000) this.list.splice(0, this.list.length - 8000);
  }
  /** Forgets what is older than an hour. */
  prune(): void {
    const from = Date.now() - HOUR;
    const i = this.list.findIndex((e) => e[1] > from);
    this.list = i < 0 ? [] : this.list.slice(i);
  }
  get kept(): Entry[] {
    return this.list;
  }
}
