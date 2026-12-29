import type { NoteKind, NoteState } from '@shared/protocol';
import type { Durum, Gruplar, Kayit } from '@shared/yonetim';

/** `kod`: the status of the answer, 0 if there was none. */
export class Red extends Error {
  constructor(readonly kod: number) {
    super(`Cevap ${kod}`);
  }
}
/** For the owner's eyes. */
export const neden = (e: unknown): string => {
  const kod = e instanceof Red ? e.kod : -1;
  return kod === 0 ? 'Bağlantı yok.' : kod === 429 ? 'Çok sık istendi, biraz bekle.' : kod === 401 ? 'Oturumun kapanmış. Sayfayı yenile.' : 'Olmadı, bir daha dene.';
};
type Jeton = (fresh: boolean) => Promise<string | null>;
let jeton: Jeton = () => Promise.resolve(null);
let kovuldu: () => void = () => {};
/** Where the token comes from, and what happens when the server does not want him any more. */
export function kur(token: Jeton, out: () => void): void {
  jeton = token;
  kovuldu = out;
}

export async function sor<T>(path: string, body?: object): Promise<T> {
  for (const fresh of [false, true]) {
    let r: Response;
    try {
      r = await fetch(`/api/admin/${path}`, {
        method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(15_000),
        headers: { Authorization: `Bearer ${await jeton(fresh)}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch {
      throw new Red(0);
    }
    if (r.ok) return (await r.json()) as T;
    // Tokens live for a minute; the one at hand may just have run out.
    if (r.status === 401 && !fresh) continue;
    if (r.status === 403) kovuldu();
    throw new Red(r.status);
  }
  throw new Red(401);
}

export const durum = (gun: number) => sor<Durum>(`durum?gun=${gun}`);
export const gordum = (en: number) => sor('gordum', { en });
export interface Istek { durum?: NoteState; konu?: NoteKind; ara?: string; sirala?: string; bas?: number; adet?: number }
const soru = (i: object) => new URLSearchParams(Object.entries(i).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]));
export const notlar = (i: Istek) => sor<{ notlar: Kayit[]; toplam: number }>(`notlar?${soru(i)}`);
/** Cards by quarter; `acik`: those whose cards are wanted, null leaves it to the server. */
export const gruplar = ({ acik, bos, sade, ...i }: Pick<Istek, 'durum' | 'ara' | 'sirala' | 'adet'> & { bos?: boolean; sade?: boolean; acik: string[] | null }) => sor<Gruplar>(`notlar?${soru({ ...i, grup: 1, ...(bos === undefined ? {} : { bos: bos ? 1 : 0 }), ...(sade ? { sade: 1 } : {}) })}${acik ? `&acik=${encodeURIComponent(acik.join('|'))}` : ''}`);
export const isaretle = (ids: string[], h: NoteState) => sor<{ degisen: Kayit[] }>('notlar', { is: 'isaretle', ids, h });
export const sil = (ids: string[]) => sor<{ silinen: string[]; geri: number }>('notlar', { is: 'sil', ids });
export const geriAl = (ids: string[]) => sor<{ degisen: Kayit[] }>('notlar', { is: 'geriAl', ids });
export const adlar = (enAz: number) => sor<{ degisen: Kayit[] }>('notlar', { is: 'adlar', enAz });
export const engelle = (id: string) => sor<{ tamam: number }>('notlar', { is: 'engelle', ids: [id] });
export const engelleriKaldir = () => sor('notlar', { is: 'engelleriKaldir' });
