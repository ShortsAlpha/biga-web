import { signal } from '@preact/signals';
import { parseNote, type NoteDraft, type NoteKind } from '@shared/protocol';
import { sessionId } from '../net/net';
import * as ui from './state';

/**
 * "Burası böyle değil": what anybody may say about a place. It goes to the server over plain HTTP and
 * into a list only the owner sees. Nothing about the writer goes along but the tab's random number, for "ten an hour".
 */
export const KINDS: Record<NoteKind, string> = {
  tabela: 'Tabelası yanlış', gorunus: 'Rengi ya da katı yanlış', baska: 'Burada başka yer var', kapandi: 'Kapandı', yol: 'Yol yanlış', sokak: 'Sokağın adı yanlış', diger: 'Başka bir şey', kaldir: 'İşletme benim, kaldırılsın',
};

/** Written without a connection; sent when there is one. */
const KEY = 'biga-not-bekleyen';
const load = (): NoteDraft[] => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.flatMap((d) => parseNote(d) ?? []) : [];
  } catch {
    return [];
  }
};
let waiting = load();
const keep = (list: NoteDraft[]) => ui.save(KEY, (waiting = list.slice(-10)));

async function post(d: NoteDraft): Promise<'tamam' | 'cok' | 'olmaz' | 'ad' | 'soz' | 'yok'> {
  try {
    const r = await fetch('/api/not', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ d, sid: sessionId(), b: __BUILD__ }), signal: AbortSignal.timeout(10_000) });
    if (r.status === 400) {
      const { neden } = (await r.json()) as { neden?: string };
      return neden === 'ad' || neden === 'soz' ? neden : 'olmaz';
    }
    return r.ok ? 'tamam' : r.status === 429 ? 'cok' : r.status < 500 ? 'olmaz' : 'yok';
  } catch {
    return 'yok';
  }
}
/** What the writer is told. The note itself is never lost for want of a connection. */
export async function sendNote(d: NoteDraft): Promise<string> {
  const said = await post(d);
  if (said === 'tamam') return void flush(), d.k === 'sokak' ? 'Teşekkürler! Sokağın adı bize ulaştı.' : 'Teşekkürler! Notun bize ulaştı.';
  if (said === 'ad') return 'Bu ad olmadı. Yalnız sokağın adını yaz, “Gül Sokak” gibi.';
  if (said === 'cok') return 'Çok not yazdın, sağ ol! Bir saat sonra yine yaz.';
  if (said === 'soz') return 'Bunu daha nazik yazar mısın?';
  if (said === 'olmaz') return 'Bu not gitmedi, bir daha dener misin?';
  keep([...waiting, d]);
  return 'Teşekkürler! Bağlantı gelince göndereceğiz.';
}
let busy = false;
export async function flush(): Promise<void> {
  if (busy) return;
  busy = true;
  for (const d of [...waiting]) {
    const said = await post(d);
    if (said === 'yok' || said === 'cok') break;
    keep(waiting.filter((w) => w.id !== d.id));
  }
  busy = false;
}
addEventListener('online', () => void flush());

/** The next opening of the panel is about the name of the street, also for a friend. */
export const streetFirst = signal(false);
/**
 * "Sokağımı bulamadım": opens the panel with the name of the street he stands on. From the map he comes down first; before he has
 * entered he is told where to go once he is in the street.
 */
export function askStreet(down: () => void = () => {}): void {
  if (ui.phase.value !== 'oyun') {
    const stop = ui.phase.subscribe((p) => {
      if (p !== 'oyun') return;
      setTimeout(() => (stop(), ui.tell('Sokağına git, sonra “Burası böyle değil”e bas: adını sen yaz.', 9000)));
    });
    return;
  }
  const open = () => ((streetFirst.value = true), (ui.panel.value = 'duzelt'));
  if (ui.panel.value !== 'harita' && !ui.air.value) return void open();
  ui.panel.value = 'yok';
  down();
  // `air` ends when his feet are on the ground.
  let left = false;
  const stop = ui.air.subscribe((air) => {
    if (air || left) return;
    left = true;
    setTimeout(() => (stop(), ui.panel.value === 'yok' && open()));
  });
}
