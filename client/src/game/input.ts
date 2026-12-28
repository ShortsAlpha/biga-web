/** Keyboard and mouse. While a text field or a window is open the game gets nothing. */
export class Input {
  private readonly held = new Set<string>();
  private readonly hit = new Set<string>();
  mouseX = 0;
  mouseY = 0;
  wheel = 0;
  /** Set by the interface: a window or the chat has the keyboard. */
  busy = false;
  /** Strength 0..1 per key code, from fingers on the screen (telefon/); a key held on the keyboard counts as 1. */
  sanal: ReadonlyMap<string, number> = new Map();
  /** A finger that looks around rests on the screen: the camera must not find its way back meanwhile. */
  bakiyor = false;
  /** The hands on the game are fingers (telefon/). */
  touch = false;
  /** `?nolock=1`: the pointer is never captured; for automated runs. The mouse then turns the camera all the time. */
  readonly free = new URLSearchParams(location.search).has('nolock');
  private readonly off: () => void;

  constructor(private readonly canvas: HTMLElement) {
    const down = (e: KeyboardEvent) => {
      if (this.busy || e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey) return;
      if (/^(Space|Arrow|Tab)/.test(e.code)) e.preventDefault();
      if (!e.repeat) this.hit.add(e.code);
      this.held.add(e.code);
    };
    const up = (e: KeyboardEvent) => this.held.delete(e.code);
    const move = (e: MouseEvent) => {
      // Some browsers report one huge jump right after locking the pointer.
      if (!(this.locked || (this.free && !this.busy)) || Math.abs(e.movementX) > 500) return;
      this.mouseX += e.movementX;
      this.mouseY += e.movementY;
    };
    const wheel = (e: WheelEvent) => {
      if (!this.busy) this.wheel += Math.sign(e.deltaY);
    };
    // Leaving the window or the tab always gives the pointer back.
    const blur = () => {
      this.release();
      this.unlock();
    };
    const hide = () => document.hidden && blur();
    const escape = (e: KeyboardEvent) => e.code === 'Escape' && this.unlock();
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('mousemove', move);
    canvas.addEventListener('wheel', wheel, { passive: true });
    addEventListener('blur', blur);
    addEventListener('keydown', escape);
    document.addEventListener('visibilitychange', hide);
    this.off = () => {
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
      removeEventListener('mousemove', move);
      canvas.removeEventListener('wheel', wheel);
      removeEventListener('blur', blur);
      removeEventListener('keydown', escape);
      document.removeEventListener('visibilitychange', hide);
      this.unlock();
    };
  }
  get locked(): boolean {
    return document.pointerLockElement === this.canvas;
  }
  lock(): void {
    // Fingers have no pointer to capture; and while one is captured every touch is reported at 0, 0.
    if (this.touch || this.free || this.busy || !document.hasFocus() || typeof this.canvas.requestPointerLock !== 'function') return;
    // Refused when the last lock was left less than a second ago; the next click tries again.
    void Promise.resolve(this.canvas.requestPointerLock()).catch(() => {});
  }
  unlock(): void {
    if (this.locked) document.exitPointerLock();
  }
  is(...codes: string[]): boolean {
    return !this.busy && codes.some((c) => this.held.has(c) || this.sanal.has(c));
  }
  axis(plus: string[], minus: string[]): number {
    if (this.busy) return 0;
    const of = (codes: string[]) => Math.max(...codes.map((c) => (this.held.has(c) ? 1 : (this.sanal.get(c) ?? 0))));
    return of(plus) - of(minus);
  }
  /** A button on the screen instead of a key. */
  tap(code: string): void {
    if (!this.busy) this.hit.add(code);
  }
  /** True once per key press. */
  pressed(code: string): boolean {
    return this.hit.delete(code);
  }
  /** After every frame. */
  clear(): void {
    this.hit.clear();
    this.mouseX = this.mouseY = this.wheel = 0;
  }
  release(): void {
    this.held.clear();
    this.hit.clear();
    this.sanal = new Map();
    this.bakiyor = false;
  }
  dispose(): void {
    this.off();
  }
}
