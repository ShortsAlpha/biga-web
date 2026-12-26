import { useEffect, useRef, useState } from 'preact/hooks';
import { JOBS, READY, TABS, createLookPreview, fromOld, isLook, randomLook, read, shown, write, type Field, type Kare, type Look, type LookPreview, type Tab } from '../game/look';
import { trap } from './bits';
import { Icon } from './icons';
import * as ui from './state';

type TabId = 'hazir' | 'is' | Tab['id'];
const ALL: { id: TabId; ad: string }[] = [{ id: 'hazir', ad: 'Hazır' }, { id: 'is', ad: 'İş' }, ...TABS.map(({ id, ad }) => ({ id, ad }))];
/** Size of a small picture on the card, CSS pixels; taken twice as sharp. */
const [W, H] = [104, 112];
const FACE = 'biga-yuz';

/** The look that counts at the moment: the one that was made, or what the old choice of figure and colour amounts to. */
export const lookOfMe = (): Look => {
  const m = ui.me.value;
  return isLook(m.look) ? m.look : fromOld(m.woman, m.color);
};
/** The small portrait on the start screen, kept as a picture so that nothing has to be drawn there. */
export const portrait = (): string => {
  try {
    const p = JSON.parse(localStorage.getItem(FACE) ?? 'null') as { look?: string; src?: string } | null;
    return p?.src && p.look === ui.me.value.look ? p.src : '';
  } catch {
    return '';
  }
};

/** Making a character: ready ones, work clothes, or piece by piece; the figure beside it can be turned. */
export function Character({ done, close }: { done: (look: Look, woman: boolean) => void; close: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [preview, setPreview] = useState<LookPreview | null>(null);
  const [look, setLook] = useState<Look>(lookOfMe);
  const [past, setPast] = useState<Look[]>([]);
  const [tab, setTab] = useState<TabId>('hazir');
  const [near, setNear] = useState<Kare>('tam');
  const [saving, setSaving] = useState(false);
  const held = useRef<number | null>(null);

  useEffect(() => {
    const p = createLookPreview(canvas.current!);
    setPreview(p);
    box.current?.focus();
    return () => p.dispose();
  }, []);
  // Nobody can choose hair under a hat.
  useEffect(() => preview?.show(tab === 'sac' ? write(look, 'sapka', 0) : look, near), [preview, look, near, tab]);

  const change = (l: Look) => {
    if (l === look) return;
    setPast([...past, look].slice(-40));
    setLook(l);
  };
  const undo = () => {
    const l = past.at(-1);
    if (l) (setLook(l), setPast(past.slice(0, -1)));
  };
  const open = (id: TabId) => {
    // Whatever the tab before was still waiting for.
    preview?.forget();
    setTab(id);
    setNear(TABS.find((t) => t.id === id)?.kare ?? 'tam');
    requestAnimationFrame(() => box.current?.querySelector('.closet')?.scrollTo(0, 0));
  };
  const save = async () => {
    setSaving(true);
    preview?.forget();
    // The portrait is a kindness; without it the character is saved all the same.
    try {
      const src = await Promise.race([
        preview!.picture(look, 'bas', 192, 192).then((u) => fetch(u)).then((r) => r.blob()).then((b) => new Promise<string>((ok, no) => {
          const f = new FileReader();
          f.onload = () => ok(f.result as string);
          f.onerror = no;
          f.readAsDataURL(b);
        })),
        new Promise<never>((_, no) => setTimeout(() => no(new Error('geç kaldı')), 4000)),
      ]);
      ui.save(FACE, { look, src });
    } catch {
      ui.save(FACE, {});
    }
    done(look, read(look, 'figur')[0] === 1);
  };
  const current = TABS.find((t) => t.id === tab);

  return (
    <div class="shade dressing" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div
        class="wardrobe" role="dialog" aria-modal="true" aria-label="Karakterini yap" tabIndex={-1} ref={box}
        onKeyDown={(e) => {
          trap(e);
          if (e.key === 'Escape') (e.preventDefault(), e.stopPropagation(), close());
          else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') (e.preventDefault(), undo());
        }}
      >
        <div class={`mirror${near === 'tam' || near === 'ayak' || near === 'alt' ? '' : ' close'}`}>
          <canvas
            ref={canvas} tabIndex={0} role="img" aria-label="Karakterin. Sağ ve sol ok tuşlarıyla çevir."
            onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), (held.current = e.clientX))}
            onPointerMove={(e) => held.current !== null && (preview?.turn((e.clientX - held.current) * 0.012), (held.current = e.clientX))}
            onPointerUp={() => (held.current = null)} onPointerCancel={() => (held.current = null)}
            onKeyDown={(e) => {
              const by = { ArrowLeft: -0.3, ArrowRight: 0.3 }[e.key];
              if (by) (e.preventDefault(), preview?.turn(by));
            }}
          />
          <p class="quiet">{tab === 'sac' && read(look, 'sapka')[0] ? 'Şapkan burada çıkık durur' : 'Sürükleyip çevirebilirsin'}</p>
        </div>
        <div class="closet-box sign">
          <header>
            <h2>Karakterin</h2>
            <button type="button" class="shut" onClick={close} aria-label="Vazgeç"><Icon name="kapat" /></button>
          </header>
          <div
            class="tabs" role="tablist" aria-label="Karakterin parçaları"
            onKeyDown={(e) => {
              const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
              if (!step) return;
              e.preventDefault();
              const i = (ALL.findIndex((t) => t.id === tab) + step + ALL.length) % ALL.length;
              open(ALL[i]!.id);
              (e.currentTarget.children[i] as HTMLElement).focus();
            }}
          >
            {ALL.map((t) => (
              <button type="button" key={t.id} role="tab" id={`sekme-${t.id}`} aria-selected={t.id === tab} aria-controls="dolap" tabIndex={t.id === tab ? 0 : -1} onClick={() => open(t.id)}>{t.ad}</button>
            ))}
          </div>
          <div class="closet" role="tabpanel" id="dolap" aria-labelledby={`sekme-${tab}`} key={tab}>
            {tab === 'hazir' && (
              <div class="cards">
                {READY.map((r) => <Card key={r.ad} name={r.ad} sub={r.tarif} on={r.look === look} pick={() => change(r.look)} preview={preview} look={r.look} kare="ust" />)}
              </div>
            )}
            {tab === 'is' && (
              <div class="cards">
                {JOBS.map((j) => <Card key={j.ad} name={j.ad} on={j.giy(look) === look} pick={() => change(j.giy(look))} preview={preview} look={j.giy(look)} kare="tam" />)}
              </div>
            )}
            {current?.fields.map((f) => <Part key={f.key} f={f} tab={current} look={look} change={change} near={setNear} preview={preview} />)}
          </div>
          <footer>
            <button type="button" class="soft" onClick={() => change(randomLook())}><Icon name="zar" />Rastgele</button>
            <button type="button" class="soft" onClick={undo} disabled={!past.length} aria-label="Geri al" title="Geri al"><Icon name="geri" /></button>
            <button type="button" class="go" onClick={() => void save()} disabled={saving}>{saving ? 'Giyiniyor' : 'Tamam'}</button>
          </footer>
        </div>
      </div>
    </div>
  );
}

function Part({ f, tab, look, change, near, preview }: { f: Field; tab: Tab; look: Look; change: (l: Look) => void; near: (k: Kare) => void; preview: LookPreview | null }) {
  if (!shown(look, f.key)) return null;
  const on = read(look, f.key);
  const kare = f.kare ?? tab.kare;
  const pick = (v: number) => (near(kare), change(write(look, f.key, v)));
  if (f.options.some((o) => o.renk))
    return (
      <fieldset class="hues">
        <legend>{f.ad}</legend>
        {f.options.map((o) => <label key={o.v} class="dot" style={{ '--c': o.renk }} title={o.ad}><input type="radio" name={f.key} checked={on.includes(o.v)} onChange={() => pick(o.v)} aria-label={o.ad} /></label>)}
      </fieldset>
    );
  return (
    <fieldset>
      <legend>{f.ad}</legend>
      <div class="cards">
        {f.options.map((o) => <Card key={o.v} name={o.ad} on={on.includes(o.v)} pick={() => pick(o.v)} preview={preview} look={write(f.key === 'sac' ? write(look, 'sapka', 0) : look, f.key, o.v)} kare={kare} group={f.key} />)}
      </div>
    </fieldset>
  );
}

/** A picture with a name. The picture is taken when the card comes into view and stays until a newer one is there. */
function Card({ name, sub, on, pick, preview, look, kare, group }: { name: string; sub?: string; on: boolean; pick: () => void; preview: LookPreview | null; look: Look; kare: Kare; group?: string }) {
  const ref = useRef<HTMLElement>(null);
  const [src, setSrc] = useState('');
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const o = new IntersectionObserver((l) => setSeen(l.some((e) => e.isIntersecting)), { rootMargin: '60px' });
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!seen || !preview) return;
    let gone = false;
    // Not for every colour one runs through.
    const t = setTimeout(() => preview.picture(look, kare, W * 2, H * 2).then((u) => gone || setSrc(u), () => {}), src ? 500 : 0);
    return () => ((gone = true), clearTimeout(t));
  }, [seen, preview, look, kare]);
  const inner = <>{src ? <img src={src} alt="" width={W} height={H} /> : <i class="blank" />}<span>{name}{sub && <small>{sub}</small>}</span></>;
  if (!group) return <button type="button" class="card" aria-pressed={on} onClick={pick} ref={ref as preact.RefObject<HTMLButtonElement>}>{inner}</button>;
  return <label class="card" ref={ref as preact.RefObject<HTMLLabelElement>}><input type="radio" name={group} checked={on} onChange={pick} />{inner}</label>;
}

