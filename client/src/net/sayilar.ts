/** Only numbers, nothing about anybody. If nobody answers, the game does not notice. */
export interface Counts { toplam: number }
const whole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const ask = async (path: string): Promise<Record<string, unknown> | null> => {
  try {
    const r = await fetch(path, { signal: AbortSignal.timeout(8000) });
    return r.ok ? ((await r.json()) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/** How many visits there have been. Null if nobody answers. */
export async function counts(): Promise<Counts | null> {
  const m = await ask('/api/sayi');
  return m && whole(m.toplam) ? { toplam: m.toplam } : null;
}
