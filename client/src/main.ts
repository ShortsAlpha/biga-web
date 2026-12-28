import { effect } from '@preact/signals';
import { Game } from './game/game';
import { createStub, stubData } from './game/stub';
import { files, filesFrom } from './files';
import type { TrafficPlan } from './game/game';
import type { Lines } from './game/lines';
import { readTraffic } from './game/prepared';
import type { Loop } from './game/traffic';
import type { TrafficJob } from './game/traffic.worker';
import type { CreateWorld } from './game/worldApi';
import { invitation } from './net/invite';
import type { Who } from './net/net';
import { olcum } from './net/olcum';
import { mount, type Place } from './ui/app';
import { PLACES, lastPlace } from './ui/places';
import { flush } from './ui/notlar';
import * as ui from './ui/state';
import { donus } from './telefon/bekci';
import { TEL } from './telefon/butce';
import { dinle, isteniyor, pencere } from './telefon/olcum';
import { hazirla, kapat, kopunca } from './telefon/tarayici';
import { guestName } from './ui/guest';
import { timed } from './world/olcum';

const query = new URLSearchParams(location.search);
/** The real town; the glob is empty as long as the file does not exist, and the build works either way. */
const real = import.meta.glob<{ createWorld: CreateWorld }>('./world/index.ts');

// ?kalite=dusuk: for tests and slow computers, for this visit only.
const asked = (['dusuk', 'orta', 'yuksek'] as const).find((q) => q === query.get('kalite'));
if (asked) ui.settings.value = { ...ui.settings.value, quality: asked, auto: false };

// Phones: their own budget on top of `dusuk`, fingers instead of keys, and a decent page where the town cannot be drawn.
if (isteniyor() || TEL.on) dinle();
hazirla();
if (TEL.on) ui.settings.value = { ...ui.settings.value, quality: 'dusuk', auto: false };
if (TEL.olmaz) {
  kapat(TEL.olmaz);
  throw new Error(`Bu cihaz kaldırmıyor: ${TEL.olmaz}`);
}

const canvas = document.querySelector<HTMLCanvasElement>('#oyun')!;
const build = (): Game => {
  try {
    return new Game(canvas);
  } catch (e) {
    kapat('webgl');
    throw e;
  }
};
const game = build();
olcum(game);
kopunca(game);
effect(() => {
  if ((game.input.touch = ui.dokunma.value)) game.input.unlock();
});
if (isteniyor()) pencere(game, true);
let pace = '';
effect(() => {
  const { telefon } = ui.settings.value;
  if (telefon !== pace) game.pace((pace = telefon) as typeof telefon);
});
// Only friends play together (net/invite.ts); everybody else has the town for himself, and no line is ever opened for him.
// ?solo=1: a friend without a server, too, for looking around while developing.
ui.friend.value = !!invitation();
ui.solo.value = !ui.friend.value || query.has('solo');

let wanted: Who | null = null;
/** Where the player wants to begin; asked for only when the town is there. Null: one of the squares. */
let start_: () => Place | null = () => null;
/** Name of the place one is on the way to. */
let going = '';
function join(): void {
  if (!wanted || !ui.ready.value) return;
  const w = wanted;
  wanted = null;
  game.prepare();
  const at = start_();
  if (at) game.teleport(at.x, at.z, at.yaw);
  // Over the town to the chosen place while the room is asked, then down into the street.
  game.dropIn((going = at?.name ?? ''));
  if (ui.solo.value) enter();
  else game.net.join(w);
}

/** The mouse is captured only now that the town is really there; if that takes too long after the click, the next click does it. */
function enter(): void {
  const m = ui.me.peek();
  game.enter(m.name, m.color, m.woman, m.look);
  void flush();
  game.input.lock();
}

mount(document.querySelector<HTMLElement>('#ui')!, game, {
  join(who, start, own) {
    start_ = start;
    ui.me.value = who;
    // A guest's name is for this visit; the next time the field is empty again.
    ui.save('biga-oyuncu', { ...who, name: own });
    // Inside the click: browsers allow sound only there.
    game.sound.start();
    wanted = who;
    join();
  },
});

effect(() => {
  game.input.busy = ui.panel.value !== 'yok' || ui.phase.value !== 'oyun' || ui.air.value;
});
effect(() => {
  // Let in; or nobody answers, then he plays alone until somebody does.
  if ((ui.net.value === 'acik' || ui.net.value === 'yalniz') && ui.phase.peek() === 'giris') {
    // Back in reach after a while without an answer.
    if (!game.bird.on) game.dropIn(going);
    enter();
  }
  if (ui.net.value === 'kapali' && ui.phase.peek() === 'oyun' && ui.netError.value) {
    // Thrown out for good, for instance by a second tab: back to the door with the reason.
    game.input.unlock();
    ui.panel.value = 'yok';
    ui.phase.value = 'giris';
  }
  if ((ui.netError.value || ui.net.value === 'koptu') && ui.phase.peek() === 'giris') (game.input.unlock(), game.stayOut());
});
effect(() => {
  const s = ui.settings.value;
  game.sound.volume(s.volume);
  game.mouse = s.mouse;
  game.streaks = s.blur;
});
let quality = ui.settings.value.quality;
effect(() => {
  const q = ui.settings.value.quality;
  if (q !== quality) game.quality((quality = q));
});

const hook = {
  ready: false,
  state: () => game.state(),
  teleport: (x: number, z: number, yaw?: number) => game.teleport(x, z, yaw),
  setHour: (h: number | null) => game.setHour(h),
  stats: () => game.stats(),
  /** For measuring only (`?olcum=1`): what is in the scene. */
  get scene() { return isteniyor() ? game.scene : null; },
  hitches: () => game.hitches(),
  probe: (x: number, z: number) => game.probe(x, z),
  /** Seats near a place, minibus lines, and where the vehicles with a fixed round are. */
  chairs: (x: number, z: number, r: number) => game.chairsNear(x, z, r),
  lines: () => ui.lines2.value,
  fixed: () => game.fixedRounds(),
  folk: () => game.folkNear(),
  /** Animals (game/hayvan/); null while they are switched off. */
  wild: () => game.wild,
  /** Is a place inside the play area? */
  inside: (x: number, z: number) => game.border.contains(x, z, 5),
};
declare global {
  interface Window { __biga: typeof hook }
}
window.__biga = hook;

/** The traffic is laid out beside the loading of the town; the minibus lines follow when the posts at their stops are known. */
async function plan(job: TrafficJob): Promise<TrafficPlan> {
  // A published build brings the finished traffic along.
  const ready = import.meta.env.PROD && !job.data ? await timed('trafik dosyası', readTraffic(`${files('hazir')}trafik.bin`)) : null;
  if (ready) return { loops: Promise.resolve(ready.loops), lines: () => Promise.resolve(ready.lines) };
  const w = new Worker(new URL('./game/traffic.worker.ts', import.meta.url), { type: 'module' });
  const answer = <T extends object>(m: TrafficJob) =>
    new Promise<T>((done, fail) => {
      w.onmessage = (e: MessageEvent<T | { error: string }>) => ('error' in e.data ? fail(new Error(e.data.error as string)) : done(e.data as T));
      w.onerror = (e) => fail(new Error(e.message));
      w.postMessage(m);
    });
  const loops = answer<{ loops: Loop[] }>(job).then((r) => r.loops);
  // Waited for later; until then a failure must not count as unhandled.
  loops.catch(() => {});
  return { own: import.meta.env.PROD && !job.data, loops, lines: (signs) => loops.then(() => answer<Lines>({ signs })).finally(() => w.terminate()) };
}

/** For the entry screen; it never goes back. */
function report(share: number, text?: string): void {
  ui.load.value = Math.max(ui.load.peek(), share);
  if (text) ui.loadText.value = text;
}

async function start(): Promise<void> {
  const source = real['./world/index.ts'];
  const stub = query.has('stub') || !source;
  const cars = plan(stub ? { data: stubData() } : { url: `${filesFrom('world')}world.json` });
  cars.catch(() => {});
  const making = stub ? Promise.resolve(createStub) : source().then((m) => m.createWorld);
  // The form is painted first, then the work begins.
  await Promise.race([new Promise((r) => requestAnimationFrame(() => setTimeout(r))), new Promise((r) => setTimeout(r, 200))]);
  game.cast();
  const create = await making;
  const world = await create({ scene: game.scene, renderer: game.renderer, quality: ui.settings.value.quality, link: false, onData: (d) => (ui.town.value = d), onProgress: (p, text) => report(p * 0.7, text) });
  await game.load(world, await cars, (p, text) => report(0.7 + p * 0.29, text), lastPlace() ?? PLACES[0] ?? null);
  report(1, 'Biga hazır');
  hook.ready = true;
  // The page has renewed itself because the graphics chip was lost: nobody has to knock again.
  if (donus() && !wanted) (wanted = { ...ui.me.peek(), name: ui.me.peek().name || guestName() }), (start_ = lastPlace);
  join();
}
start().catch((e: unknown) => {
  console.error(e);
  ui.failure.value = e instanceof Error && /webgl/i.test(e.message) ? 'Tarayıcın 3D çizemiyor. Chrome ya da Edge’in güncel sürümünü dene.' : 'Dünya dosyaları yüklenemedi. Bağlantını kontrol edip yeniden dene.';
});
