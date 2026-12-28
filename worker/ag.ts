/** Without Cloudflare in front there is no address: at home and in the tests. */
export const LOCAL = 'yerel';
/** One household: the address itself, or for IPv6 its first half, because the rest changes at will. */
export function network(ip: string | null): string {
  if (!ip || /^(127\.|::1$)/.test(ip)) return LOCAL;
  if (!ip.includes(':')) return ip;
  const [head = '', tail] = ip.split('::');
  const a = head.split(':').filter(Boolean);
  const b = (tail ?? '').split(':').filter(Boolean);
  const all = tail === undefined ? a : [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return all.slice(0, 4).map((x) => x.toLowerCase().replace(/^0+(?=.)/, '')).join(':');
}
/** A number from the settings; 0 is one too. */
export const setting = (v: string | undefined, usual: number) => (v === undefined || v.trim() === '' || !Number.isFinite(Number(v)) ? usual : Number(v));
/** Capitals do not matter, and neither does the dot: BIGA, biga and bıga are the same on a phone's keyboard. */
export const plain = (s: string) => s.normalize('NFC').trim().toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/\u0307/g, '');
/** Compares two secrets without telling by the time it takes how much of it was right. */
export function same(want: string | undefined, got: string): boolean {
  const enc = new TextEncoder();
  const [a, b] = [enc.encode(want ?? ''), enc.encode(got)];
  return a.length > 0 && a.length === b.length && crypto.subtle.timingSafeEqual(a, b);
}
