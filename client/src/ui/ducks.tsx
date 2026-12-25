import { useEffect, useRef, useState } from 'preact/hooks';

/** Everything here moves by transforms the browser runs by itself, so the ducks swim on while the town is being built. */
interface Duck { x: number; y: number; s: number; left: boolean; eats: number; drake: boolean }
const duck = (x: number, y: number, left: boolean, drake: boolean): Duck => ({ x, y, s: 0, left, eats: 0, drake });
const START: Duck[] = [duck(0.42, 0.42, false, true), duck(0.5, 0.62, true, false), duck(0.7, 0.38, true, false), duck(0.86, 0.64, false, true), duck(0.61, 0.5, false, false)];
interface Crumb { id: number; x: number; y: number }

export function River({ share, text, done, onFeed }: { share: number; text: string; done: boolean; onFeed: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [ducks, setDucks] = useState(START);
  const [crumbs, setCrumbs] = useState<Crumb[]>([]);
  const [eaten, setEaten] = useState(0);
  const next = useRef(1);
  const busy = useRef(new Map<number, number>());
  const size = () => ({ w: ref.current?.clientWidth ?? 800, h: ref.current?.clientHeight ?? 100 });
  const swim = (i: number, x: number, y: number, speed: number) => {
    const { w, h } = size();
    setDucks((all) => all.map((d, k) => (k === i ? { ...d, x, y, s: Math.max(0.5, Math.hypot((x - d.x) * w, (y - d.y) * h) / speed), left: x < d.x } : d)));
  };
  useEffect(() => {
    const t = setInterval(() => {
      const i = Math.floor(Math.random() * START.length);
      if (!busy.current.has(i)) swim(i, 0.06 + Math.random() * 0.88, 0.3 + Math.random() * 0.36, 34);
    }, 1900);
    return () => clearInterval(t);
  }, []);
  const feed = (x: number, y: number) => {
    onFeed();
    const { w, h } = size();
    const id = next.current++;
    setCrumbs((c) => [...c, { id, x, y }].slice(-12));
    // The nearest one that is not on its way already.
    const near = ducks.map((d, i) => ({ i, d: Math.hypot((d.x - x) * w, (d.y - y) * h), busy: Number(busy.current.has(i)) })).sort((a, b) => a.busy - b.busy || a.d - b.d)[0]!;
    busy.current.set(near.i, id);
    swim(near.i, x, y, 150);
    setTimeout(() => {
      setCrumbs((c) => c.filter((q) => q.id !== id));
      setEaten((n) => n + 1);
      setDucks((all) => all.map((d, k) => (k === near.i ? { ...d, eats: d.eats + 1 } : d)));
      if (busy.current.get(near.i) === id) busy.current.delete(near.i);
    }, Math.max(500, (near.d / 150) * 1000));
  };
  return (
    <div class="river">
      <div class="shore"><i style={{ transform: `scaleX(${done ? 1 : share})` }} /></div>
      <button
        type="button" class="water" ref={ref} aria-label="Ördeklere ekmek at"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          // From the keyboard it falls anywhere.
          if (!e.detail) feed(0.2 + Math.random() * 0.6, 0.4 + Math.random() * 0.35);
          else feed((e.clientX - r.left) / r.width, Math.max(0.3, Math.min(0.8, (e.clientY - r.top) / r.height)));
        }}
      >
        <span class="waves" /><span class="waves slow" />
        {crumbs.map((c) => <i key={c.id} class="crumb" style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%` }} />)}
        {ducks.map((d, i) => (
          <span key={`d${i}`} class="duck" style={{ transform: `translate(${d.x * 100}cqw, ${d.y * 100}cqh)`, transitionDuration: `${d.s}s`, zIndex: Math.round(d.y * 100) }}>
            <span class={d.left ? 'left' : ''}><span class="bob" style={{ animationDelay: `${-i * 0.7}s` }}><Bird drake={d.drake} key={d.eats} eats={d.eats > 0} /></span></span>
          </span>
        ))}
      </button>
      <p class="loadline"><b role="status">{text}</b>{!done && <span>%{Math.min(99, Math.floor(share * 100))}</span>}</p>
      <p class="feed">{eaten ? `Ördekler ${eaten} lokma yedi` : 'Beklerken ördeklere ekmek at'}</p>
    </div>
  );
}

const Bird = ({ drake, eats }: { drake: boolean; eats: boolean }) => (
  <svg viewBox="0 0 56 40" width="56" height="40" class={eats ? 'eats' : ''} aria-hidden="true">
    <path d="M4 22c-2-2-2.5-5-1.5-7 3 2.5 6 3.5 10 3.2 6-.4 10-3.7 17-3.7 9 0 15 5.5 15 11.5S38 35 26 35 6 30 4 22z" fill={drake ? '#d9d4c7' : '#9a7450'} />
    <path d="M14 23c5-4.5 14-5.5 21-1.5-2 6-8 8.5-13 8-4-.4-7-2.5-8-6.5z" fill={drake ? '#a9a596' : '#7c5a3b'} />
    <g class="head">
      <path d="M34 25c1-6 .5-9 .7-13 .3-5 3.8-8 8-8 4.3 0 7.3 3 7.3 7 0 5-4.5 6.5-5.5 10-.8 3-3 6-6 6s-5-1-4.5-2z" fill={drake ? '#1f6b4c' : '#a98360'} />
      {drake && <path d="M34.6 18.5c3 1.8 7 2 10.4.6l-.7 2.6c-3 1.3-7 1.1-9.9-.4z" fill="#fff" />}
      <path d="M49.5 9.5c3 .2 6 1.3 6 2.6 0 1.5-3.5 2.2-6.3 1.9z" fill="#f0a81c" />
      <circle cx="44.5" cy="9.5" r="1.3" fill="#14181d" />
    </g>
    <path d="M1 33c8 3.5 40 3.5 48 0-6 5.5-42 5.5-48 0z" fill="#fff" opacity=".35" />
  </svg>
);
