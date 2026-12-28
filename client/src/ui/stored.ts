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
  'biga-esek': 'Eşeği bulduysan kaçıncı olduğun',
  'biga-duzelt-bekleyen': 'Davetliysen, yazıp da henüz gönderilemeyen “Binayı düzelt” notların',
  'biga-not-bekleyen': '“Burası böyle değil” notun, bağlantı gelince gönderilsin diye',
  'biga-davet': 'Davet bağlantısıyla geldiysen onun anahtarı',
  'biga-sid': 'Bu sekmenin rastgele numarası; saatte 10 not sınırı ve arkadaşların bağlantısı için, sekme kapanınca silinir',
  'biga-yeniden': 'Güncelleme sırasında sayfanın bir kez yenilendiği; sekme kapanınca silinir',
  'biga-nobet': 'Oyunun açık olduğu; yarıda kapanırsa bir dahaki sefer daha hafif açılsın diye',
  'biga-cokme': 'Son bir günde kaç kez yarıda kapandığı',
  'biga-kayip': 'Ekran kartının görüntüyü bırakıp bırakmadığı',
  'biga-don': 'Sayfa kendini yenilerse nereye döneceği',
};
