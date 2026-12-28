import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { foundDonkey } from '../net/sayilar';
import { Window } from './bits';
import { DONKEY, donkeyCard } from './photo/donkey';
import { Shot } from './photo/shot';
import * as ui from './state';

/** On this device: that it was found, and the finder’s number. Neither when nor where. */
const KEY = 'biga-esek';
interface Found { sira: number | null; toplam: number }
function kept(): Found | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Found> | null;
    return v ? { sira: typeof v.sira === 'number' ? v.sira : null, toplam: typeof v.toplam === 'number' ? v.toplam : 0 } : null;
  } catch {
    return null;
  }
}
export const donkey = signal<Found | null>(kept());

/** Waits until somebody strokes the one donkey, then hands over the card. */
export function DonkeyFound() {
  const [due, setDue] = useState(false);
  const [card, setCard] = useState<Blob | null>(null);
  const { what, n } = ui.stroked.value;
  const panel = ui.panel.value;
  useEffect(() => {
    // It may be stroked as often as one likes; the card comes the first time.
    if (what !== 'esek' || donkey.peek()) return;
    donkey.value = { sira: null, toplam: 0 };
    ui.save(KEY, donkey.value);
    const asked = foundDonkey().catch(() => null);
    // First one sees the donkey enjoy it. Not called off when it is stroked again meanwhile.
    setTimeout(() => {
      void asked.then((r) => {
        if (r) ui.save(KEY, (donkey.value = { sira: r.sira, toplam: r.toplam }));
        setDue(true);
      });
    }, 2600);
  }, [n]);
  // Not into the middle of something else.
  useEffect(() => {
    if (panel !== 'esek') setCard(null);
    if (!due || panel !== 'yok' || ui.air.value) return;
    setDue(false);
    ui.panel.value = 'esek';
  }, [due, panel, ui.air.value]);
  const close = () => (ui.panel.value = 'yok');
  if (panel !== 'esek' || !donkey.value) return null;
  const { sira, toplam } = donkey.value;
  if (card) return <Shot blob={card} name="esek" back="Oyuna dön" again={close} />;
  return (
    <Window title="Eşeği buldun" close={close}>
      <svg class="donkey" viewBox="0 0 200 170" aria-hidden="true"><path d={DONKEY} /></svg>
      <p>
        Biga’nın tek eşeği bu. {sira === 1 ? 'İlk bulan sensin.' : sira !== null && <>Onu bulan <b>{sira.toLocaleString('tr-TR')}.</b> kişisin.</>}
        {sira !== null && toplam > sira && ` Şimdiye kadar ${toplam.toLocaleString('tr-TR')} kişi buldu.`}
      </p>
      <p class="quiet">Yerini kimseye söyleme, onlar da arasın.</p>
      <button type="button" class="go" onClick={() => void donkeyCard(sira).then(setCard, () => ui.tell('Kart çizilemedi'))}>Kartımı göster</button>
    </Window>
  );
}
