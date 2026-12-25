/** One line of client/public/ses/liste.json, written by tools/audio/isle.mjs. */
export interface Entry {
  g: string;
  /** Loaded before the game starts. */
  once?: 1;
  /** Seconds. */
  sure: number;
  /** Beginning and end of the loop inside the file, s. */
  dongu?: [number, number];
  konu?: string;
  ses?: string;
  metin?: string;
  tur?: string;
  /** Hours at which a line makes sense. */
  saat?: [number, number];
}
/** Seconds an unused recording stays unpacked; the packed file stays, so it is back within a moment. */
const KEEP = 90;

/**
 * The recordings. Files are fetched once and kept packed (about 5 MB for all of them); they are unpacked when they are needed
 * and thrown away again when nobody has asked for a while, because unpacked they would take over 100 MB.
 */
export class Bank {
  list: Record<string, Entry> = {};
  private readonly packed = new Map<string, Promise<ArrayBuffer>>();
  private readonly open = new Map<string, { buffer: AudioBuffer; used: number }>();
  private readonly opening = new Map<string, Promise<AudioBuffer | null>>();
  private readonly versions = new Map<string, string[]>();
  private readonly failed = new Set<string>();
  constructor(private readonly ctx: BaseAudioContext, private readonly from: string) {}

  /** Resolves when everything needed at the start is there; the rest follows in the background. */
  async load(): Promise<void> {
    const r = await fetch(this.from + 'liste.json');
    if (!r.ok) throw new Error(`ses listesi: ${r.status}`);
    this.list = (await r.json()) as Record<string, Entry>;
    for (const name of Object.keys(this.list)) {
      const family = /^(.+)-\d+$/.exec(name)?.[1];
      if (family) (this.versions.get(family) ?? this.versions.set(family, []).get(family)!).push(name);
    }
    const names = Object.keys(this.list);
    await Promise.all(names.filter((n) => this.list[n]!.once).map((n) => this.need(n)));
  }
  /** Fetches what is left, two files at a time, long ambiences only when their place is near. */
  async rest(): Promise<void> {
    const left = Object.keys(this.list).filter((n) => !this.packed.has(n) && this.list[n]!.g !== 'ortam');
    const work = async () => {
      for (let n = left.shift(); n; n = left.shift()) await this.fetch(n).catch(() => undefined);
    };
    await Promise.all([work(), work()]);
  }
  private fetch(name: string): Promise<ArrayBuffer> {
    let p = this.packed.get(name);
    if (!p) {
      p = fetch(`${this.from}${name}.mp3`).then((r) => {
        if (!r.ok) throw new Error(`${name}: ${r.status}`);
        return r.arrayBuffer();
      });
      this.packed.set(name, p);
    }
    return p;
  }
  /** Unpacks a recording; null when it cannot be had. */
  need(name: string): Promise<AudioBuffer | null> {
    const have = this.open.get(name);
    if (have) return Promise.resolve(have.buffer);
    let p = this.opening.get(name);
    if (!p) {
      p = this.fetch(name)
        // Unpacking empties the array it is given.
        .then((b) => this.ctx.decodeAudioData(b.slice(0)))
        .then((buffer) => (this.open.set(name, { buffer, used: this.ctx.currentTime }), buffer))
        .catch(() => {
          // Quiet beats broken: a missing sound is simply not played. Another try after half a minute.
          this.packed.delete(name);
          this.failed.add(name);
          setTimeout(() => this.failed.delete(name), 30_000);
          return null;
        })
        .finally(() => this.opening.delete(name));
      this.opening.set(name, p);
    }
    return p;
  }
  /** The recording if it is ready; otherwise null, and it will be ready soon. */
  get(name: string): AudioBuffer | null {
    const o = this.open.get(name);
    if (o) {
      o.used = this.ctx.currentTime;
      return o.buffer;
    }
    if (this.list[name] && !this.failed.has(name)) void this.need(name);
    return null;
  }
  /** Any version of a sound that exists as name-1, name-2 and so on. */
  any(name: string): string {
    const v = this.versions.get(name);
    return v ? v[Math.floor(Math.random() * v.length)]! : name;
  }
  sweep(busy: (name: string) => boolean): void {
    const now = this.ctx.currentTime;
    for (const [name, o] of this.open) if (!this.list[name]?.once && now - o.used > KEEP && !busy(name)) this.open.delete(name);
  }
  get unpacked(): number {
    let n = 0;
    for (const { buffer } of this.open.values()) n += buffer.length * buffer.numberOfChannels * 4;
    return n;
  }
}
