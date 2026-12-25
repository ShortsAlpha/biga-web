import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Icon } from './icons';

/** A sign over the darkened town. */
export function Window({ title, close, wide, children }: { title: string; close: () => void; wide?: boolean; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div class="shade" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div class={`window sign${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} onKeyDown={trap}>
        <header><h2>{title}</h2><Close close={close} /></header>
        {children}
      </div>
    </div>
  );
}
export const Close = ({ close }: { close: () => void }) => <button type="button" class="shut" onClick={close} aria-label="Kapat"><Icon name="kapat" /></button>;

/** Tab goes round inside a window. */
export function trap(e: KeyboardEvent): void {
  if (e.key !== 'Tab') return;
  const box = e.currentTarget as HTMLElement;
  const list = [...box.querySelectorAll<HTMLElement>('button:not(:disabled), input, select')].filter((x) => x.offsetParent);
  const [first, last] = [list[0], list.at(-1)];
  if (!first || !last) return;
  if (e.shiftKey && (document.activeElement === first || document.activeElement === box)) (e.preventDefault(), last.focus());
  else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
}
export const metres = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(m)} m`);
