import { DurableObject } from 'cloudflare:workers';
import type { Ziyaret } from '../shared/olcum';
import type { Deneme, OlcumOzeti } from '../shared/yonetim';
import { Denemeler } from './admin';
import type { Env } from './index';
import { LOCAL } from './ag';
import { Olcum } from './olcum';
import { HOUR, Sinir } from './sinir';

/** Visits and found donkeys that one address may add in an hour; a school or a mobile network is one address. */
const VISITS = 150;
const DONKEYS = 40;
export interface Sayilar { toplam: number; esek: number }

/**
 * Two numbers for the start screen: visits so far, and how many have found the donkey. Behind them, for the owner's page, what is
 * counted per day (olcum.ts) and who else tried to get into that page (admin.ts). Nothing about any visitor.
 */
export class Sayac extends DurableObject<Env> {
  private n: Sayilar = { toplam: 0, esek: 0 };
  private sinir = new Sinir([], '');
  private readonly sayim: Olcum;
  private deneme = new Denemeler();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sayim = new Olcum({ get: (k) => ctx.storage.get(k), list: (o) => ctx.storage.list(o), put: (e) => ctx.storage.put(e), delete: (k) => ctx.storage.delete(k) });
    ctx.blockConcurrencyWhile(async () => {
      const k = await ctx.storage.get<unknown>(['sayac', 'sinir', 'denemeler']);
      this.n = (k.get('sayac') as Sayilar | undefined) ?? this.n;
      const d = k.get('denemeler') as Denemeler['kayit'] | undefined;
      this.deneme = new Denemeler(d?.list, d?.goruldu);
      this.sinir = new Sinir(k.get('sinir') as [string, number][] | undefined, env.ROOM_CODE ?? '');
    });
  }

  sayilar(): Sayilar {
    return this.n;
  }
  /** One message of a visit. False: too many from there. */
  async ziyaret(net: string, z: Ziyaret): Promise<boolean> {
    const now = Date.now();
    if (!this.sayim.izin(net, now, net === LOCAL ? 20 : 1)) return false;
    await this.sayim.say(z, now);
    if (z.t === 'geldi' && (await this.may('ziyaret', net, VISITS))) await this.add('toplam');
    else await this.uyan();
    return true;
  }
  /** Beyond the limit he gets his card all the same, but is not counted. */
  async esekBulundu(net: string): Promise<{ sira: number; toplam: number }> {
    if (await this.may('esek', net, DONKEYS)) await this.add('esek');
    const n = Math.max(1, this.n.esek);
    return { sira: n, toplam: n };
  }

  // ---------------------------------------------------------------- for the owner; worker/admin.ts checks who asks

  olcum(days: number): Promise<OlcumOzeti> {
    return this.sayim.ozet(days, Date.now());
  }
  denemeler(): Deneme[] {
    return this.deneme.yeni(Date.now());
  }
  async denendi(email: string, sid: string): Promise<void> {
    if (this.deneme.ekle(email, sid, Date.now())) await this.ctx.storage.put('denemeler', this.deneme.kayit);
    await this.uyan();
  }
  async goruldu(until: number): Promise<void> {
    this.deneme.gordum(until, Date.now());
    await this.ctx.storage.put('denemeler', this.deneme.kayit);
  }

  /** After an hour nothing is left of the addresses, not even their digests; days and attempts go after a month. */
  override async alarm(): Promise<void> {
    const now = Date.now();
    this.sinir.prune();
    if (this.sinir.kept.length) await this.ctx.storage.put('sinir', this.sinir.kept);
    else await this.ctx.storage.delete('sinir');
    await this.sayim.temizle(now);
    if (this.deneme.eskit(now)) await this.ctx.storage.put('denemeler', this.deneme.kayit);
    // Also when nobody comes any more: what is a month old has to go.
    await this.ctx.storage.setAlarm(now + (this.sinir.kept.length ? HOUR : 24 * HOUR));
  }
  private async uyan(): Promise<void> {
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + HOUR);
  }

  private async add(what: keyof Sayilar): Promise<void> {
    this.n = { ...this.n, [what]: this.n[what] + 1 };
    await this.ctx.storage.put({ sayac: this.n, sinir: this.sinir.kept });
    const at = await this.ctx.storage.getAlarm();
    // The digests of addresses have to go after an hour, also if the next cleaning was planned for tomorrow.
    if (at === null || at > Date.now() + HOUR) await this.ctx.storage.setAlarm(Date.now() + HOUR);
  }
  private async may(what: string, net: string, most: number): Promise<boolean> {
    const key = await this.sinir.mark(`${what}:${net}`);
    this.sinir.prune();
    if (this.sinir.count(key) >= most * (net === LOCAL ? 20 : 1)) return false;
    this.sinir.add(key);
    return true;
  }
}
