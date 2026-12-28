import { describe, expect, it } from 'vitest';
import { rude } from '../worker/suzgec';

describe('the word filter', () => {
  it.each([
    'Ayşe', 'Işıl', 'IŞIK', 'Aşık Veysel', 'Amina', 'Amina Koç', 'Amina Koyuncu', 'Kamil', 'Ramazan', 'Diyar Akın', 'Habib Nebi', 'Yara Kemal', 'Picasso', 'Klasik', 'Müzik', 'Eksiktir', 'Basık', 'Bigalı 17', 'Gönen', 'Amasyalı', 'Çok Şık', 'Sıkıntı Yok', 'sikinti yok', 'Şikayetçi',
    'Kaşar Peyniri', 'Gavurdağı', 'Boksör', 'Seksen', 'Kanal 17', 'Analı Kuzulu', 'Nazif', 'Nazilli', 'A. M.', 'Sikorski', 'Mal Pazarı', 'Götze', 'Gotik',
  ])('%s is fine', (n) => expect([rude(n), rude(n, true)]).toEqual([false, false]));
  it.each([
    'orospu', 'OROSPU', 'Or0spu', 'o r o s p u', 'oroooospu', 'sik', 's.i.k', 's1k', 'S İ K', 'SİKTİR', 'sıktır', 'siktirrr git', 'sktr', 'yarrak', 'yarrrrak', 'amcık', 'AMCIK', 'amk', '4mk', 'a.m.k', 'amına koyim', 'amina koyim', 'am1na koyim', 'piç', 'p i ç', 'göt', 'g0t', 'pezevenk',
    'ibne', 'i.b.n.e', 'kahpe', 'şerefsiz', 'geri zekalı', 'salak', 'fuck you', 'n1gger', '$iktir', 'şiktir',
  ])('%s is not', (n) => expect(rude(n)).toBe(true));
  it('lets people write whole sentences', () => {
    for (const t of [
      'Burası artık pastane değil, üstüne iki kat daha çıktılar, rengi de sarı oldu.', 'Mal sahibi değişti, eski tabela söküldü. Köşede çay ocağı var, arkası açık otopark.', 'Balkonlar çok sık, aralarında klima yok; camlar da büyük olmalı.',
      'Bu sokak tek yön, girişte duba var. Okul çıkışı sıkışık oluyor.', 'Dükkân kapandı, kiralık yazıyor. Yanındaki kasap da taşındı.', 'İki katlı, altı kahve, üstü boş. Çatı kiremit değil.',
    ]) expect([t, rude(t, true)]).toEqual([t, false]);
    expect(rude('Bu ne biçim bina o r o s p u', true)).toBe(true);
    expect(rude('Yapanı sikeyim, burası böyle değil', true)).toBe(true);
  });
});
