/**
 * Everything the site keeps on a visitor's device, as it is written in "Hakkında". tests/gizlilik.test.ts compares it with the code:
 * whoever stores something new adds a line here.
 */
export const STORED: Record<string, string> = {
  'biga-oyuncu': 'Karakterin ve rengin; davetliysen takma adın',
  'biga-yuz': 'Karakterinin küçük resmi',
  'biga-yer': 'Oyunda en son durduğun yer, kaldığın yerden başlayasın diye',
  'biga-ayar': 'Ayarların: görüntü, ses, fare',
  'biga-ipucu': 'Hangi ipuçlarını gördüğün ve kaç saniye oynadığın, aynı şey bir daha çıkmasın diye',
  'biga-duzelt-bekleyen': 'Davetliysen, yazıp da henüz gönderilemeyen “Binayı düzelt” notların',
  'biga-not-bekleyen': '“Burası böyle değil” notun, bağlantı gelince gönderilsin diye',
  'biga-davet': 'Davet bağlantısıyla geldiysen onun anahtarı',
  'biga-sid': 'Bu sekmenin rastgele numarası; saatte 10 not sınırı ve arkadaşların bağlantısı için, sekme kapanınca silinir',
  'biga-yeniden': 'Güncelleme sırasında sayfanın bir kez yenilendiği; sekme kapanınca silinir',
  'biga-dosya': 'Bir dosya inemediğinde sayfanın ne zaman yenilendiği; sekme kapanınca silinir',
  'biga-kutu': 'Telefonda oyunun nasıl yüklendiği ve yarıda kapanıp kapanmadığı; bir dahaki sefer daha hafif açılsın diye, sen kopyalamazsan hiçbir yere gitmez',
  'biga-kayip': 'Ekran kartının görüntüyü bırakıp bırakmadığı',
  'biga-don': 'Sayfa kendini yenilerse nereye döneceği',
};
/** Kept by earlier versions and no longer needed: taken away at the next visit. */
const GONE = ['biga-esek'];
export function tidy(): void {
  try {
    for (const k of GONE) localStorage.removeItem(k);
  } catch {
    // Without storage there is nothing to take away.
  }
}
