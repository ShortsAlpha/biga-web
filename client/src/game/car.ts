import { clamp, ease, lerp, toward, wrap } from './math';
import { still, sway } from './models/vehicles/sway';
import type { CarSpec } from './specs';
import type { Ground } from './worldApi';

export const STEP = 1 / 120;
const G = 9.81;

export interface CarInput { throttle: number; steer: number; hand: boolean }
/** Something round that cannot be pushed: another vehicle's part. */
export interface Obstacle { x: number; z: number; r: number; vx: number; vz: number; id: string }

export interface Car {
  spec: CarSpec;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vy: number;
  vz: number;
  /** Turning speed, rad/s. */
  w: number;
  /** Angle of the front wheels, positive to the left. */
  steer: number;
  /** From the ground under the wheels. */
  pitch: number;
  roll: number;
  /** Lean of the body on its springs, for the eye only. */
  leanP: number;
  leanR: number;
  heave: number;
  /** On its outer wheels, see sway.ts. */
  tip: number;
  swing: [number, number, number, number];
  grounded: boolean;
  /** Share of the rear grip that is there; the handbrake takes it and it comes back slowly. */
  bite: number;
  /** Smoothed acceleration, moves load between the axles. */
  ax: number;
  ay: number;
  brake: boolean;
  reverse: boolean;
  /** 0..1, for smoke and noise. */
  skid: number;
  /** Speed of the hardest knock since it was last read; the reader sets it to 0. */
  hit: number;
  hitId: string;
  land: number;
  /** Where it last stood free of everything. */
  free: [number, number, number, number];
  vyGround: number;
  /** Ground under the four wheels a step ago, then how much of a kerb each has just gone up or down. */
  tread: number[];
}

export function makeCar(spec: CarSpec, x: number, y: number, z: number, yaw: number): Car {
  return {
    spec, x, y, z, yaw, vx: 0, vy: 0, vz: 0, w: 0, steer: 0, pitch: 0, roll: 0, leanP: 0, leanR: 0, heave: 0, grounded: true, bite: 1, ax: 0, ay: 0,
    brake: false, reverse: false, skid: 0, hit: 0, hitId: '', land: 0, free: [x, y, z, yaw], vyGround: 0, tread: [y, y, y, y, 0, 0, 0, 0], ...still(),
  };
}

/** Speed along the car's nose. */
export const forward = (c: Car) => -c.vx * Math.sin(c.yaw) - c.vz * Math.cos(c.yaw);

/** Offsets along the length and radius of the circles that stand for a vehicle in collisions. */
export function circles(s: CarSpec): { at: number[]; r: number } {
  const r = s.width / 2 + 0.04;
  const end = s.length / 2 - r;
  const n = Math.max(3, Math.ceil((end * 2) / (r * 1.3)) + 1);
  return { at: Array.from({ length: n }, (_, i) => -end + (i * 2 * end) / (n - 1)), r };
}
const shapes = new WeakMap<CarSpec, ReturnType<typeof circles>>();
export const shapeOf = (s: CarSpec) => {
  let c = shapes.get(s);
  if (!c) shapes.set(s, (c = circles(s)));
  return c;
};

/** Side force of a tyre by slip angle: rises, peaks at 1 and falls a little when it slides. */
const PEAK = 0.13;
const curve = (slip: number) => {
  const s = slip / PEAK;
  return s < 1 ? s * (2 - s) : Math.max(0.78, 1 - (s - 1) * 0.09);
};

/**
 * One fixed step of STEP seconds. A two-axle model: each axle pushes sideways against its slip up to what its load allows,
 * so the car understeers when too fast, and turns around its nose when the handbrake takes the grip off the rear.
 */
export function stepCar(c: Car, input: CarInput, ground: Ground, obstacles: readonly Obstacle[] = [], dt = STEP): void {
  const s = c.spec;
  const L = s.a + s.b;
  const sin = Math.sin(c.yaw);
  const cos = Math.cos(c.yaw);
  let vf = -c.vx * sin - c.vz * cos;
  let vr = c.vx * cos - c.vz * sin;
  const speed = Math.hypot(vf, vr);

  // Steering. A full key press asks for a little more than the tyres can do at this speed, never for a wheel turned uselessly far.
  const limit = Math.min(s.steer, Math.atan((L * s.front * G * 0.95) / Math.max(1, vf * vf)) + PEAK * 0.9);
  const drift = speed > 4 && vf > 0 ? Math.atan2(vr, vf) : 0;
  // In a slide the wheels follow the direction of travel by themselves, as a driver's hands would let them.
  const counter = -Math.sign(drift) * Math.max(0, Math.abs(drift) - 0.11) * 0.8;
  const want = clamp(input.steer * limit + counter, -s.steer, s.steer);
  c.steer += (want - c.steer) * ease(Math.abs(want) < Math.abs(c.steer) ? 16 : lerp(15, 8, clamp(speed / 30, 0, 1)), dt);

  // Pedals. S brakes while rolling forward and reverses from standstill, W the other way round.
  const t = input.throttle;
  const braking = (t < 0 && vf > 0.6) || (t > 0 && vf < -0.6);
  c.brake = braking;
  c.reverse = !braking && t < 0;
  let drive = 0;
  if (!braking && t !== 0) {
    const pull = Math.min(s.accel, s.power / Math.max(1, Math.abs(vf)));
    drive = t > 0 ? t * pull : vf > -Math.min(9, s.top * 0.6) ? t * Math.min(3.6, s.accel) : 0;
  }
  // Pulling the handbrake under power still has to bring the rear round, in a front-driven car too.
  if (input.hand) drive *= 0.4;
  if (input.hand) c.bite = toward(c.bite, 0.34, dt * 9);
  else c.bite = toward(c.bite, 1, dt * (Math.abs(drift) > 0.2 ? 0.95 : 1.7));

  if (c.grounded) {
    const nf = clamp((G * s.b - c.ax * s.cg) / L, 1, G);
    const nr = clamp((G * s.a + c.ax * s.cg) / L, 1, G);
    const inertia = s.a * s.b * 1.15;

    // Along the car: engine, brakes, rolling, air, hill.
    let fx = drive - Math.sign(vf) * (0.12 + (s.power / s.top ** 3) * vf * vf) - G * Math.sin(c.pitch);
    if (t === 0) fx -= Math.sign(vf) * Math.min(1.1, Math.abs(vf) * 0.6);
    let stop = braking ? s.brake * Math.abs(t) : 0;
    if (input.hand) stop += 4.2;
    // A parked car stays parked, on a hill too.
    if (t === 0 && Math.abs(vf) < 0.5) stop += 6;
    const dv = fx * dt;
    const held = Math.min(Math.abs(vf + dv), stop * dt);
    const ax = (dv - Math.sign(vf + dv) * held) / dt;

    // Across the car, for each axle: side speed at the axle, slip, force.
    const cs = Math.cos(c.steer);
    const sn = Math.sin(c.steer);
    const uf = vr - c.w * s.a;
    const latF = uf * cs + vf * sn;
    const lonF = Math.abs(vf * cs - uf * sn);
    const latR = vr + c.w * s.b;
    const used = clamp(Math.abs(drive) / (s.rear * nr), 0, 0.85);
    const room = Math.sqrt(1 - used * used);
    const maxF = s.front * nf * (braking ? 0.86 : 1) * (s.drive === 'arka' ? 1 : lerp(1, room, 0.6));
    const maxR = s.rear * nr * (braking ? 0.94 : 1) * (s.drive === 'on' ? 1 : lerp(1, room, 0.8)) * c.bite;
    const slipR = Math.atan2(Math.abs(latR), Math.max(3, Math.abs(vf)));
    // Never more than what stops the sideways motion within this step: that keeps the model calm at walking pace.
    const holdF = Math.abs(latF) / (1 + (s.a * s.a) / inertia) / dt;
    const holdR = Math.abs(latR) / (1 + (s.b * s.b) / inertia) / dt;
    const f = -Math.sign(latF) * Math.min(maxF * curve(Math.atan2(Math.abs(latF), Math.max(3, lonF))), holdF);
    const r = -Math.sign(latR) * Math.min(maxR * curve(slipR), holdR);

    vf += (ax + f * sn) * dt;
    vr += (f * cs + r - G * Math.sin(c.roll) * 0.5) * dt;
    c.w += ((-s.a * f * cs + s.b * r) / inertia) * dt;
    c.w *= Math.exp(-(0.35 + (Math.abs(drift) > 0.9 ? 3 : 0)) * dt);
    // Turning faster than the tyres can bend the path is the start of a spin; unless the handbrake asked for it, it is caught.
    const most = (s.front * G * 1.04) / Math.max(3, Math.abs(vf));
    if (c.bite > 0.95 && Math.abs(c.w) > most && speed > 8) c.w += (Math.sign(c.w) * most - c.w) * ease(9, dt);
    if (t === 0 && speed < 0.25) {
      vf = vr = c.w = 0;
    }
    const slide = speed > 3 ? clamp((slipR - PEAK * 1.3) * 4, 0, 1) : 0;
    const locked = input.hand && speed > 3 ? 0.55 : 0;
    const launch = drive > 0 && used > 0.8 && speed < 5 ? 0.25 : 0;
    c.skid += (Math.max(slide, locked, launch, braking && speed > 9 && Math.abs(t) > 0.9 ? 0.3 : 0) - c.skid) * ease(12, dt);
    c.ax += (ax - c.ax) * ease(9, dt);
    c.ay += (f * cs + r - c.ay) * ease(9, dt);
    c.vx = -vf * sin + vr * cos;
    c.vz = -vf * cos - vr * sin;
  } else {
    c.skid *= Math.exp(-10 * dt);
    c.ax *= Math.exp(-5 * dt);
    c.ay *= Math.exp(-5 * dt);
    c.w *= Math.exp(-0.8 * dt);
  }

  c.x += c.vx * dt;
  c.z += c.vz * dt;
  c.yaw = wrap(c.yaw + c.w * dt);

  collide(c, ground, obstacles);
  walled(c, ground);
  const before = c.vyGround;
  stand(c, ground, dt);

  // Springs of the body.
  sway(c, c.grounded ? (c.vyGround - before) / dt : 0, dt);

  if (!Number.isFinite(c.x + c.y + c.z + c.yaw + c.vx + c.vy + c.vz + c.w + c.leanP + c.leanR + c.heave + c.tip)) {
    [c.x, c.y, c.z, c.yaw] = c.free;
    c.vx = c.vy = c.vz = c.w = c.steer = c.pitch = c.roll = c.leanP = c.leanR = c.heave = c.ax = c.ay = 0;
    Object.assign(c, still());
  }
}

/** Height, pitch and roll from the ground under the four wheels, or free fall. */
function stand(c: Car, ground: Ground, dt: number): void {
  const s = c.spec;
  const sin = Math.sin(c.yaw);
  const cos = Math.cos(c.yaw);
  const half = s.track / 2;
  const at = (f: number, r: number) => ground.groundAt(c.x - sin * f + cos * r, c.z - cos * f - sin * r, c.y + 0.6);
  const fl = at(s.a, -half);
  const fr = at(s.a, half);
  const rl = at(-s.b, -half);
  const rr = at(-s.b, half);
  const front = (fl + fr) / 2;
  const rear = (rl + rr) / 2;
  // The origin sits above the centre of gravity, a from the front axle.
  const under = (front * s.b + rear * s.a) / (s.a + s.b);

  const fall = c.y + (c.vy - G * dt) * dt;
  if (fall > under + (c.grounded ? 0.07 : 0)) {
    c.vy -= G * dt;
    c.y = fall;
    c.grounded = false;
    c.pitch *= Math.exp(-0.6 * dt);
    c.roll *= Math.exp(-0.6 * dt);
    return;
  }
  if (!c.grounded) {
    const drop = Math.max(0, c.vyGround - c.vy);
    if (drop > 1) {
      c.land = Math.max(c.land, drop);
      c.swing[2] -= Math.min(1.4, drop * 0.2);
    }
    c.grounded = true;
    c.vy = 0;
    // From now on it moves as the ground here rises or falls.
    c.vyGround = clamp((forward(c) * (front - rear)) / (s.a + s.b), -9, 5);
  }
  kerbs(c, ground, [fl, fr, rl, rr], dt);
  const before = c.y;
  // Goes along with the slope, otherwise a car driving down a steep street would lag above it and count as flying.
  c.y += c.vyGround * dt;
  c.y += (under - c.y) * ease(26, dt);
  // Climbing speed carries the car over a crest; steps and kerbs must not throw it.
  c.vyGround += (clamp((c.y - before) / dt, -9, 5) - c.vyGround) * ease(14, dt);
  c.vy = Math.min(c.vyGround, Math.hypot(c.vx, c.vz) * 0.28);
  const pitch = Math.atan2(front - rear, s.a + s.b);
  const roll = Math.atan2((fr + rr - fl - rl) / 2, s.track);
  c.pitch += (clamp(pitch, -0.6, 0.6) - c.pitch) * ease(16, dt);
  c.roll += (clamp(roll, -0.5, 0.5) - c.roll) * ease(16, dt);
}

/** Steeper than any street or bank: a kerb. */
const KERB_GRADE = 0.55;
/** A wheel that goes up a kerb takes speed off and shakes the car; down again it only bumps. Slowly the car always gets up. */
function kerbs(c: Car, ground: Ground, wheels: number[], dt: number): void {
  const v = Math.hypot(c.vx, c.vz);
  const sin = Math.sin(c.yaw);
  const cos = Math.cos(c.yaw);
  let lost = 0;
  for (let k = 0; k < 4; k++) {
    const up = wheels[k]! - c.tread[k]!;
    c.tread[k] = wheels[k]!;
    // The edge is over once the wheel rolls on level ground again.
    if (v < 0.05 || Math.abs(up) > 0.3 || Math.abs(up) < 0.12 * v * dt) {
      c.tread[k + 4] = 0;
      continue;
    }
    const f = k < 2 ? c.spec.a : -c.spec.b;
    const r = (k % 2 ? 0.5 : -0.5) * c.spec.track;
    const x = c.x - sin * f + cos * r;
    const z = c.z - cos * f - sin * r;
    const e = 0.1;
    const at = (dx: number, dz: number) => ground.groundAt(x + dx, z + dz, c.y + 0.6);
    if (!c.tread[k + 4] && Math.hypot(at(e, 0) - at(-e, 0), at(0, e) - at(0, -e)) < KERB_GRADE * 2 * e) continue;
    const was = Math.abs(c.tread[k + 4]!);
    c.tread[k + 4]! += up;
    if (up > 0) lost += (up / 2) * (3.4 + 0.45 * v);
    if (was < 0.07 && Math.abs(c.tread[k + 4]!) >= 0.07 && v > 1.5) c.land = Math.max(c.land, (up > 0 ? 2.5 : 1.9) + v * 0.14);
  }
  if (lost > 0) {
    const keep = Math.max(0.5, 1 - lost / Math.max(v, 0.5));
    c.vx *= keep;
    c.vz *= keep;
  }
}

/** What a car's nose and flanks do not get over: a step higher than this. */
const STEP_MAX = 0.3;
const REACH = 0.35;
/** A high edge, such as the concrete one along a median, stops the car. Only on the way towards it: whoever came down from it drives on. */
function walled(c: Car, ground: Ground): void {
  const { length, width, a, b } = c.spec;
  const sin = Math.sin(c.yaw);
  const cos = Math.cos(c.yaw);
  const y = c.y + 0.6;
  for (const f of [length / 2 - 0.05, a, 0, -b, 0.05 - length / 2]) {
    for (const side of [-1, 0, 1]) {
      const end = Math.abs(f) > Math.max(a, b);
      if (!side && !end) continue;
      const r = side * (width / 2 - (end ? 0.08 : 0));
      const px = c.x - sin * f + cos * r;
      const pz = c.z - cos * f - sin * r;
      const top = ground.groundAt(px, pz, y);
      // Measured from the car as it stands, on a slope or leaning with the street.
      const own = c.y + f * Math.tan(c.pitch) + r * Math.tan(c.roll);
      if (top < own + STEP_MAX) continue;
      // Straight out of the edge, from the way the ground rises here; a slope, however long, is no edge.
      const [e, w, n, o] = [ground.groundAt(px + REACH, pz, y), ground.groundAt(px - REACH, pz, y), ground.groundAt(px, pz - REACH, y), ground.groundAt(px, pz + REACH, y)];
      if (top - Math.min(e, w, n, o) < STEP_MAX) continue;
      const g = Math.hypot(e - w, o - n);
      if (g < 0.05) continue;
      const nx = (w - e) / g;
      const nz = (n - o) / g;
      if ((c.vx + c.w * (pz - c.z)) * nx + (c.vz - c.w * (px - c.x)) * nz >= 0) continue;
      contact(c, px, pz, 0, nx, nz, 0.02, 0, 0, 0.1, '');
    }
  }
}

function collide(c: Car, ground: Ground, obstacles: readonly Obstacle[]): void {
  const { at, r } = shapeOf(c.spec);
  let clear = true;
  let worst = 0;
  for (let pass = 0; pass < 3; pass++) {
    let any = false;
    worst = 0;
    for (const f of at) {
      let px = c.x - Math.sin(c.yaw) * f;
      let pz = c.z - Math.cos(c.yaw) * f;
      const w = ground.collide(px, pz, r, c.y);
      if (w.hit) {
        const dx = w.x - px;
        const dz = w.z - pz;
        const depth = Math.hypot(dx, dz);
        if (depth > 1e-5) {
          any = true;
          worst = Math.max(worst, depth);
          contact(c, px, pz, r, dx / depth, dz / depth, depth, 0, 0, 0.12, '');
          px = c.x - Math.sin(c.yaw) * f;
          pz = c.z - Math.cos(c.yaw) * f;
        }
      }
      for (const o of obstacles) {
        const dx = px - o.x;
        const dz = pz - o.z;
        const d2 = dx * dx + dz * dz;
        const min = r + o.r;
        if (d2 >= min * min || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        any = true;
        // Two vehicles that overlap, for instance after a lag, part gently instead of jumping.
        contact(c, px, pz, r, dx / d, dz / d, Math.min(min - d, 0.05), o.vx, o.vz, 0.25, o.id);
      }
    }
    if (!any) break;
    clear = false;
  }
  if (clear) c.free = [c.x, c.y, c.z, c.yaw];
  else if (worst > 0.12) {
    // Wedged between walls: back to where there was room, without the speed that led here.
    [c.x, , c.z, c.yaw] = c.free;
    c.vx *= 0.2;
    c.vz *= 0.2;
    c.w = 0;
  }
}

/** Pushes the car out along n and takes the speed into the wall, with a scrape along it and a turn towards it. */
function contact(c: Car, px: number, pz: number, r: number, nx: number, nz: number, depth: number, ox: number, oz: number, bounce: number, id: string): void {
  const inertia = c.spec.a * c.spec.b * 1.15;
  const rx = px - nx * r - c.x;
  const rz = pz - nz * r - c.z;
  const arm = rz * nx - rx * nz;
  const k = 1 + (arm * arm) / inertia;
  c.x += (nx * depth) / k;
  c.z += (nz * depth) / k;
  c.yaw = wrap(c.yaw + clamp((arm * depth) / k / inertia, -0.04, 0.04));
  const ux = c.vx + c.w * rz - ox;
  const uz = c.vz - c.w * rx - oz;
  const into = ux * nx + uz * nz;
  if (into >= 0) return;
  if (-into > c.hit) {
    c.hit = -into;
    c.hitId = id;
  }
  // A hard knock bounces less than its speed suggests: the metal takes it.
  const j = (-into * (1 + bounce * clamp(6 / -into, 0.2, 1))) / k;
  c.vx += nx * j;
  c.vz += nz * j;
  c.w += ((arm * j) / inertia) * 0.6;
  const tx = -nz;
  const tz = nx;
  const slide = ux * tx + uz * tz;
  const jt = -Math.sign(slide) * Math.min(Math.abs(slide) * 0.5, j * 0.22);
  c.vx += tx * jt;
  c.vz += tz * jt;
  c.w = clamp(c.w, -5, 5);
}
