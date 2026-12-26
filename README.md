# Biga

**[yadaumur.dev](https://yadaumur.dev)**

Çanakkale'nin Biga ilçesi, tarayıcıda. Gerçek sokaklarında arkadaşlarınla yürüyüp araba, minibüs ve köy otobüsü sürebildiğin 3D bir serbest dolaşma oyunu.

![İstiklal Caddesi](media/istiklal.jpg)

| | |
|---|---|
| ![Kıbrıs Şehitleri köprüsü](media/kopru.jpg) | ![Belediye önü](media/belediye.jpg) |
| ![Belediye minibüsü](media/belediye-minibusu.png) | ![Köy otobüsleri](media/otobus-alani.png) |

> Yapım aşamasında. Binaların yeri ve şekli gerçek haritadan gelir; cephelerin çoğu gözleme ve tahmine dayanır, dükkânlar bugünküyle birebir aynı olmayabilir.

## Neler var

- **Şehir:** yaklaşık 11 km², 11 binden fazla bina, 195 km bağlı yol ağı, tabelalarıyla gerçek dükkânlar, elle modellenmiş simge yapılar, şehrin içinden geçen çay ve köprüleri.
- **Online:** 8 kişiye kadar aynı şehirde. Aynı arabaya binilir, sohbet edilir, bağlantı kopunca koltuk korunur.
- **Araçlar:** 13 tür. Köy otobüsü virajda yatar, yolcular söylenir.
- **Yaşayan sokaklar:** trafik, yayalar, kapısında duran esnaf, kahvede oturanlar. Hepsi sunucu saatinden hesaplanır; herkes aynısını görür, ağdan geçmez.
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

Oyuna herkes adını yazıp girer. Adresi bir kez `/#davet=<anahtar>` ile açan tarayıcı arkadaş sayılır: binalarla ilgili düzeltme notu yazabilir.

`?stub=1` ile küçük bir deneme şehri açılır. Node 22 ya da üstü gerekir.

**Repoda olmayanlar:** uydu görüntüsünden üretilen zemin dosyaları (`client/public/world/sat`, `client/public/zemin`) ve ham harita verisi. Lisansları yeniden dağıtıma uygun olmadığı ya da çok büyük oldukları için dışarıda duruyorlar; bu yüzden taze bir kopyada gerçek şehrin zemini eksik görünür.

## Kaynaklar

- Harita: © [OpenStreetMap](https://www.openstreetmap.org/copyright) katkıda bulunanlar, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). `client/public/world/world.json` bu veriden türetilmiştir ve aynı lisansa tabidir.
- Yer ve bina verisi: [Overture Maps Foundation](https://overturemaps.org).
- Dokular: [Poly Haven](https://polyhaven.com) ve [ambientCG](https://ambientcg.com), CC0. Liste: `client/public/tex/KAYNAK.md`.

Bu bir hayran projesidir; adı geçen belediye, kurum ve işletmelerle resmî bir bağı yoktur. Bir işletmenin adının kaldırılmasını isteyen, issue açabilir.
