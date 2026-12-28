/** Only numbers, nothing about anybody. If nobody answers, the game does not notice. */
export interface Counts { toplam: number; esek: number }
const whole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const ask = async (path: string, method = 'GET'): Promise<Record<string, unknown> | null> => {
  try {
    const r = await fetch(path, { method, signal: AbortSignal.timeout(8000) });
    return r.ok ? ((await r.json()) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/** How many visits there have been, and how many have found the donkey. Null if nobody answers. */
export async function counts(): Promise<Counts | null> {
  const m = await ask('/api/sayi');
  return m && whole(m.toplam) && whole(m.esek) ? { toplam: m.toplam, esek: m.esek } : null;
}

/** Once per device, which the caller remembers. `sira`: he is the how manyth. */
export async function foundDonkey(): Promise<{ sira: number; toplam: number } | null> {
  const m = await ask('/api/esek', 'POST');
  return m && whole(m.sira) && whole(m.toplam) ? { sira: m.sira, toplam: m.toplam } : null;
}
