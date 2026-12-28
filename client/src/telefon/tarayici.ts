import { effect } from '@preact/signals';
import type { Game } from '../game/game';
import * as ui from '../ui/state';
import { donecek, kayip } from './bekci';
import { adim, kapaniyor } from './kutu';
import { TEL } from './butce';

declare global {
  interface Window { /** client/public/kapi.js: cihaz kaldırmıyorsa oyunun yerine duran sayfa. */ kapi?: (neden: string) => void }
}
/** Oyunun yerine kısa anlatım ve resimler; o betik yoksa bir cümle. */
export function kapat(neden: string): void {
  if (window.kapi) window.kapi(neden);
  else ui.failure.value = 'Bu tarayıcı Biga’yı çizemiyor. Bağlantıyı kopyalayıp bilgisayardan aç.';
}

/** Safari'nin ve uygulama içi tarayıcıların huyları. Oyun kurulmadan önce, bir kez. */
export function hazirla(): void {
  const kok = document.documentElement;
  kok.classList.toggle('telefon', TEL.on);
  ui.dokunma.value = TEL.on;
  effect(() => void kok.classList.toggle('dokunma', ui.dokunma.value));
  // `?coklu=0`: tek çağrıda çok parça çizen ek yokmuş gibi; bir telefonda binalar ya da ağaçlar bozuksa suçlu o mu diye bakmak için.
  if (new URLSearchParams(location.search).get('coklu') === '0' && typeof WebGL2RenderingContext !== 'undefined') {
    const asil = WebGL2RenderingContext.prototype.getExtension;
    WebGL2RenderingContext.prototype.getExtension = function (this: WebGL2RenderingContext, ad: string) {
      return ad === 'WEBGL_multi_draw' ? null : (asil as (this: WebGL2RenderingContext, ad: string) => unknown).call(this, ad);
    } as typeof asil;
  }
  if (!TEL.on) return;

  // Ses: telefonun sessiz anahtarına uyar ve çalan müziği kesmez.
  const n = navigator as Navigator & { audioSession?: { type: string } };
  try {
    if (n.audioSession) n.audioSession.type = 'ambient';
  } catch {
    // Eski Safari bilmez.
  }
  // Safari iki parmakla büyütmeyi `user-scalable=no` ile kapatmıyor.
  for (const e of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(e, (x) => x.preventDefault(), { passive: false });
  document.addEventListener('touchmove', (e) => e.touches.length > 1 && e.cancelable && e.preventDefault(), { passive: false });

  // Klavye yalnız görünen alanı küçültür; sayfa kaydıysa klavye kapanınca geri alınır.
  const v = window.visualViewport;
  const yer = () => {
    const k = v ? Math.max(0, innerHeight - v.height - v.offsetTop) : 0;
    kok.style.setProperty('--klavye', k > 90 ? `${Math.round(k)}px` : '0px');
    if (k <= 90 && (scrollY || scrollX)) scrollTo(0, 0);
  };
  v?.addEventListener('resize', yer);
  v?.addEventListener('scroll', yer);
  // Uygulama içi tarayıcılar yeni boyu dönüşten sonra, bazen iki kez söyler.
  const donunce = () => [60, 250, 700].forEach((ms) => setTimeout(() => (yer(), dispatchEvent(new Event('resize'))), ms));
  addEventListener('orientationchange', donunce);
  document.addEventListener('visibilitychange', () => !document.hidden && donunce());
}

/**
 * Ekran kartı bağlantısı koptu (arka planda bellek istendi, sürücü düştü). Dokuların çoğu bir kez çizilip bırakıldığı için
 * yerinde onarılmaz: oyun kaldığı yeri saklar, sayfayı yeniler ve oyuncuyu aynı yere indirir.
 */
export function kopunca(game: Game): void {
  const c = game.renderer.domElement;
  c.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    adim('ekran kartı bağlantısı koptu');
    const n = kayip();
    game.renderer.setAnimationLoop(null);
    if (n > 3) return kapat('kopuk');
    ui.tell('Görüntü koptu, kaldığın yerden yeniden açılıyor', 60_000);
    const yenile = () => {
      if (document.hidden) return void document.addEventListener('visibilitychange', yenile, { once: true });
      if (ui.phase.peek() === 'oyun') donecek();
      setTimeout(() => (kapaniyor(), location.reload()), 700);
    };
    yenile();
  });
}
