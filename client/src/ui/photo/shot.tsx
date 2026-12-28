import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { trap } from '../bits';
import { asFile, asText, canShare, download, fileName, insideApp, shareFile, wayFor } from './share';

/** A finished picture and the ways out of the page. `again`: back to where it was taken. */
export function Shot({ blob, name, again, back, note }: { blob: Blob; name: string; again: () => void; back: string; note?: string }) {
  const file = useMemo(() => asFile(blob, fileName(name)), [blob]);
  const [src, setSrc] = useState('');
  const inside = useMemo(insideApp, []);
  const touch = useMemo(() => matchMedia('(pointer: coarse)').matches, []);
  const can = useMemo(() => canShare(file), [file]);
  const [failed, setFailed] = useState(false);
  const way = failed ? 'bas' : wayFor({ touch, inside, share: can });
  const [saved, setSaved] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => (root.current?.querySelector<HTMLElement>('.go') ?? root.current)?.focus(), []);
  useEffect(() => {
    let gone = false;
    let url = '';
    // A long press keeps only a picture that is written into the page.
    if (touch) void asText(blob).then((t) => !gone && setSrc(t), () => !gone && setSrc((url = URL.createObjectURL(blob))));
    else setSrc((url = URL.createObjectURL(blob)));
    return () => ((gone = true), url && URL.revokeObjectURL(url));
  }, [blob]);
  return (
    <div
      class="shot" ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Resmin hazır" onKeyDown={(e) => {
        if (e.key === 'Escape') (e.stopPropagation(), again());
        else trap(e);
      }}
    >
      {src && <img src={src} alt="Çektiğin resim" />}
      <div class="ways sign">
        {note && <p>{note}</p>}
        {way === 'bas' && <p><b>Kaydetmek için resme basılı tut.</b> Olmazsa sağ üstteki menüden sayfayı tarayıcıda aç ya da ekran görüntüsü al.</p>}
        <div>
          {way === 'paylas' && <button type="button" class="go" onClick={() => void shareFile(file).then((ok) => ok || setFailed(true))}>Paylaş</button>}
          {way === 'indir' && <button type="button" class="go" onClick={() => (download(file), setSaved(true))}>{saved ? 'İndirildi' : 'İndir'}</button>}
          {way === 'paylas' && !inside && <button type="button" class="soft" onClick={() => (download(file), setSaved(true))}>{saved ? 'İndirildi' : 'İndir'}</button>}
          <button type="button" class="soft" onClick={again}>{back}</button>
        </div>
      </div>
    </div>
  );
}
