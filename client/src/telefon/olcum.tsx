import { effect } from '@preact/signals';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import * as ui from '../ui/state';
import { TEL } from './butce';
import { oku, uygulama } from './cihaz';
import { enBuyukler, kartBellegi, saymayaBasla } from './glSayac';
import { BASAMAK } from './yonetici';
import { dokum as karaKutu, olumler } from './kutu';

/**
 * Gerçek telefonda ölçmek için: adrese `?olcum=1` eklenince (ya da ayarlarda saate beş kez dokununca) köşede sayılar durur, tek
 * düğme hepsini yazı olarak kopyalar. Kişisel bir şey yazılmaz: ad, yer ve davet anahtarı yoktur.
 */
/** Bu ziyaret ölçüm için mi? */
export const isteniyor = (): boolean => new URLSearchParams(location.search).has('olcum');
const hatalar: string[] = [];
const dokum: string[] = [];
const basladi = performance.now();
let kopma = 0;
const sn = () => ((performance.now() - basladi) / 1000).toFixed(0);
const not = (t: string) => {
  const s = t.replace(/https?:\/\/[^\s)]*\//g, '').replace(/#\S+/g, '').slice(0, 220);
  if (hatalar.at(-1)?.endsWith(s)) return;
  hatalar.push(`${sn()} sn ${s}`);
  if (hatalar.length > 25) hatalar.shift();
};
/** Uygulama içi tarayıcıların betikleri konsola yazıya dönmeyen nesneler de verir; yazamamak kimseyi durdurmaz. */
const yazi = (x: unknown): string => {
  try {
    return x instanceof Error ? `${x.name}: ${x.message}` : typeof x === 'object' ? (JSON.stringify(x)?.slice(0, 160) ?? '') : String(x);
  } catch {
    return '(nesne)';
  }
};
const yaz = (a: unknown[]) => a.map(yazi).join(' ');

/** Oyundan önce: hatalar ve ayrılan bellek baştan sayılır. */
export function dinle(): void {
  saymayaBasla();
  performance.setResourceTimingBufferSize(2000);
  addEventListener('error', (e) => not(e.message ? `${e.message} (${(e.filename ?? '').split('/').pop()}:${e.lineno})` : `yüklenemedi: ${((e.target as HTMLScriptElement | null)?.src ?? '').split('/').pop()}`), true);
  addEventListener('unhandledrejection', (e) => not(`söz: ${yaz([e.reason])}`));
  for (const k of ['error', 'warn'] as const) {
    const asil = console[k].bind(console);
    console[k] = (...a: unknown[]) => (not(`${k === 'warn' ? '(uyarı) ' : ''}${yaz(a)}`), asil(...a));
  }
  document.addEventListener('visibilitychange', () => dokum.push(`${sn()} sn ${document.hidden ? 'arkaya gitti' : 'geri geldi'}`));
}

const mb = (n: number) => `${(n / 1048576).toFixed(0)} MB`;
/** İnen: yalnız ağdan gelen baytlar; önbellekten gelen 0 sayılır. */
function inen(): { ag: number; sayi: number; acik: number } {
  const l = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
  return { ag: l.reduce((a, r) => a + (r.transferSize || 0), 0), acik: l.reduce((a, r) => a + (r.decodedBodySize || 0), 0), sayi: l.length };
}

export class Olcum {
  private kareler: number[] = [];
  private son = 0;
  private en = 1e9;
  private readonly satirlar: string[] = [];
  hazir = 0;
  hazirInen = 0;
  constructor(private readonly game: Game) {
    const say = (t: number) => {
      requestAnimationFrame(say);
      if (this.son) this.kareler.push(t - this.son), (this.en = Math.min(this.en, t - this.son));
      this.son = t;
    };
    requestAnimationFrame(say);
    game.renderer.domElement.addEventListener('webglcontextlost', () => kopma++);
    setInterval(() => this.ozet(), 10_000);
    const bitir = effect(() => {
      if (!ui.ready.value || this.hazir) return;
      this.hazir = (performance.now() - 0) / 1000;
      this.hazirInen = inen().ag;
    });
    void bitir;
  }
  private durum() {
    const s = this.game.stats();
    return { ...s, b: this.game.step_, bellek: kartBellegi() };
  }
  private aralik = { orta: 0, kotu: 0 };
  private ozet(): void {
    const k = this.kareler.splice(0).filter((x) => x < 2000).sort((a, b) => a - b);
    if (!k.length || document.hidden) return;
    this.aralik = { orta: Math.round(1000 / k[k.length >> 1]!), kotu: Math.round(1000 / k[Math.floor(k.length * 0.98)]!) };
    if (ui.phase.peek() !== 'oyun') return;
    const d = this.durum();
    this.satirlar.push(`${sn()} sn: ${this.aralik.orta} kare/sn (en kötü %2: ${this.aralik.kotu}), basamak ${d.b}, ${(d.triangles / 1e6).toFixed(2)} M üçgen, ${d.calls} çağrı, işlemci ${d.cpu} ms, kart ${mb(d.bellek.toplam)}, ${ui.halim.peek()}${ui.air.peek() ? ' harita' : ''}`);
    if (this.satirlar.length > 60) this.satirlar.shift();
  }
  tek(): string {
    return ui.phase.value === 'oyun' ? `${this.game.stats().fps} kare` : 'Ölçüm';
  }
  kisa(): string {
    const d = this.durum(), c = this.game.renderer.domElement;
    return [
      `${d.fps} kare/sn · ${this.aralik.orta || '-'} (en kötü %2: ${this.aralik.kotu || '-'})`,
      `kademe ${TEL.on ? TEL.kademe : 'bilgisayar'} · basamak ${d.b} · ${c.width}×${c.height}`,
      `${(d.triangles / 1e6).toFixed(2)} M üçgen · ${d.calls} çağrı · işlemci ${d.cpu.toFixed(1)} ms`,
      `kart ~${mb(d.bellek.toplam)} (en çok ${mb(d.bellek.enCok)}) · inen ${mb(inen().ag)}`,
      ...(this.hazir ? [`şehir ${this.hazir.toFixed(0)} sn'de hazır`] : [`hazırlanıyor %${Math.round(ui.load.value * 100)}`]),
    ].join('\n');
  }
  uzun(): string {
    const c = oku(TEL.kart), gl = this.game.renderer.getContext() as WebGL2RenderingContext, d = this.durum(), v = window.visualViewport, st = getComputedStyle(document.documentElement);
    const p = (k: number) => String(gl.getParameter(k)), i = inen(), pay = d.b >= 0 ? BASAMAK[d.b] : null;
    const m = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    const guvenli = document.createElement('div');
    guvenli.style.cssText = 'position:fixed;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.append(guvenli);
    const centik = getComputedStyle(guvenli).padding;
    guvenli.remove();
    const adim = performance.getEntriesByType('measure').filter((e) => e.name.startsWith('biga ') && e.duration > 250).map((e) => `${e.name.slice(5)} ${(e.startTime / 1000).toFixed(1)}+${(e.duration / 1000).toFixed(1)}`);
    return [
      `Biga telefon ölçümü, sürüm ${__BUILD__}`,
      this.kisa(),
      `\nCİHAZ\n${c.ua}`,
      `${uygulama(c.ua) || 'tarayıcı'} · ekran ${c.kisa}×${c.uzun} @${c.oran} · pencere ${innerWidth}×${innerHeight} · görünen ${v ? `${Math.round(v.width)}×${Math.round(v.height)}` : '-'} · çentik ${centik} · klavye ${st.getPropertyValue('--klavye').trim()}`,
      `kart ${c.kart || '-'} · hız ${TEL.hiz} · çekirdek ${c.cekirdek} · bellek ${c.bellek ?? '-'} GB${m ? ` · betik ${mb(m.usedJSHeapSize)}` : ''}`,
      `en kısa kare ${this.en < 1e8 ? this.en.toFixed(1) : '-'} ms (33 ise düşük güç kipi) · yarıda kalma ${olumler()} · görüntü kopması ${kopma}`,
      `sınırlar: doku ${p(gl.MAX_TEXTURE_SIZE)}, katman ${p(gl.MAX_ARRAY_TEXTURE_LAYERS)}, birim ${p(gl.MAX_TEXTURE_IMAGE_UNITS)}/${p(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)}, varying ${p(gl.MAX_VARYING_VECTORS)}, uniform ${p(gl.MAX_VERTEX_UNIFORM_VECTORS)}/${p(gl.MAX_FRAGMENT_UNIFORM_VECTORS)}`,
      `ekler: ${(gl.getSupportedExtensions() ?? []).filter((x) => /multi_draw|compress|color_buffer|aniso|parallel|float/i.test(x)).map((x) => x.replace(/^(WEBGL|EXT|OES|KHR)_/, '')).join(', ')}`,
      `\nAYAR kademe ${TEL.kademe}, basamak ${d.b}${pay ? ` (${JSON.stringify(pay)})` : ''}, ${TEL.piksel} Mp, kenar ${TEL.aa ? 'yumuşak' : 'düz'}, doku ${TEL.doku}, istek ${ui.settings.value.telefon}${ui.settings.value.kare30 ? ', 30 kare' : ''}`,
      `kart belleği: doku ${mb(d.bellek.doku)}, tampon ${mb(d.bellek.tampon)}, yüzey ${mb(d.bellek.yuzey)}, en çok ${mb(d.bellek.enCok)}`,
      `en büyükler: ${enBuyukler().join('; ')}`,
      `ses ${this.game.sound.stats()?.state ?? 'yok'}, bağlantı ${ui.net.value}, gecikme ${this.game.net.ping} ms`,
      `\nYÜKLEME hazır ${this.hazir.toFixed(1)} sn, o ana kadar ${(this.hazirInen / 1e6).toFixed(1)} MB; şimdi ${(i.ag / 1e6).toFixed(1)} MB, ${i.sayi} dosya (açılmış ${(i.acik / 1e6).toFixed(0)} MB)`,
      `adımlar (başlangıç+süre, sn): ${adim.join('; ')}`,
      `oyun adımları (ms): ${JSON.stringify(d.took)}`,
      `en uzun parçalar (ms): ${JSON.stringify(this.game.hitches())}`,
      `geç gölgelendirici: ${d.late.length}, atlanan çizim: ${d.missing}`,
      `\nHER 10 SANİYE\n${this.satirlar.join('\n') || '-'}`,
      `\nOLAYLAR\n${dokum.join('\n') || '-'}`,
      `\nHATALAR\n${hatalar.join('\n') || 'yok'}`,
      `\n${karaKutu()}`,
    ].join('\n');
  }
}

/** Instagram'ın tarayıcısı panoya izin vermeyebilir: önce yeni yol, sonra eskisi, o da olmazsa yazı seçili durur. */
async function kopyala(t: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    const a = document.createElement('textarea');
    a.value = t;
    a.readOnly = true;
    a.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;font-size:16px;-webkit-user-select:text;user-select:text';
    document.body.append(a);
    a.focus();
    a.setSelectionRange(0, t.length);
    let oldu = false;
    try {
      oldu = document.execCommand('copy');
    } catch {
      // Aşağıda elle seçilir.
    }
    a.remove();
    return oldu;
  }
}

function Pencere({ o, kapat }: { o: Olcum; kapat: () => void }) {
  const [, tik] = useState(0);
  const [yazi, setYazi] = useState('');
  const [dur, setDur] = useState('Sonucu kopyala');
  const [genis, setGenis] = useState(false);
  useEffect(() => {
    const t = setInterval(() => tik((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const son = hatalar.at(-1);
  // Kapalıyken yalnız küçük bir düğme: giriş ekranını ve oyunu örtmesin.
  if (!genis) return <div class="olcum"><button type="button" class="kucuk-olcum" onClick={() => setGenis(true)} aria-label="Ölçümü aç">{o.tek()}</button></div>;
  return (
    <div class="olcum">
      <pre>{o.kisa()}{son && <><br /><span class="hata">{hatalar.length} hata, son: {son}</span></>}</pre>
      <button type="button" onClick={() => {
        const t = o.uzun();
        // Panoya yazma dokunuşun içinde başlamalı.
        void kopyala(t).then((oldu) => {
          setDur(oldu ? 'Kopyalandı' : 'Yazıyı seçip kopyala');
          setYazi(oldu ? '' : t);
          setTimeout(() => setDur('Sonucu kopyala'), 4000);
        });
      }}>{dur}</button>
      {typeof navigator.share === 'function' && <button type="button" onClick={() => void navigator.share({ text: o.uzun() }).catch(() => {})}>Gönder</button>}
      <button type="button" onClick={() => setGenis(false)}>Küçült</button>
      <button type="button" onClick={kapat}>Kapat</button>
      {yazi && <textarea class="sec" readOnly value={yazi} onFocus={(e) => e.currentTarget.select()} aria-label="Ölçüm sonucu" />}
    </div>
  );
}

let kutu: HTMLElement | null = null;
let olcum: Olcum | null = null;
/** Aç ya da kapat. */
export function pencere(game: Game, ac = !kutu): void {
  if (!ac) {
    if (kutu) (render(null, kutu), kutu.remove());
    kutu = null;
    return;
  }
  olcum ??= new Olcum(game);
  if (kutu) return;
  kutu = document.createElement('div');
  document.body.append(kutu);
  render(<Pencere o={olcum} kapat={() => pencere(game, false)} />, kutu);
}
