/*
 * Biga'yi cizemeyen cihazin sayfasi. Oyunun kendisinden once yuklenir ve en eski tarayicida da calissin diye eski yazimdadir
 * (var, function; ok yok). window.kapi(neden) oyunun yerine gecer; nedenler: webgl, eski, kart, cokme, kopuk.
 */
(function () {
  var NEDEN = {
    webgl: 'Bu tarayıcı üç boyutlu çizemiyor.',
    eski: 'Tarayıcın biraz eski. Telefonunu güncellersen burada da açılır.',
    kart: 'Bu telefonun ekran kartı koca bir şehre yetmiyor.',
    cokme: 'Şehir bu telefonun belleğine sığmadı, birkaç kez yarıda kaldı.',
    kopuk: 'Telefon görüntüyü üst üste bıraktı.'
  };
  var RESIM = [['kapi-1.webp', 'Biga’da bir çarşı sokağı, dükkânlar ve yürüyenler'], ['kapi-2.webp', 'Akşamüstü Biga sokağı'], ['kapi-3.webp', 'Gece Biga, sokak lambaları ve ışıklı vitrinler']];
  var STIL = '#kapi{position:fixed;left:0;top:0;right:0;bottom:0;z-index:50;overflow:auto;-webkit-overflow-scrolling:touch;background:#0b4da2;color:#fff;font:17px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
    '#kapi .ic{max-width:560px;margin:0 auto;padding:36px 22px 40px;padding-top:calc(36px + env(safe-area-inset-top,0px));padding-bottom:calc(40px + env(safe-area-inset-bottom,0px))}' +
    '#kapi h1{font-size:64px;line-height:.9;margin:0 0 18px;font-weight:800;letter-spacing:.01em;text-transform:uppercase}#kapi p{margin:0 0 14px}#kapi .n{font-size:20px;font-weight:650}' +
    '#kapi button{display:block;width:100%;min-height:52px;margin:0 0 10px;border:0;border-radius:9px;background:#ffb020;color:#241700;font:700 18px/1.2 inherit;font-family:inherit;font-size:18px;font-weight:700;cursor:pointer}' +
    '#kapi button.iki{background:transparent;color:#fff;box-shadow:inset 0 0 0 2px rgba(255,255,255,.8);font-size:16px}#kapi img{display:block;width:100%;height:auto;margin:14px 0 0;border-radius:12px;background:#083a7c}' +
    '#kapi input{width:100%;box-sizing:border-box;margin:0 0 10px;padding:12px;border:0;border-radius:9px;font-size:16px;color:#14181d;background:#fff}#kapi small{display:block;margin-top:18px;opacity:.85;font-size:13px}';

  function el(ad, yazi, sinif) {
    var e = document.createElement(ad);
    if (yazi) e.appendChild(document.createTextNode(yazi));
    if (sinif) e.className = sinif;
    return e;
  }
  function adres() { return location.protocol + '//' + location.host + '/'; }
  function kopyala(dugme, kutu) {
    var t = adres();
    function oldu() { dugme.firstChild.nodeValue = 'Kopyalandı, şimdi bilgisayara gönder'; }
    function elle() {
      var alan = el('input');
      alan.value = t;
      alan.readOnly = true;
      alan.setAttribute('aria-label', 'Bağlantı');
      kutu.insertBefore(alan, dugme);
      alan.focus();
      try { alan.setSelectionRange(0, t.length); } catch (x) {}
      var tamam = false;
      try { tamam = document.execCommand('copy'); } catch (x) {}
      if (tamam) { oldu(); kutu.removeChild(alan); } else dugme.firstChild.nodeValue = 'Üstteki bağlantıyı basılı tutup kopyala';
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(oldu, elle);
    else elle();
  }

  window.kapi = function (neden) {
    if (document.getElementById('kapi')) return;
    var stil = el('style', STIL), kok = el('div'), ic = el('div', '', 'ic'), i;
    kok.id = 'kapi';
    ic.appendChild(el('h1', 'Biga'));
    ic.appendChild(el('p', NEDEN[neden] || NEDEN.webgl, 'n'));
    ic.appendChild(el('p', 'Biga’nın sokakları, dükkânları ve arabaları tarayıcıda gezilen bir oyun oldu. En iyisi bilgisayarda: bağlantıyı kopyala, orada aç.'));
    var k = el('button', 'Bağlantıyı kopyala');
    k.type = 'button';
    k.onclick = function () { kopyala(k, ic); };
    ic.appendChild(k);
    if (navigator.share) {
      var g = el('button', 'Bağlantıyı gönder', 'iki');
      g.type = 'button';
      g.onclick = function () { navigator.share({ title: 'Biga', url: adres() }).then(null, function () {}); };
      ic.appendChild(g);
    }
    if (neden === 'cokme' || neden === 'kopuk') {
      var y = el('button', 'Yine de dene', 'iki');
      y.type = 'button';
      y.onclick = function () {
        try { localStorage.removeItem('biga-cokme'); sessionStorage.removeItem('biga-kayip'); } catch (x) {}
        location.reload();
      };
      ic.appendChild(y);
    }
    for (i = 0; i < RESIM.length; i++) {
      var r = el('img');
      r.src = '/' + RESIM[i][0];
      r.alt = RESIM[i][1];
      r.setAttribute('loading', 'lazy');
      ic.appendChild(r);
    }
    ic.appendChild(el('small', 'Hayran yapımıdır, resmî değildir.'));
    kok.appendChild(ic);
    document.head.appendChild(stil);
    document.body.appendChild(kok);
  };

  /* Modül hiç calismayan cok eski tarayici: oyunun betigi sessizce atlanir, sayfa bos kalirdi. */
  var modul = 'noModule' in document.createElement('script');
  if (!modul || typeof DecompressionStream === 'undefined' || typeof Promise === 'undefined') {
    var ac = function () { window.kapi('eski'); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ac);
    else ac();
  }
})();
