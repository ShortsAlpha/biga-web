import { SITE } from './formats';

/** How a finished picture leaves the page: the phone's own sharing, a download, or a long press on the picture. */
export type Way = 'paylas' | 'indir' | 'bas';
export const wayFor = (o: { touch: boolean; /** Inside the browser of another app. */ inside: boolean; share: boolean }): Way => (o.touch && o.share ? 'paylas' : o.inside ? 'bas' : 'indir');

/** Browsers that live inside Instagram and the like: they often neither share nor download. */
export const insideApp = (agent = navigator.userAgent): boolean => /Instagram|FBAN|FBAV|FB_IAB|musical_ly|BytedanceWebview|Line\/|Twitter/i.test(agent);
export const asFile = (b: Blob, name: string): File => new File([b], `${name}.jpg`, { type: 'image/jpeg' });
export const canShare = (f: File): boolean => {
  try {
    return typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [f] });
  } catch {
    return false;
  }
};
/** Call it inside the tap: browsers open the window only there. False when it did not work; giving up is not a failure. */
export async function shareFile(f: File): Promise<boolean> {
  try {
    // Only the picture: with words beside it some apps take the words and leave the picture. The address stands in the picture.
    await navigator.share({ files: [f] });
    return true;
  } catch (e) {
    return (e as DOMException | null)?.name === 'AbortError';
  }
}
export function download(f: File): void {
  const url = URL.createObjectURL(f);
  const a = document.createElement('a');
  a.href = url;
  a.download = f.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
/** As text: a picture behind a `blob:` address cannot be kept with a long press in the browsers inside other apps. */
export const asText = (b: Blob): Promise<string> =>
  new Promise((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(r.result as string);
    r.onerror = () => fail(r.error ?? new Error('Resim okunamadı'));
    r.readAsDataURL(b);
  });
export const fileName = (what: string, now = new Date()): string =>
  `${SITE.split('.')[0]}-${what}-${[now.getHours(), now.getMinutes(), now.getSeconds()].map((n) => String(n).padStart(2, '0')).join('')}`;
