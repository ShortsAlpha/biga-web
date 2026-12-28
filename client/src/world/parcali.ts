import * as THREE from 'three';

/**
 * A mesh of which any selection of pieces is drawn with one call (WEBGL_multi_draw, as three does it for BatchedMesh). The pieces
 * are ranges of the index. The camera and the sun have a selection each; an empty one costs nothing at all.
 * The material's program is the one with USE_BATCHING, so a seed for loading has to be of this class too.
 */
let still: { ids: THREE.DataTexture; mats: THREE.DataTexture } | null = null;
/** Every piece stands where it was written: all of them share one matrix that changes nothing. */
const unmoved = () => {
  if (still) return still; const ids = new THREE.DataTexture(new Uint32Array(4096), 64, 64, THREE.RedIntegerFormat, THREE.UnsignedIntType), one = new Float32Array(16 * 4); new THREE.Matrix4().toArray(one as unknown as number[]); const mats = new THREE.DataTexture(one, 8, 2, THREE.RGBAFormat, THREE.FloatType);
  ids.internalFormat = 'R32UI'; ids.needsUpdate = mats.needsUpdate = true; return (still = { ids, mats });
};

export class Pick {
  starts: Int32Array; counts: Int32Array; n = 0; private end = -1;
  /** `bytes`: size of one corner number in the index; `gap`: so many corners between two pieces are drawn along rather than starting a new one. */
  constructor(readonly most: number, private readonly bytes: number, private readonly gap: number) { this.starts = new Int32Array(most); this.counts = new Int32Array(most); }
  begin(): void { this.n = 0; this.end = -1; }
  /** What was left out since the last piece must not be drawn along: a new piece begins, unless it follows directly. */
  cut(): void { this.strict = true; }
  private strict = false;
  put(start: number, count: number): void {
    if (count <= 0) return; const i = this.n;
    if (i && start >= this.end && (start === this.end || (!this.strict && start - this.end <= this.gap) || i >= this.most)) { this.strict = false; this.counts[i - 1]! += start + count - this.end; this.end = start + count; return; }
    this.strict = false; this.starts[i] = start * this.bytes; this.counts[i] = count; this.n = i + 1; this.end = start + count;
  }
}

export class Pieces extends THREE.Mesh {
  readonly isBatchedMesh = true; readonly _colorsTexture = null; readonly _indirectTexture = unmoved().ids; readonly _matricesTexture = unmoved().mats;
  _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount = 0; readonly main: Pick; readonly shade: Pick;
  /** `most`: pieces at a time, up to 4096. */
  constructor(g: THREE.BufferGeometry, m: THREE.Material, most = 1, gap = 0) {
    super(g, m); const bytes = g.index?.array.BYTES_PER_ELEMENT ?? 4; this.main = new Pick(Math.min(4096, most), bytes, gap); this.shade = new Pick(Math.min(4096, most), bytes, gap); this._multiDrawStarts = this.main.starts; this._multiDrawCounts = this.main.counts;
    this.onBeforeRender = () => this.use(this.main); this.onBeforeShadow = (_r, _o, _c, light) => { this.sun?.(light); this.use(this.shade); };
  }
  /** Called right before the shadow is drawn: fills `shade` for this light. */
  sun: ((light: THREE.Camera) => void) | null = null;
  private use(p: Pick): void { this._multiDrawStarts = p.starts; this._multiDrawCounts = p.counts; this._multiDrawCount = p.n; }
}
