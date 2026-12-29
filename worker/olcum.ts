import { ADIM, type Ziyaret } from '../shared/olcum';
import type { Hata, OlcumOzeti, Satir } from '../shared/yonetim';

/**
 * Counts visits. Nothing about a single one is kept: a message only raises numbers of its day, and then it is gone. Lives in Sayac.
 * One object per day, written a few seconds after the first change, so that a rush costs no more than a quiet evening.
 */
export interface Depo {
  get<T>(key: string): Promise<T | undefined>;
  list<T>(o: { prefix: string }): Promise<Map<string, T>>;
  put(entries: Record<string, unknown>): Promise<void>;
  delete(keys: string[]): Promise<unknown>;
}
type Sayi = Map<string, number>;
/** What is counted in a day. `n`: fixed names like `c:telefon`; the others come from visitors and have a limited length. */
interface Gun { saat: number[]; n: Sayi; ara: Sayi; yok: Sayi; yer: Sayi }

const GUN_MS = 86_400_000;
/** Whole days that are kept, with today. */
export const GUNLER = 31;
const KELIME = { ara: 400, yok: 400, yer: 300 } as const;
const HATALAR = 200;
/** Different versions in one day; whoever invents more ends up under `diger`. */
const SURUMLER = 12;
const YAZ_MS = 4000;
/** Messages in an hour: one address (a school, a mobile network), and everybody together. */
const EV = 600;
const HEPSI = 30_000;
/** Words are shown from this many visits on: what only one typed stays his. */
export const EN_AZ = 2;

/** The day in Biga, which keeps UTC+3 all year. */
export const gunAdi = (ms: number): string => new Date(ms + 3 * 3_600_000).toISOString().slice(0, 10);
const saatAdi = (ms: number): number => new Date(ms + 3 * 3_600_000).getUTCHours();
const bos = (): Gun => ({ saat: Array<number>(24).fill(0), n: new Map(), ara: new Map(), yok: new Map(), yer: new Map() });
const arti = (m: Sayi, k: string, n = 1) => void m.set(k, (m.get(k) ?? 0) + n);

export class Olcum {
  private readonly gunler = new Map<string, Gun>();
  private hatalar: Map<string, Hata> | null = null;
  private readonly kirli = new Set<string>();
  private yazar: ReturnType<typeof setTimeout> | null = null;
  /** Only in memory: messages of an address in this hour. */
  private saat = 0;
  private evler = new Map<string, number>();
  private hepsi = 0;

  constructor(private readonly depo: Depo) {}

  /** False: too many in this hour. The address is only looked up in the memory and never written. */
  izin(net: string, now: number, kat = 1): boolean {
    const h = Math.floor(now / 3_600_000);
    if (h !== this.saat) (this.saat = h), this.evler.clear(), (this.hepsi = 0);
    const n = this.evler.get(net) ?? 0;
    if (n >= EV * kat || this.hepsi >= HEPSI || (n === 0 && this.evler.size >= 5000)) return false;
    this.evler.set(net, n + 1);
    this.hepsi++;
    return true;
  }

  async say(z: Ziyaret, now: number): Promise<void> {
    const ad = gunAdi(now);
    const g = await this.gun(ad);
    if (z.t === 'geldi') {
      this.geldi(g, z, now);
      arti(g.n, 'ulasti');
      arti(g.n, `k:${z.k}`);
      arti(g.n, `y:${z.y}`);
      // Each step for itself: which of them belonged to one visit is not kept.
      z.a?.forEach((s, i) => s >= 0 && arti(g.n, `adim-${ADIM[i]}:${s}`));
    } else {
      if (!z.h) (this.geldi(g, z, now), arti(g.n, 'yarida'));
      // Who left while it was loading: only how far it had come.
      if (z.a) arti(g.n, `kaldi:${ADIM[z.a.findLastIndex((s) => s >= 0)] ?? 'hic'}`);
      if (z.s >= 0) arti(g.n, `s:${z.s}`);
      if (z.f >= 0) arti(g.n, `f:${z.f}`);
      if (z.foto) arti(g.n, 'foto', z.foto);
      for (const k of z.arac) arti(g.n, `arac:${k}`);
      for (const t of ['ara', 'yok', 'yer'] as const) for (const w of z[t]) kelime(g[t], w, KELIME[t]);
      if (z.hata.length) await this.hata(z, now);
    }
    this.kirli.add(ad);
    this.sonraYaz();
  }
  private geldi(g: Gun, z: Ziyaret, now: number): void {
    g.saat[saatAdi(now)]!++;
    arti(g.n, 'ziyaret');
    arti(g.n, `c:${z.c}`);
    arti(g.n, `b:${z.b}`);
    const v = `v:${/^(\d{14}|dev)$/.test(z.v) ? z.v : 'diger'}`;
    arti(g.n, g.n.has(v) || [...g.n.keys()].filter((k) => k.startsWith('v:')).length < SURUMLER ? v : 'v:diger');
  }
  private async hata(z: Extract<Ziyaret, { t: 'gitti' }>, now: number): Promise<void> {
    const list = await this.hataListesi();
    for (const x of z.hata) {
      const k = `${z.v}|${x}`;
      const h = list.get(k);
      if (h) h.n++, (h.son = now);
      else {
        if (list.size >= HATALAR) list.delete([...list].sort((a, b) => a[1].n - b[1].n || a[1].son - b[1].son)[0]![0]);
        list.set(k, { v: z.v, x, n: 1, ilk: now, son: now });
      }
    }
    this.kirli.add('hatalar');
  }

  /** The last `days` days, today included. */
  async ozet(days: number, now: number): Promise<OlcumOzeti> {
    for (const [k, g] of await this.depo.list<Gun>({ prefix: 'gun:' })) if (!this.gunler.has(k.slice(4))) this.gunler.set(k.slice(4), g);
    const top = bos();
    const seri: Satir[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const ad = gunAdi(now - i * GUN_MS);
      const g = this.gunler.get(ad) ?? bos();
      if (days > 1) seri.push({ ad, n: g.n.get('ziyaret') ?? 0 });
      else g.saat.forEach((n, h) => seri.push({ ad: `${String(h).padStart(2, '0')}:00`, n }));
      for (const t of ['n', 'ara', 'yok', 'yer'] as const) for (const [k, n] of g[t]) arti(top[t], k, n);
    }
    const n: OlcumOzeti['n'] = {};
    for (const [k, v] of top.n) {
      const i = k.indexOf(':');
      if (i > 0) (n[k.slice(0, i)] ??= []).push({ ad: k.slice(i + 1), n: v });
    }
    for (const list of Object.values(n)) list.sort((a, b) => b.n - a.n);
    const one = (k: string) => top.n.get(k) ?? 0;
    const from = now - days * GUN_MS;
    return {
      ziyaret: one('ziyaret'), ulasti: one('ulasti'), yarida: one('yarida'), seri, n, foto: one('foto'),
      ara: enCok(top.ara), yok: enCok(top.yok), yer: enCok(top.yer),
      hatalar: [...(await this.hataListesi()).values()].filter((h) => h.son >= from).sort((a, b) => b.n - a.n || b.son - a.son).slice(0, 50).map((h) => ({ ...h })),
    };
  }

  /** What is older than a month goes. */
  async temizle(now: number): Promise<void> {
    const ilk = gunAdi(now - (GUNLER - 1) * GUN_MS);
    const eski = [...(await this.depo.list({ prefix: 'gun:' })).keys()].filter((k) => k.slice(4) < ilk);
    for (const ad of [...this.gunler.keys()]) if (ad < ilk) this.gunler.delete(ad), this.kirli.delete(ad);
    if (eski.length) await this.depo.delete(eski);
    const list = await this.hataListesi();
    for (const [k, h] of list) if (h.son < now - (GUNLER - 1) * GUN_MS) list.delete(k), this.kirli.add('hatalar');
    await this.yaz();
  }
  async yaz(): Promise<void> {
    if (this.yazar) clearTimeout(this.yazar);
    this.yazar = null;
    if (!this.kirli.size) return;
    const all = Object.fromEntries([...this.kirli].map((ad) => (ad === 'hatalar' ? ['hatalar', this.hatalar] : [`gun:${ad}`, this.gunler.get(ad)])));
    this.kirli.clear();
    await this.depo.put(all);
  }

  private sonraYaz(): void {
    this.yazar ??= setTimeout(() => void this.yaz(), YAZ_MS);
  }
  private async gun(ad: string): Promise<Gun> {
    if (!this.gunler.has(ad)) {
      const g = await this.depo.get<Gun>(`gun:${ad}`);
      // Another message may have opened the day meanwhile.
      if (!this.gunler.has(ad)) this.gunler.set(ad, g ?? bos());
    }
    return this.gunler.get(ad)!;
  }
  private async hataListesi(): Promise<Map<string, Hata>> {
    if (!this.hatalar) {
      const k = await this.depo.get<Map<string, Hata>>('hatalar');
      this.hatalar ??= k ?? new Map();
    }
    return this.hatalar;
  }
}

/** A full list lets go of the oldest word that came only once; if there is none, the new one has to wait for tomorrow. */
function kelime(m: Sayi, w: string, most: number): void {
  if (!m.has(w) && m.size >= most) {
    const tek = [...m].find(([, n]) => n < EN_AZ)?.[0];
    if (tek === undefined) return;
    m.delete(tek);
  }
  arti(m, w);
}
const enCok = (m: Sayi): Satir[] => [...m].filter(([, n]) => n >= EN_AZ).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr')).slice(0, 40).map(([ad, n]) => ({ ad, n }));
