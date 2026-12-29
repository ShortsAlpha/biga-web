import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Programs } from '../client/src/render/programs';

/** As much of three's renderer as the gate touches: a list of programs, and a draw that asks one for its inputs. */
function stage() {
  const programs: Fake[] = [];
  const state = { drawn: 0, errors: 0 };
  class Fake {
    ready = false;
    links = true;
    diagnostics: string | null = null;
    program = this;
    type = 'Deneme';
    name = '';
    cacheKey = 'k';
    isReady() {
      return this.ready;
    }
    getUniforms() {
      // three notes warnings of the driver on the program itself: the call has to come with its object.
      this.diagnostics = 'uyarı';
      return {};
    }
    getAttributes() {
      return {};
    }
  }
  const gl = { LINK_STATUS: 1, isContextLost: () => false, getProgramParameter: (p: Fake) => p.links, getProgramInfoLog: () => '' };
  const renderer = {
    info: { programs },
    debug: { checkShaderErrors: false, onShaderError: () => state.errors++ },
    getContext: () => gl,
    renderBufferDirect(p: unknown) {
      (p as Fake).getUniforms();
      state.drawn++;
    },
  };
  const keeper = new Programs(renderer as unknown as THREE.WebGLRenderer);
  const make = () => {
    const p = new Fake();
    programs.push(p);
    return p;
  };
  // As three calls it: camera, scene, shape, material, thing, group. The first carries the program here.
  const thing = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  return { keeper, make, state, draw: (p: Fake) => (renderer.renderBufferDirect as (...a: unknown[]) => void)(p, null, thing.geometry, thing.material, thing, null) };
}

describe('gölgelendirici kapısı', () => {
  afterEach(() => void vi.restoreAllMocks());

  it('hazır olmayanı atlar, hazır olunca çizer', () => {
    const { keeper, make, state, draw } = stage();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const p = make();
    const asked = vi.spyOn(p, 'isReady');
    keeper.gate = true;
    draw(p);
    draw(p);
    // The question waits for the graphics process: one a tenth of a second is enough.
    expect([state.drawn, keeper.missing, asked.mock.calls.length]).toEqual([0, 2, 1]);
    p.ready = true;
    clock.mockReturnValue(1100);
    draw(p);
    draw(p);
    expect([state.drawn, keeper.missing]).toEqual([2, 2]);
    expect(p.diagnostics).toBe('uyarı');
  });

  it('kapı kapalıyken üçüncü taraf gibi davranır', () => {
    const { make, state, draw } = stage();
    draw(make());
    expect(state.drawn).toBe(1);
  });

  it('hiç hazır olmayan bir şey görünmez kalmaz', () => {
    const { keeper, make, state, draw } = stage();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const p = make();
    keeper.gate = true;
    draw(p);
    clock.mockReturnValue(1000 + keeper.patience - 1);
    draw(p);
    expect(state.drawn).toBe(0);
    clock.mockReturnValue(1000 + keeper.patience);
    draw(p);
    expect(state.drawn).toBe(1);
  });

  it('bozuk gölgelendiriciyi bir kez bildirir', () => {
    const { keeper, make, state, draw } = stage();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const p = make();
    p.links = false;
    p.ready = true;
    keeper.gate = true;
    draw(p);
    draw(p);
    expect([state.errors, state.drawn]).toEqual([1, 2]);
  });

  it('başka hataları yutmaz', () => {
    const { keeper, make, draw } = stage();
    const p = make();
    p.getUniforms = () => {
      throw new Error('gerçek hata');
    };
    keeper.gate = true;
    expect(() => draw(p)).toThrow('gerçek hata');
  });

  it('prova yalnız kendi programlarını bekler', async () => {
    const { keeper, make, draw, state } = stage();
    make();
    const p = make();
    const waited = keeper.order(() => draw(p));
    expect([state.drawn, keeper.gate]).toEqual([0, false]);
    p.ready = true;
    await waited;
    draw(p);
    expect(state.drawn).toBe(1);
  });
});

describe('gölgelendirici sırası', () => {
  it('sürücüye aynı anda birkaç program verir, hepsini bitirir', async () => {
    const { keeper, make } = stage();
    const made: ReturnType<typeof make>[] = [];
    let most = 0;
    const renderer = (keeper as unknown as { renderer: Record<string, unknown> }).renderer;
    Object.assign(renderer, {
      shadowMap: { enabled: false },
      getRenderTarget: () => null,
      setRenderTarget: () => {},
      compile: () => {
        const p = make();
        made.push(p);
        most = Math.max(most, made.filter((q) => !q.ready).length);
        setTimeout(() => (p.ready = true), 15);
      },
    });
    const things = Array.from({ length: 30 }, (_, i) => ({ isMesh: true, material: { id: i }, geometry: { attributes: {}, morphAttributes: {} }, userData: {} }));
    const root = { traverse: (f: (o: unknown) => void) => things.forEach(f) } as unknown as THREE.Scene;
    await keeper.warm(root, {} as THREE.Camera, root);
    expect(made).toHaveLength(30);
    expect(made.every((p) => p.diagnostics === 'uyarı')).toBe(true);
    expect(most).toBeLessThanOrEqual(8);
  });
});
