/*
 * Biga'yi cizemeyen cihazin sayfasi. Oyunun kendisinden once yuklenir ve en eski tarayicida da calissin diye eski yazimdadir
 * (var, function; ok yok). window.kapi(neden) oyunun yerine gecer; nedenler: webgl, eski, kart, agir, kopuk, dosya.
 */
(function () {
  var NEDEN = {
    webgl: 'Bu tarayıcı üç boyutlu çizemiyor.',
    eski: 'Tarayıcın biraz eski. Telefonunu güncellersen burada da açılır.',
    kart: 'Bu telefonun ekran kartı koca bir şehre yetmiyor.',
    agir: 'Şehir bu telefona ağır geldi, yarıda kaldı.',
    kopuk: 'Telefon görüntüyü üst üste bıraktı.',
    dosya: 'Oyunun bir parçası inemedi. Az önce güncellenmiş olabilir; bir dakika sonra yeniden dene.'
  };
  var RESIM = [['kapi-1.webp', 'Biga’da bir çarşı sokağı, dükkânlar ve yürüyenler'], ['kapi-2.webp', 'Akşamüstü Biga sokağı'], ['kapi-3.webp', 'Gece Biga, sokak lambaları ve ışıklı vitrinler']];
  var STIL = '#kapi{position:fixed;left:0;top:0;right:0;bottom:0;z-index:50;overflow:auto;-webkit-overflow-scrolling:touch;background:#0b4da2;color:#fff;font:17px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
    '#kapi .ic{max-width:560px;margin:0 auto;padding:36px 22px 40px;padding-top:calc(36px + env(safe-area-inset-top,0px));padding-bottom:calc(40px + env(safe-area-inset-bottom,0px))}' +
    '#kapi h1{font-size:64px;line-height:.9;margin:0 0 18px;font-weight:800;letter-spacing:.01em;text-transform:uppercase}#kapi p{margin:0 0 14px}#kapi .n{font-size:20px;font-weight:650}' +
    '#kapi button{display:block;width:100%;min-height:52px;margin:0 0 10px;border:0;border-radius:9px;background:#ffb020;color:#241700;font:700 18px/1.2 inherit;font-family:inherit;font-size:18px;font-weight:700;cursor:pointer}' +
    '#kapi button.iki{background:transparent;color:#fff;box-shadow:inset 0 0 0 2px rgba(255,255,255,.8);font-size:16px}#kapi img{display:block;width:100%;height:auto;margin:14px 0 0;border-radius:12px;background:#083a7c}' +
    '#kapi input,#kapi textarea{width:100%;box-sizing:border-box;margin:0 0 10px;padding:12px;border:0;border-radius:9px;font-size:16px;color:#14181d;background:#fff}#kapi small{display:block;margin-top:18px;opacity:.85;font-size:13px}';

  function el(ad, yazi, sinif) {
    var e = document.createElement(ad);
    if (yazi) e.appendChild(document.createTextNode(yazi));
    if (sinif) e.className = sinif;
    return e;
  }
  /* Instagram gibi uygulamaların kendi penceresi çoğu zaman üç boyutlu çizemez; aynı telefonun tarayıcısı çizer. */
  var UA = navigator.userAgent || '', ICERIDE = /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|BytedanceWebview|WhatsApp|; wv\)/.test(UA), ANDROID = /Android/.test(UA);
  function disarida(ic) {
    ic.appendChild(el('p', ANDROID ? 'Şu an bir uygulamanın içindesin. Chrome’da çoğu zaman açılır: düğmeye dokun ya da sağ üstteki üç noktadan “Tarayıcıda aç”ı seç.' : 'Şu an bir uygulamanın içindesin. Safari’de çoğu zaman açılır: sağ üstteki üç noktaya dokun, “Harici tarayıcıda aç”ı seç.'));
    if (!ANDROID) return;
    var c = el('button', 'Chrome’da aç');
    c.type = 'button';
    c.onclick = function () { location.href = 'intent://' + location.host + '/#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(adres()) + ';end'; };
    ic.appendChild(c);
  }
  function adres() { return location.protocol + '//' + location.host + '/'; }
  function kopyala(dugme, kutu) { panoya(adres(), dugme, kutu, ICERIDE ? 'Kopyalandı, tarayıcına yapıştır' : 'Kopyalandı, şimdi bilgisayara gönder'); }
  function panoya(t, dugme, kutu, son) {
    function oldu() { dugme.firstChild.nodeValue = son; }
    function elle() {
      var alan = el(t.length > 200 ? 'textarea' : 'input');
      alan.value = t;
      alan.readOnly = true;
      alan.setAttribute('aria-label', t.length > 200 ? 'Sonuç' : 'Bağlantı');
      kutu.insertBefore(alan, dugme);
      alan.focus();
      try { alan.setSelectionRange(0, t.length); } catch (x) {}
      var tamam = false;
      try { tamam = document.execCommand('copy'); } catch (x) {}
      if (tamam) { oldu(); kutu.removeChild(alan); } else dugme.firstChild.nodeValue = 'Üsttekini basılı tutup kopyala';
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(oldu, elle);
    else elle();
  }

  /* --- kara kutu: client/src/telefon/kutu.ts ile aynı kayıt ve aynı kurallar (tests/telefon.test.ts ikisini karşılaştırır) */
  var KUTU = 'biga-kutu', GUN = 864e5, SURUM = (document.currentScript && document.currentScript.getAttribute('data-surum')) || 'dev', sebep = '';
  function kutu() {
    try { return JSON.parse(localStorage.getItem(KUTU) || '{}') || {}; } catch (x) { return {}; }
  }
  function sakla(d) {
    try { localStorage.setItem('biga-kutu', JSON.stringify(d)); } catch (x) {}
  }
  /* Kendiliğinden başlamamalı mı? Öyleyse yarıda kalan açılışı kayda geçirir. */
  function durmali(simdi) {
    var d = kutu();
    /* Başka sürümün kaydı sayılmaz; kutu.ts de baştan başlar. */
    if (d.surum !== SURUM) return false;
    var p = d.simdi, oldu = !!p && p.hal !== 'gizli' && simdi - p.son < GUN;
    if (simdi - (d.olumT || 0) > GUN) { d.olum = 0; d.durdu = false; }
    if (p && !oldu && p.oyun >= 60) { d.olum = 0; d.durdu = false; }
    if (d.zorla) return false;
    var gec = oldu && p.seviye === 0 && simdi - p.son >= 20000, once = 0;
    if (oldu) once = p.seviye === 0 ? (p.son - (d.olumS || d.olumT || 0) < 600000 ? d.olum || 0 : 0) : p.oyun >= 60 ? 0 : d.olum || 0;
    var kac = once + 1;
    if (oldu && (kac >= 2 || (p.seviye === 0 && !gec))) d.durdu = true;
    if (!d.durdu) return false;
    if (oldu) { d.olum = kac; d.olumT = simdi; d.olumS = p.son; if (!d.yarim || (p.iz || []).length > 3) d.yarim = p; if (!gec) { d.saglam = 0; d.tavan = Math.max(0, p.seviye - 1); d.tavanT = simdi; } d.seviye = 0; }
    sebep = oldu ? 'az önce yarıda kaldı (' + Math.round((simdi - p.son) / 1000) + ' sn önceki son yazı)' : 'yeni bir yarıda kalma yok; ' + Math.round((simdi - (d.olumT || 0)) / 1000) + ' sn önceki yüzünden hiç denenmedi';
    d.simdi = null;
    sakla(d);
    return true;
  }
  function yazi(k) {
    return 'seviye ' + k.seviye + ', ' + k.hal + ', oyun ' + k.oyun + ' sn, son yazı ' + Math.round((k.son - k.t) / 1000) + '. sn\n' + k.cihaz + '\n(saniye, adım, ekran kartı MB; + başladı, - bitti)\n' + (k.iz || []).join('\n');
  }
  function kayit() {
    var d = kutu();
    return 'Biga kara kutu: ' + (d.olum || 0) + ' kez yarıda kaldı\nSayfa neden geldi: ' + (sebep || 'oyun kendisi kapattı') + '\nSayfanın sürümü ' + SURUM + ', kaydın sürümü ' + (d.surum || 'eski') + (d.yarim ? '\n\nYARIDA KALAN\n' + yazi(d.yarim) : '') + (d.simdi ? '\n\nBU AÇILIŞ\n' + yazi(d.simdi) : '');
  }
  /* Yenileme değil yeni bir gidiş: Safari yenilenen sayfanın çöküşlerini birlikte sayar. */
  function yenidenGit() {
    var q = location.search.replace(/[?&]ac=[^&]*/g, '').replace(/^&/, '?');
    location.replace(location.pathname + q + (q ? '&' : '?') + 'ac=' + new Date().getTime().toString(36) + location.hash);
  }

  window.kapi = function (neden) {
    if (document.getElementById('kapi')) return;
    var stil = el('style', STIL), kok = el('div'), ic = el('div', '', 'ic'), i;
    kok.id = 'kapi';
    ic.appendChild(el('h1', 'Biga'));
    ic.appendChild(el('p', NEDEN[neden] || NEDEN.webgl, 'n'));
    var dosya = neden === 'dosya', dis = ICERIDE && (neden === 'webgl' || neden === 'eski' || neden === 'kopuk');
    if (dis) disarida(ic);
    else if (!dosya) ic.appendChild(el('p', 'Biga’nın sokakları, dükkânları ve arabaları tarayıcıda gezilen bir oyun oldu. En iyisi bilgisayarda: bağlantıyı kopyala, orada aç.'));
    var k = el('button', 'Bağlantıyı kopyala');
    k.type = 'button';
    k.onclick = function () { kopyala(k, ic); };
    if (dis) k.className = 'iki';
    if (!dosya) ic.appendChild(k);
    if (navigator.share && !dosya) {
      var g = el('button', 'Bağlantıyı gönder', 'iki');
      g.type = 'button';
      g.onclick = function () { navigator.share({ title: 'Biga', url: adres() }).then(null, function () {}); };
      ic.appendChild(g);
    }
    if (neden === 'agir' || neden === 'kopuk' || dosya) {
      var y = el('button', dosya ? 'Yeniden dene' : 'En hafif hâliyle dene', dosya || neden === 'agir' ? '' : 'iki');
      y.type = 'button';
      y.onclick = function () {
        if (!dosya) { var d = kutu(); d.zorla = true; d.simdi = null; sakla(d); }
        try { sessionStorage.removeItem('biga-kayip'); sessionStorage.removeItem('biga-yeniden'); } catch (x) {}
        y.firstChild.nodeValue = 'Açılıyor';
        yenidenGit();
      };
      if (neden === 'agir') ic.insertBefore(y, k); else ic.appendChild(y);
      if (neden === 'agir') k.className = 'iki';
    }
    if (neden === 'agir' || neden === 'kopuk') {
      var s = el('button', 'Sonucu kopyala', 'iki');
      s.type = 'button';
      s.onclick = function () { panoya(kayit(), s, ic, 'Kopyalandı'); };
      ic.appendChild(s);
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

  /* Yarıda kalmış telefon: betik başlıkta durur, burada her şey kesilir; ne oyun iner ne ekran kartı açılır. */
  if (!/[?&]telefon=0/.test(location.search) && durmali(new Date().getTime())) {
    /* Belgenin gerisi düz yazıya döner: hiçbir betik etiketi oluşmaz, sayfa yine de olağan biçimde biter ve çizilir. */
    if (document.readyState === 'loading') document.write('<title>Biga, oyun oldu</title></head><body><plaintext style="display:none">');
    window.kapi('agir');
    return;
  }

  /* Modül hiç calismayan cok eski tarayici: oyunun betigi sessizce atlanir, sayfa bos kalirdi. */
  var modul = 'noModule' in document.createElement('script');
  if (!modul || typeof DecompressionStream === 'undefined' || typeof Promise === 'undefined') {
    var ac = function () { window.kapi('eski'); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ac);
    else ac();
  }
})();
