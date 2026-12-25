/** Keyboard and mouse. While a text field or a window is open the game gets nothing. */
export class Input {
  private readonly held = new Set<string>();
  private readonly hit = new Set<string>();
  mouseX = 0;
  mouseY = 0;
  wheel = 0;
  /** Set by the interface: a window or the chat has the keyboard. */
  busy = false;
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
    if (this.free || this.busy || !document.hasFocus()) return;
    // Refused when the last lock was left less than a second ago; the next click tries again.
    void Promise.resolve(this.canvas.requestPointerLock()).catch(() => {});
  }
  unlock(): void {
    if (this.locked) document.exitPointerLock();
  }
  is(...codes: string[]): boolean {
    return !this.busy && codes.some((c) => this.held.has(c));
  }
  axis(plus: string[], minus: string[]): number {
    return (this.is(...plus) ? 1 : 0) - (this.is(...minus) ? 1 : 0);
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
  }
  dispose(): void {
    this.off();
  }
}
