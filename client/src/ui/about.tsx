import { Window } from './bits';
import * as ui from './state';
import { STORED } from './stored';

const Out = ({ to, children }: { to: string; children: string }) => <a href={to} target="_blank" rel="noopener noreferrer">{children}</a>;

/** What this is, what it is not, whose data it stands on, and what it remembers. Every sentence about storage is checked against the code. */
export function About({ close }: { close: () => void }) {
  const inside = ui.phase.value === 'oyun';
  return (
    <Window title="Hakkında" close={close} wide>
      <div class="about">
        <section>
          <p>Biga’yı seven birinin eğlencesine yaptığı bir oyun. Sokakların ve binaların yeri gerçek haritadan gelir. Cepheler, tabelalar ve içeriler yer yer tahmindir, bugünküyle birebir tutmayabilir.</p>
          <p><b>Resmî değildir.</b> Belediyeyle, kurumlarla ve adı geçen işletmelerle bir bağı yoktur, hiçbiri adına konuşmaz.</p>
        </section>
        <section>
          <h3>Burası benim dükkânım</h3>
          <p>Yanlışsa düzeltelim, istemiyorsan kaldıralım. Oyunda dükkânının önüne git, ona bak ve <b>Burası böyle değil</b>’e bas; “İşletme benim, kaldırılsın”ı seç. Adını, telefonunu sormuyoruz.</p>
          {inside && <button type="button" class="go" onClick={() => (ui.panel.value = 'duzelt')}>Burası böyle değil</button>}
        </section>
        <section>
          <h3>Gizlilik</h3>
          <p>Hesap yok, şifre yok, reklam yok, çerez yok. Oyunda tek başına gezersin; nerede olduğunu kimse görmez.</p>
          <ul>
            <li><b>Toplu sayılar</b> tutarız: kaç kez girildi, şehir kaç saniyede açıldı, ne kadar oynandı, telefon mu bilgisayar mı, hangi tarayıcı, hangi görüntü ayarı, akıcı mıydı, hangi hata çıktı.</li>
            <li><b>Neler merak edildi</b>, onu da sayarız: giriş ekranında aranan ve bulunamayan adlar, en çok gezilen sokaklar, sürülen araçlar, çekilen resim ve bulunan eşek sayısı.</li>
            <li><b>Kimin yaptığı yazılmaz.</b> Ziyaretler birbirine bağlanmaz. Aramaya telefon numarası ya da e-posta yazarsan o arama gönderilmez. Günlük sayılar 31 gün sonra silinir; toplam ziyaret ve eşek sayısı kalır.</li>
            <li><b>Çektiğin resim</b> cihazından çıkmaz, ancak sen paylaşırsan gider.</li>
            <li><b>Burası böyle değil</b> notun konusuyla, yeriyle ve yazdığın cümleyle sunucuda durur; yanında kim olduğun yazmaz. Notları yalnız oyunu yapanlar okur.</li>
            <li><b>İnternet adresin</b> hiç kaydedilmez. Sel gibi istekleri durdurmak için ondan, geri çevrilemeyen bir özet çıkarırız ve en çok birkaç saat tutarız.</li>
            <li><b>Not yazdıysan</b> bu özet, sekmenin rastgele numarasınınkiyle birlikte en çok yedi gün durur, sonra silinir. Notları kötüye kullanan engellenebilir: adresi bir gün, sekmesi otuz gün not yazamaz.</li>
            <li>Site Cloudflare üzerinde durur; her sitede olduğu gibi bağlantı kurulurken adresini onlar da görür.</li>
            <li><b>Davetli arkadaşlar</b> birlikte oynar: takma adları, karakterleri ve yerleri yalnız birbirlerine gider. Sohbetlerinin son satırları ve “Binayı düzelt” notları adlarıyla sunucuda durur.</li>
          </ul>
          <details>
            <summary>Cihazında duranlar</summary>
            <p>Yalnız senin tarayıcında, oyun seni hatırlasın diye. Tarayıcının site verilerini silersen hepsi gider.</p>
            <ul>{Object.entries(STORED).map(([k, what]) => <li key={k}>{what} <code>{k}</code></li>)}</ul>
          </details>
        </section>
        <section>
          <h3>Kaynaklar</h3>
          <ul>
            <li>Harita: © <Out to="https://www.openstreetmap.org/copyright">OpenStreetMap katkıda bulunanlar</Out>, <Out to="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</Out>. Oyunun şehir verisi bundan türetildi, aynı lisansla <Out to="https://github.com/ShortsAlpha/biga-web">burada</Out>.</li>
            <li>Yerler ve binalar: <Out to="https://overturemaps.org">Overture Maps Foundation</Out></li>
            <li>Uydu görüntüsü: Esri World Imagery; Esri, Maxar, Earthstar Geographics ve GIS kullanıcı topluluğu</li>
            <li>Yükseklik: <Out to="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles</Out> (Mapzen/Tilezen, AWS Open Data)</li>
            <li>Dokular: <Out to="https://polyhaven.com">Poly Haven</Out> ve <Out to="https://ambientcg.com">ambientCG</Out>, CC0</li>
            <li>Yazı tipleri: Big Shoulders ve Overpass, SIL Open Font License</li>
            <li>Yazılım: three.js ve Preact, MIT</li>
            <li>Sesler yapay zekâyla üretildi, gerçek kişilere ait değildir</li>
          </ul>
        </section>
      </div>
    </Window>
  );
}
