/** Milliseconds the graphics card needs for named parts of a frame. Only for measuring; costs nothing while off. */
export class GpuTimer {
  on = false;
  private readonly gl: WebGL2RenderingContext;
  private readonly ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private readonly open: { name: string; q: WebGLQuery }[] = [];
  private readonly free: WebGLQuery[] = [];
  private readonly all = new Map<string, number[]>();
  private busy = false;
  constructor(gl: WebGL2RenderingContext) { this.gl = gl; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as typeof this.ext; }
  get works() { return !!this.ext; }
  time<T>(name: string, run: () => T): T {
    if (!this.on || !this.ext || this.busy) return run();
    const q = this.free.pop() ?? this.gl.createQuery()!; this.busy = true; this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    try { return run(); } finally { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.busy = false; this.open.push({ name, q }); }
  }
  collect() {
    if (!this.ext) return; const gl = this.gl, bad = gl.getParameter(this.ext.GPU_DISJOINT_EXT) as boolean;
    while (this.open.length && gl.getQueryParameter(this.open[0]!.q, gl.QUERY_RESULT_AVAILABLE)) {
      const { name, q } = this.open.shift()!; if (!bad) { const l = this.all.get(name) ?? []; l.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); if (l.length > 240) l.shift(); this.all.set(name, l); } this.free.push(q);
    }
  }
  /** Lower quartile and median per part: other programs share the card, so the low value is the honest one. */
  report() { return Object.fromEntries([...this.all].map(([k, v]) => { const s = [...v].sort((a, b) => a - b); return [k, { dusuk: +s[s.length >> 2]!.toFixed(2), orta: +s[s.length >> 1]!.toFixed(2), n: s.length }]; })); }
  clear() { this.all.clear(); }
}
