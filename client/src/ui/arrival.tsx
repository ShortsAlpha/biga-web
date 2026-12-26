import { useEffect, useState } from 'preact/hooks';
import * as ui from './state';

/** The name of the place in large letters, for a moment, whenever one has come down somewhere. */
export function Arrival() {
  const title = ui.arrival.value;
  const [shown, setShown] = useState('');
  useEffect(() => {
    if (!title) return;
    setShown(title);
    ui.arrival.value = '';
    const t = setTimeout(() => setShown(''), 4200);
    return () => clearTimeout(t);
  }, [title]);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(''), 4200);
    return () => clearTimeout(t);
  }, [shown]);
  if (!shown) return null;
  const street = ui.street.value;
  return <div class="arrival" role="status"><h2 class={shown.length > 15 ? 'long' : ''}>{shown}</h2>{street && street !== shown && <p>{street}</p>}</div>;
}
