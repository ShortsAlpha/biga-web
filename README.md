# Biga

**[Oyna: biga.yadaumur.dev](https://biga.yadaumur.dev)** · **[yadaumur.dev](https://yadaumur.dev)**

Çanakkale'nin Biga ilçesi, tarayıcıda. Gerçek sokaklarında yürüyüp araba, minibüs ve köy otobüsü sürebildiğin 3D bir serbest dolaşma oyunu.

![İstiklal Caddesi](media/istiklal.jpg)

| | |
|---|---|
| ![Ana köprünün başı ve saat kulesi](media/kopru-basi.jpg) | ![Ana köprü ve Biga Çayı](media/ana-kopru.jpg) |
| ![Hükümet Meydanı](media/hukumet-meydani.jpg) | ![Akşam balıkçılar](media/balikcilar.jpg) |

> Yapım aşamasında. Binaların yeri ve şekli gerçek haritadan gelir. Çarşının ana sokakları tek tek gerçeğine bakılarak yapıldı; diğer yerlerde cephelerin çoğu tahmindir ve sokak sokak düzeltiliyor.

## Neler var

- **Şehir:** yaklaşık 11 km², 11 binden fazla bina, 195 km bağlı yol ağı, tabelalarıyla gerçek dükkânlar, elle modellenmiş simge yapılar, şehrin içinden geçen çay ve köprüleri.
- **Kendi sokağını bul:** sokak ya da dükkân ara, kuşbakışından önüne in, fotoğrafını çek, yerini arkadaşına gönder.
- **Telefonda da:** ekrandaki çubuk ve düğmelerle yürünür, araba sürülür. Henüz deneme aşamasında; en iyisi bilgisayar.
- **Arkadaşlarla:** davet bağlantısı olanlar aynı şehirde buluşur, aynı arabaya biner, sohbet eder. Diğer herkes tek başına gezer.
- **Araçlar:** araba, taksi, motosiklet, belediye minibüsü, Biga Birlik ve köy otobüsü. Köy otobüsü virajda yatar, yolcular söylenir.
- **Yaşayan sokaklar:** 360 kadar araç, binden fazla insan, kapısında duran esnaf, kahvede oturanlar, kediler ve köpekler. Hepsi sunucu saatinden hesaplanır; herkes aynısını görür, ağdan geçmez.
- **Gece ve gündüz:** şehir Biga'nın gerçek saatini izler.

## Teknoloji

TypeScript, [three.js](https://threejs.org), Preact, Vite. Online tarafı tek bir Cloudflare Worker ve Durable Object. Sesler ElevenLabs ile üretildi.

| Klasör | İçerik |
|---|---|
| `client/src/world` | Arazi, yol, bina, ağaç, su, ışık |
| `client/src/game` | Oyuncu, araçlar, trafik, yayalar, ses |
| `client/src/net`, `worker`, `shared` | Bağlantı, oda sunucusu, ortak mesaj tipleri |
| `tools` | Harita verisinden dünya dosyalarını üreten betikler |

## Çalıştırma

```bash
npm install
cp .dev.vars.example .dev.vars   # arkadaşların davet anahtarını buraya yaz
npm run dev                      # http://127.0.0.1:5190
```

Oyunu herkes bilgisayardan ya da telefondan açabilir ve şehirde tek başına gezer. Yanlış bir yer gören "Burası böyle değil" ile not bırakır. Adresi bir kez `/#davet=<anahtar>` ile açan tarayıcı arkadaş sayılır: davetliler aynı şehirde birlikte oynar.

`?stub=1` ile küçük bir deneme şehri açılır. Node 22 ya da üstü gerekir.

**Repoda olmayanlar:** uydu görüntüsünden üretilen zemin dosyaları (`client/public/world/sat`, `client/public/zemin`) ve ham harita verisi. Lisansları yeniden dağıtıma uygun olmadığı ya da çok büyük oldukları için dışarıda duruyorlar; bu yüzden taze bir kopyada gerçek şehrin zemini eksik görünür.

## Kaynaklar

- Harita: © [OpenStreetMap](https://www.openstreetmap.org/copyright) katkıda bulunanlar, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). `client/public/world/world.json` bu veriden türetilmiştir ve aynı lisansa tabidir.
- Yer ve bina verisi: [Overture Maps Foundation](https://overturemaps.org).
- Yükseklik: [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) (Mapzen/Tilezen, AWS Open Data).
- Dokular: [Poly Haven](https://polyhaven.com) ve [ambientCG](https://ambientcg.com), CC0. Liste: `client/public/tex/KAYNAK.md`.

Bu bir hayran projesidir; adı geçen belediye, kurum ve işletmelerle resmî bir bağı yoktur. Bir işletmenin adının kaldırılmasını isteyen, issue açabilir.
