"""Draws the leaf and bark sheets of the trees from CC0 sets (ambientCG, Poly Haven).

python -I dokular.py <data/cache/bitki> <client/public/tex/bitki> [preview.jpg]

Every 512 px cell of the 5 x 5 sheet is one layer. A leaf layer holds two twigs side by side (256 x 512 each), base at the bottom.
yaprak.webp: colour + coverage. egim.webp: slope of the surface (x right, y up) in RG, light let through in B.
"""
import math, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
W, H, SS = 256, 512, 2                       # twig cell, supersampling
R = random.Random(7); T0 = __import__('time').process_time()
LAYERS = ['cinar', 'akcaagac', 'ihlamur', 'kavak', 'sogut', 'akasya', 'zeytin', 'meyve', 'fidan', 'fistikcami', 'cam', 'sedir', 'ladin', 'servi', 'palmiye', 'cali', 'cicek', 'ot', 'saz',
          'k_cinar', 'k_cam', 'k_kaba', 'k_palmiye', 'k_duz', 'k_sedir']


def blur(a, r):
    """Gaussian blur as three box blurs."""
    k = max(1, round(r * 1.0)); a = a.astype(np.float32)
    for ax in (0, 1):
        for _ in range(3):
            w = [(0, 0)] * 3; w[ax] = (k + 1, k); s = np.cumsum(np.pad(a, w, mode='edge'), ax, dtype=np.float64); n = s.shape[ax]
            a = ((np.take(s, range(2 * k + 1, n), ax) - np.take(s, range(0, n - 2 * k - 1), ax)) / (2 * k + 1)).astype(np.float32)
    return a


class Leaf:
    """One cut-out leaf, tip up, base of the stalk at the bottom."""
    def __init__(self, col, nor, al, size=300):
        ys, xs = np.where(al > 0.5)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        al = al[y0:y1, x0:x1]; col = col[y0:y1, x0:x1]; nor = nor[y0:y1, x0:x1]
        k = size / al.shape[0]; d = (max(2, round(al.shape[1] * k)), size)
        f = lambda a: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize(d, Image.LANCZOS)).astype(np.float32) / 255
        core = np.asarray(Image.fromarray((al * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(7)).resize(d, Image.BOX)).astype(np.float32) / 255; core = (core > .95).astype(np.float32)[..., None]
        c = f(col) * core; base = c.copy(); w = core.copy() # colours from inside the edge, spread outwards
        for r in (2, 6, 20, 60): q = 1 - np.clip(w, 0, 1); c = c + blur(base, r) * q; w = w + blur(core, r) * q
        self.col, self.al = np.clip(c / np.maximum(w, 1e-4), 0, 1), f(al); self.nor = f(nor * 0.5 + 0.5) * 2 - 1
        low = np.where(self.al[-6:] > 0.4)[1]; self.bx = float(low.mean()) if len(low) else d[0] / 2
        self.w, self.h = d
        m = self.al > 0.5; self.mean = self.col[m].mean(0)


def load(name, grid, turn=0):
    p = f'{SRC}/{name}/{name}_2K-JPG_'
    col = np.asarray(Image.open(p + 'Color.jpg').convert('RGB')).astype(np.float32) / 255
    nor = np.asarray(Image.open(p + 'NormalGL.jpg').convert('RGB')).astype(np.float32) / 127.5 - 1
    al = np.asarray(Image.open(p + 'Opacity.jpg').convert('L')).astype(np.float32) / 255
    out = []
    for x0, y0, x1, y1 in grid:
        s = np.s_[int(y0 * al.shape[0]):int(y1 * al.shape[0]), int(x0 * al.shape[1]):int(x1 * al.shape[1])]
        c, n, a = col[s], nor[s][..., :2], al[s]
        if a.max() < 0.5: continue
        if turn: # quarter turns counter-clockwise
            c, a = np.rot90(c, turn), np.rot90(a, turn); n = np.rot90(n, turn); x, y = n[..., 0], n[..., 1]
            n = np.stack([(-y, -x, y)[turn - 1], (x, -y, -x)[turn - 1]], 2)
        out.append(Leaf(c.copy(), n.copy(), a.copy()))
    return out


def cells(nx, ny): return [(i / nx, j / ny, (i + 1) / nx, (j + 1) / ny) for j in range(ny) for i in range(nx)]


class Cell:
    """A picture being painted from back to front; lengths in final pixels, y up from the bottom."""
    def __init__(self, w=W):
        self.w = w; s = (H * SS, w * SS)
        self.col = np.zeros(s + (3,), np.float32); self.a = np.zeros(s, np.float32); self.n = np.zeros(s + (2,), np.float32); self.t = np.zeros(s, np.float32)

    def put(self, leaf, x, y, ang, length, wide=1.0, tone=(1, 1, 1), tilt=(0, 0), thin=1.0, shade=0.35):
        """ang: 0 = up, clockwise. The leaf darkens what lies behind its edge a little."""
        k = length * SS / leaf.h; X, Y = x * SS, (H - y) * SS; c, s = math.cos(ang), math.sin(ang); wk = k * wide
        r = int(math.hypot(leaf.w * wk, leaf.h * k)) + 6; x0, y0, x1, y1 = max(0, int(X - r)), max(0, int(Y - r)), min(self.w * SS, int(X + r)), min(H * SS, int(Y + r))
        if x1 <= x0 or y1 <= y0: return
        gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5 - X, np.arange(y0, y1) + 0.5 - Y)
        u = (gx * c + gy * s) / wk + leaf.bx; v = (-gx * s + gy * c) / k + leaf.h
        ok = (u >= 0) & (u < leaf.w - 1) & (v >= 0) & (v < leaf.h - 1); ui, vi = np.clip(u.astype(int), 0, leaf.w - 1), np.clip(v.astype(int), 0, leaf.h - 1)
        al = np.where(ok, leaf.al[vi, ui], 0); al = np.clip((al - 0.35) / 0.3, 0, 1)
        if al.max() <= 0: return
        S = np.s_[y0:y1, x0:x1]
        if shade: # contact shadow on the leaves behind
            m = np.asarray(Image.fromarray((al * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3.2 * SS))).astype(np.float32) / 255; self.col[S] *= (1 - shade * m)[..., None]
        nl = leaf.nor[vi, ui]; nx, ny = nl[..., 0], -nl[..., 1]; wx, wy = nx * c - ny * s, nx * s + ny * c # picture axes, y down
        q = al[..., None]; self.col[S] = self.col[S] * (1 - q) + leaf.col[vi, ui] * np.array(tone, np.float32) * q
        self.n[S] = self.n[S] * (1 - q) + np.stack([wx * 0.8 + tilt[0], -wy * 0.8 + tilt[1]], 2) * q; self.t[S] = self.t[S] * (1 - al) + thin * al; self.a[S] = np.maximum(self.a[S], al)

    def line(self, pts, r0, r1, col, thin=0.0):
        """A twig or needle: tapered, rounded in its slope."""
        P = [(p[0] * SS, (H - p[1]) * SS) for p in pts]; n = len(P) - 1
        for i in range(n):
            (ax, ay), (bx, by) = P[i], P[i + 1]; ra, rb = [(r0 + (r1 - r0) * j / n) * SS for j in (i, i + 1)]; m = max(ra, rb) + 2
            x0, x1, y0, y1 = max(0, int(min(ax, bx) - m)), min(self.w * SS, int(max(ax, bx) + m) + 1), max(0, int(min(ay, by) - m)), min(H * SS, int(max(ay, by) + m) + 1)
            if x1 <= x0 or y1 <= y0: continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5); dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy) or 1e-6
            t = np.clip(((gx - ax) * dx + (gy - ay) * dy) / (L * L), 0, 1); ex, ey = gx - ax - dx * t, gy - ay - dy * t; r = ra + (rb - ra) * t; d = np.hypot(ex, ey); al = np.clip(r - d + 0.5, 0, 1)
            S = np.s_[y0:y1, x0:x1]; q = al[..., None]; side = ((ex * -dy + ey * dx) / L) / np.maximum(r, 0.5); lit = (1 - 0.35 * np.clip(np.abs(side), 0, 1))[..., None]
            self.col[S] = self.col[S] * (1 - q) + np.array(col, np.float32) * lit * q; self.n[S] = self.n[S] * (1 - q) + np.stack([-dy / L * side, -dx / L * side], 2) * 0.7 * q
            self.t[S] = self.t[S] * (1 - al) + thin * al; self.a[S] = np.maximum(self.a[S], al)

    def done(self):
        s = (self.w, H); f = lambda v: np.asarray(Image.fromarray(v.astype(np.float32), 'F').resize(s, Image.BOX)); a = f(self.a)
        c = np.stack([f(self.col[..., i] * self.a) for i in range(3)], 2); n = np.stack([f(self.n[..., i]) for i in range(2)], 2); a = a.copy()
        for e in (0, -1): c[e] = 0; c[:, e] = 0; a[e] = 0; a[:, e] = 0
        w = a[..., None].copy(); base, bw = c.copy(), w.copy() # colours spread into the empty parts, so that edges stay green in the small mip levels
        for r in (2, 7, 25, 80): k = 1 - np.clip(w * 1.0, 0, 1); c = c + blur(base, r) * k; w = w + blur(bw, r) * k
        return np.clip(c / np.maximum(w, 1e-4), 0, 1), a, n, f(self.t)


def tilt(k=0.45): return (R.gauss(0, k), R.gauss(0, k) + 0.1)
def tone(v=0.13, rgb=(1, 1, 1)):
    b = 1 + R.uniform(-v, v); w = R.uniform(-0.05, 0.05); return (rgb[0] * b * (1 + w), rgb[1] * b, rgb[2] * b * (1 - w))


def axis(x0, y0, L, lean, bend, n=14):
    """Curved twig: points and headings."""
    p, a, x, y = [(x0, y0)], lean, x0, y0; hd = [a]
    for i in range(n): a += bend / n + R.gauss(0, 0.05); x += math.sin(a) * L / n; y += math.cos(a) * L / n; p.append((x, y)); hd.append(a)
    return p, hd


def at(p, hd, t):
    f = min(len(p) - 1.001, max(0, t * (len(p) - 1))); i = int(f); u = f - i; return p[i][0] + (p[i + 1][0] - p[i][0]) * u, p[i][1] + (p[i + 1][1] - p[i][1]) * u, hd[i]


def broad(leaves, L, n, wood, rgb, spread=1.05, wide=(0.6, 1), sides=4, droop=0.0, stalk=True, axisL=430, opposite=False, fan=0.32):
    """A leafy branchlet: a main shoot with side shoots, leaves alternating (or opposite) along all of them."""
    c = Cell(); shoots = [axis(W / 2, 4, axisL, R.uniform(-.06, .06), R.uniform(-.25, .25))]
    for i in range(sides):
        t = 0.16 + 0.6 * (i + R.random() * 0.6) / max(1, sides); x, y, a = at(*shoots[0], t); g = 1 if i % 2 else -1; shoots.append(axis(x, y, axisL * (0.44 - 0.26 * t), a + g * R.uniform(0.45, 0.8), -g * R.uniform(.1, .5), 8))
    items = []
    for si, s in enumerate(shoots):
        m = n if si == 0 else max(3, round(n * 0.42))
        for i in range(m):
            t = (0.1 if si == 0 else 0.22) + (0.9 if si == 0 else 0.78) * (i + 0.5 + R.uniform(-.25, .25)) / m; x, y, a = at(*s, t); g = 1 if i % 2 else -1
            for q in ((g, -g) if opposite else (g,)): items.append((R.random() + 0.3 * t, x, y, a + q * spread * (1 - fan * t) * R.uniform(0.75, 1.25), 0.82 + 0.25 * R.random() - 0.22 * max(0, t - 0.75) / 0.25))
        x, y, a = at(*s, 1); items.append((1.2, x, y, a + R.uniform(-.2, .2), 0.85))
    items.sort(); split = len(items) // 2
    def leaf(it, back):
        _, x, y, a, k = it; a = a * (1 - droop) + (math.pi if math.sin(a) >= 0 else -math.pi) * droop * 0.7; b = 0.72 if back else 1.0
        for _ in range(4): # nothing may be cut by the edge of the cell
            tx = x + math.sin(a) * L * k
            if 16 < tx < W - 16 and y + math.cos(a) * L * k < H - 6: break
            a *= .55; k *= .93
        c.put(R.choice(leaves), x, y, a, L * k, R.uniform(*wide), tone(0.14, tuple(v * b for v in rgb)), tilt())
    for it in items[:split]: leaf(it, True)
    for s in shoots[::-1]: c.line(s[0], 2.6 if s is shoots[0] else 1.5, 0.9, wood)
    for it in items[split:]: leaf(it, False)
    return c


def strands(leaves, L, n, rgb, wood):
    """Hanging willow shoots, drawn from the base (bottom of the picture) to the tip."""
    c = Cell()
    for k in range(4):
        s = axis(W / 2 + (k - 1.5) * 20, 3, R.uniform(400, 480), (k - 1.5) * 0.09, -(k - 1.5) * 0.1 + R.uniform(-.1, .1), 18); c.line(s[0], 1.5, 0.7, wood)
        for i in range(n): t = 0.05 + 0.95 * (i + R.random() * .5) / n; x, y, a = at(*s, t); g = 1 if i % 2 else -1; c.put(R.choice(leaves), x, y, a + g * R.uniform(.25, .6), L * R.uniform(.75, 1.1), R.uniform(.2, .34), tone(.16, rgb), tilt(.5), shade=.22)
    return c


def pinnate(leaves, L, n, count, rgb, wood):
    """False acacia: feathered leaves of small oval leaflets."""
    c = Cell(); s = axis(W / 2, 3, 380, R.uniform(-.1, .1), R.uniform(-.2, .2)); c.line(s[0], 2.6, 1.1, wood); g0 = R.choice((-1, 1)); it = []
    for i in range(count): t = .08 + .92 * i / (count - 1); it.append((R.random(), t, g0 if i % 2 else -g0))
    for z, t, g in sorted(it):
        x, y, a = at(*s, t); b = a + g * R.uniform(.65, 1.15) * (1 - .55 * t); q = axis(x, y, L * R.uniform(.85, 1.1), b, g * R.uniform(.1, .5), 10); tn = tone(.12, tuple(v * (.75 + .25 * z) for v in rgb)); tl = tilt(.35); c.line(q[0], 1.0, .6, (.45, .55, .25), .5)
        for i in range(n):
            u = .14 + .84 * i / (n - 1); px, py, pa = at(*q, u)
            for e in (-1, 1): c.put(R.choice(leaves), px, py, pa + e * R.uniform(1.0, 1.25), 21 * (1 - .3 * abs(u - .5)), R.uniform(.55, .8), tuple(v * R.uniform(.92, 1.08) for v in tn), (tl[0] + R.gauss(0, .2), tl[1] + R.gauss(0, .2)), shade=.12)
        px, py, pa = at(*q, 1); c.put(R.choice(leaves), px, py, pa, 20, .75, tn, tl, shade=.1)
    return c


def needle(c, x, y, a, L, r, col, bend=0.0):
    p = [(x, y)]
    for i in range(3): a += bend / 3; x += math.sin(a) * L / 3; y += math.cos(a) * L / 3; p.append((x, y))
    c.line(p, r, r * .55, col, .55)


def green(rgb, v=.25): b = R.uniform(1 - v, 1 + v * .8); w = R.uniform(-.08, .08); return (rgb[0] * b * (1 + w), rgb[1] * b, rgb[2] * b * (1 - w))


def pine(L, rgb, wood, tufts, per, width=1.05, r=.95):
    """Pine branchlet: shoots that end in brushes of long needles pointing forwards."""
    c = Cell(); main = axis(W / 2, 3, 330, R.uniform(-.08, .08), R.uniform(-.2, .2)); sh = [(main, .3)]
    for i in range(tufts): t = .2 + .65 * i / tufts; x, y, a = at(*main, t); g = 1 if i % 2 else -1; sh.append((axis(x, y, 150 * (1 - .5 * t), a + g * R.uniform(.5, .85), -g * R.uniform(.3, .7), 8), .12))
    todo = []
    for s, t0 in sh:
        c.line(s[0], 3.2 if t0 > .2 else 2.2, 1.4, wood)
        for i in range(per): t = max(t0, .45) + (1 - max(t0, .45)) * math.sqrt((i + .5) / per); todo.append((t + R.uniform(-.2, .2), s, t))
    todo.sort(key=lambda v: v[0]); N = len(todo)
    for k, (_, s, t) in enumerate(todo):
        x, y, a = at(*s, min(1, t)); o = R.gauss(0, .5) * width; o -= max(0, abs(x + math.sin(a + o) * L - W / 2) - W / 2 + 8) / L * math.copysign(1.1, x - W / 2); needle(c, x, y, a + o, L * R.uniform(.7, 1.05), r, green(tuple(v * (.6 + .5 * k / N) for v in rgb)), -o * .25)
    return c


def plumes(L, rgb, wood, count=27, per=88, r=.85):
    """Stone pine: upright shoots like fox tails, one behind the other. Needles point forwards along each shoot, so that the edge of the clump is a soft fringe and never a lobe; dark at the foot, fresh green at the tips."""
    c = Cell(); c.line([(W / 2, 2), (W / 2 + 3, 90), (W / 2, 200)], 3, 1.6, wood); todo = []
    for i in range(count):
        q = math.sqrt((i + .5) / count); a = i * 2.39996; x = W / 2 + math.sin(a) * q * 72 + R.gauss(0, 5); y = 205 + math.cos(a) * q * 150 + R.gauss(0, 8); todo.append((-y + R.gauss(0, 45), x, y))
    for k, (_, x, y) in enumerate(sorted(todo)): # from the top down: lower shoots stand in front
        z = k / (count - 1); lean = (x - W / 2) / 72 * .5 + R.gauss(0, .09); n = R.uniform(80, 112); s = axis(x, y - 40, n, lean, -lean * .5, 8); b = (.68 + .42 * z) * R.uniform(.88, 1.12)
        for j in range(per):
            t = ((j + .5) / per) ** .8; px, py, pa = at(*s, t); g = 1 if j % 2 else -1; o = g * abs(R.gauss(.0, .6 - .2 * t)); needle(c, px, py, pa + o, L * R.uniform(.65, 1.05) * (1 - .25 * t), r, green(tuple(v * b * (.5 + .65 * t) for v in rgb), .15), -o * .35)
    return c


def fir(rgb, wood, side, L, per, layers=9, r=.9, ros=False):
    """Spruce and cedar: a flat spray, side shoots getting shorter towards the tip, short stiff needles (rosettes for cedar)."""
    c = Cell(); main = axis(W / 2, 3, 460, 0, R.uniform(-.12, .12), 18); sh = [(main, 1.)]
    for i in range(layers):
        for g in (-1, 1): t = .1 + .76 * (i + (.25 if g > 0 else 0)) / layers; x, y, a = at(*main, t); sh.append((axis(x, y, side * (1 - .72 * t) * R.uniform(.85, 1.1), a + g * R.uniform(.8, 1.0), -g * R.uniform(.1, .45), 9), .6))
    for s, k in sh[::-1]:
        c.line(s[0], 2.4 * k + .4, .9, wood); l = sum(math.dist(s[0][i], s[0][i + 1]) for i in range(len(s[0]) - 1)); n = int(l * per)
        for i in range(n):
            t = (i + R.random()) / n
            if ros:
                x, y, a = at(*s, t); q = R.random() * 6.28; b = R.uniform(.7, 1.15)
                for j in range(9): needle(c, x, y, q + j * .698 + R.uniform(-.2, .2), L * R.uniform(.7, 1.05), r, green(tuple(v * b for v in rgb), .18))
            else: x, y, a = at(*s, t); g = 1 if i % 2 else -1; needle(c, x, y, a + g * R.uniform(.35, 1.1), L * R.uniform(.75, 1.1), r, green(tuple(v * R.uniform(.75, 1.15) for v in rgb), .15), -g * .2)
    return c


def spray(sprays, rgb, n=16, L=170):
    """Cypress: many overlapping flattened sprays, all rising."""
    c = Cell(); it = [(R.random(), R.gauss(W / 2, 24), 3 + 340 * (i / n) + R.uniform(-10, 10)) for i in range(n)]; c.line([(W / 2, 2), (W / 2 + 3, 200), (W / 2, 380)], 3, 1, (.3, .22, .15))
    for z, x, y in sorted(it): g = 1 if x > W / 2 else -1; c.put(R.choice(sprays), x, y, g * R.uniform(.05, .55), L * R.uniform(.7, 1.05) * (1 - .25 * y / H), R.uniform(.6, .95) * R.choice((-1, 1)) if False else R.uniform(.6, .95), tone(.15, tuple(v * (.62 + .45 * z) for v in rgb)), tilt(.3), .4, .3)
    return c


def frond(rgb, dry=False):
    """Date palm frond: stiff leaflets in a V from a pale rib."""
    c = Cell(); P = [(W / 2, y) for y in range(2, 508, 10)]
    for i in range(150):
        t = i / 149; y = 30 + 462 * t; g = 1 if i % 2 else -1; env = min(1, .28 + 2.3 * t) * (1 - .8 * max(0, t - .5) ** 1.5 * 2); L = 118 * env * R.uniform(.88, 1.05); a = g * (1.12 - .72 * t + R.gauss(0, .06)); col = green(rgb, .16); x2, y2 = W / 2 + math.sin(a) * L, y + math.cos(a) * L
        c.line([(W / 2, y), (W / 2 + (x2 - W / 2) * .5, y + (y2 - y) * .53), (x2, y2 - (14 if dry else 6) * env)], 2.5, .7, col, .75)
    c.line(P, 4.2, 1.4, (.62, .5, .32) if dry else (.55, .56, .3)); return c


def hedge(leaves, L, rgb, n=640):
    """A closed mat of small leaves for clipped shrubs."""
    c = Cell(); 
    for i in range(n): f = i / n; c.put(R.choice(leaves), R.uniform(12, W - 12), R.uniform(6, H - 28), R.gauss(0, 1.1), L * R.uniform(.7, 1.1), R.uniform(.5, .95), tone(.16, tuple(v * (.45 + .65 * f) for v in rgb)), tilt(.5), .8, .28)
    return c


def flowers(leaves, cols):
    c = hedge(leaves, 26, (.75, .85, .6), 150)
    for i in range(78):
        x, y, q, r, col = R.uniform(22, W - 22), 40 + 420 * math.sqrt(R.random()), R.random() * 6.28, R.uniform(9, 14), R.choice(cols); b = R.uniform(.85, 1.05)
        for j in range(5): a = q + j * 1.2566; c.line([(x, y), (x + math.sin(a) * r * .55, y + math.cos(a) * r * .5)], r * .28, r * .5, tuple(v * b for v in col), .8)
        c.line([(x, y), (x + .5, y)], 2.4, 2.4, (.95, .8, .25), .3)
    return c


def tuft(blades, heads, n, L, rgb, weeds=None, dry=.15, wide=1.0, plume=0):
    c = Cell()
    for i in range(n):
        a = R.gauss(0, .3); d = R.random() < dry; c.put(R.choice(blades), W / 2 + R.gauss(0, 24), 1, a, L * R.uniform(.45, 1.0), R.uniform(.7, 1.3) * wide, tone(.18, (1.5, 1.2, .8) if d else rgb), tilt(.3), .8, .15)
    if weeds:
        for i in range(12): c.put(R.choice(weeds), W / 2 + R.gauss(0, 30), R.uniform(2, 60), R.gauss(0, .9), R.uniform(60, 110), R.uniform(.5, .9), tone(.15, (.8, .95, .65)), tilt(.4), .8, .3)
    for i in range(heads[1] if plume else 0): # reed plume on a tall stalk
        a = R.gauss(0, .09); x, y = W / 2 + R.gauss(0, 14), R.uniform(300, 350); c.line([(x - math.sin(a) * y, 2), (x, y)], 1.3, .8, (.5, .52, .3)); c.put(R.choice(heads[0]), x, y - 4, a, plume * R.uniform(.8, 1.1), R.uniform(.55, .8), tone(.1, heads[2]), (0, 0), .5, .1)
    for i in range(heads[1] if heads and not plume else 0): c.put(R.choice(heads[0]), W / 2 + R.gauss(0, 16), 2, R.gauss(0, .16), L * R.uniform(.85, 1.08), R.uniform(.9, 1.2), tone(.1, heads[2]), (0, 0), .5, .1)
    return c


def bark(file_c, file_n, rgb=(1, 1, 1), strength=1.0, contrast=1.0, crop=None, desat=0.0):
    a = Image.open(f'{SRC}/{file_c}').convert('RGB'); b = Image.open(f'{SRC}/{file_n}').convert('RGB')
    if crop: a, b = a.crop([int(v * s) for v, s in zip(crop, a.size * 2)]), b.crop([int(v * s) for v, s in zip(crop, b.size * 2)])
    c = np.asarray(a.resize((512, 512), Image.LANCZOS)).astype(np.float32) / 255; n = np.asarray(b.resize((512, 512), Image.LANCZOS)).astype(np.float32) / 127.5 - 1
    if crop: # make the cut-out tile again: fold its edges into each other
        k = np.clip(np.minimum(np.arange(512), 511 - np.arange(512)) / 60, 0, 1) * .5 + .5
        for ax in (0, 1): w = k.reshape((-1, 1, 1) if ax == 0 else (1, -1, 1)); f = np.flip(c, ax); c = c * w + f * (1 - w); m = np.flip(n, ax); n = n * w + m * (1 - w)
    g = c.mean(2, keepdims=True); c = c * (1 - desat) + g * desat; m = c.mean((0, 1)); c = np.clip((m + (c - m) * contrast) * np.array(rgb), 0, 1); return c, np.ones((512, 512)), n[..., :2] * strength, np.zeros((512, 512))


maple, linden, poplar, oval, round_, elm = load('LeafSet010', cells(2, 2)), load('LeafSet023', cells(2, 3), 1), load('LeafSet004', cells(3, 2)), load('LeafSet022', cells(3, 2)), load('LeafSet024', cells(3, 3)), load('LeafSet014', cells(3, 2))
oval = [oval[i] for i in (1, 2, 4, 5)]; round_ = round_[:8]; poplar = [poplar[i] for i in (0, 1, 2, 5)]
cyp = load('LeafSet019', [(0, 0, 1, .29), (0, .29, 1, .625), (0, .625, 1, 1)], 3); blades = load('Foliage001', cells(8, 1)); heads = load('Foliage002', cells(4, 1))
if '--test' in sys.argv: print([(k, [l.mean.round(2).tolist() for l in v][:2], [(l.w, l.h) for l in v]) for k, v in dict(maple=maple, linden=linden, poplar=poplar, oval=oval, round=round_, elm=elm, cyp=cyp, blades=blades, heads=heads).items()])

def tn(leaves, target):
    """Colour factor that brings a leaf set to the colour of the real tree (sRGB)."""
    m = np.mean([l.mean for l in leaves], 0); return tuple(np.array(target) / m)

BR = (.36, .29, .2)
def two(f): return lambda: [f(), f()]
CELLS = {
    'cinar': two(lambda: broad(maple, 104, 13, BR, tn(maple, (.37, .49, .19)), sides=5)),
    'akcaagac': two(lambda: broad(maple, 74, 18, BR, tn(maple, (.33, .47, .15)), sides=6, opposite=False)),
    'ihlamur': two(lambda: broad(linden, 70, 19, BR, tn(linden, (.37, .51, .21)), sides=6, droop=.12)),
    'kavak': two(lambda: broad(poplar, 66, 19, BR, tn(poplar, (.38, .50, .20)), sides=6, spread=.9)),
    'sogut': two(lambda: strands(oval, 62, 21, tn(oval, (.47, .57, .27)), (.5, .47, .2))),
    'akasya': two(lambda: pinnate(round_, 118, 8, 9, tn(round_, (.42, .55, .25)), BR)),
    'zeytin': two(lambda: broad(oval, 58, 24, (.45, .42, .36), tn(oval, (.42, .48, .32)), sides=6, wide=(.2, .3), opposite=True, spread=.75)),
    'meyve': two(lambda: broad(elm, 70, 19, (.34, .24, .2), tn(elm, (.34, .48, .19)), sides=6)),
    'fidan': two(lambda: broad(round_, 62, 19, BR, tn(round_, (.39, .52, .22)), sides=6)),
    'fistikcami': two(lambda: plumes(52, (.42, .55, .22), (.3, .24, .16))),
    'cam': two(lambda: pine(58, (.24, .33, .17), (.35, .27, .2), 9, 52, 1.5)),
    'sedir': two(lambda: fir((.29, .38, .265), (.36, .3, .24), 118, 11, .2, 9, .8, True)),
    'ladin': two(lambda: fir((.24, .35, .2), (.4, .28, .18), 112, 13, .95, 10, .85)),
    'servi': two(lambda: spray(cyp, tn(cyp, (.25, .34, .17)))),
    'palmiye': lambda: [frond((.38, .48, .22)), frond((.58, .46, .28), True)],
    'cali': two(lambda: hedge(poplar, 34, tn(poplar, (.33, .46, .17)))),
    'cicek': lambda: [flowers(poplar, [(.8, .1, .2), (.92, .35, .6), (.72, .12, .45)]), flowers(poplar, [(.98, .8, .15), (.97, .95, .9), (.99, .88, .35)])],
    'ot': lambda: [tuft(blades, None, 26, 330, tn(blades, (.42, .54, .22)), elm), tuft(blades, (heads, 9, tn(heads, (.72, .64, .42))), 26, 400, tn(blades, (.5, .56, .27)), None, .4)],
    'saz': two(lambda: tuft(blades, (heads, 3, tn(heads, (.56, .47, .36))), 40, 440, tn(blades, (.40, .48, .25)), None, .12, .55, 130)),
}
BARKS = {
    'k_cinar': bark('japanese_sycamore/diff.jpg', 'japanese_sycamore/nor_gl.jpg', (1.08, 1.1, 1.05), .7, 1.3),
    'k_cam': bark('pine_bark/diff.jpg', 'pine_bark/nor_gl.jpg', (1.25, 1.3, 1.32), 1.2, 1.1, None, .35),
    'k_kaba': bark('Bark012/Bark012_1K-JPG_Color.jpg', 'Bark012/Bark012_1K-JPG_NormalGL.jpg', (1.08, 1.06, 1.06), 1, 1, None, .5),
    'k_palmiye': bark('palm_bark/diff.jpg', 'palm_bark/nor_gl.jpg', (1.35, 1.4, 1.4), 1.3, 1.2, None, .3),
    'k_duz': bark('Bark003/Bark003_1K-JPG_Color.jpg', 'Bark003/Bark003_1K-JPG_NormalGL.jpg', (.95, .95, .95), .8, 1.1, None, .5),
    'k_sedir': bark('chinese_cedar_bark/diff.jpg', 'chinese_cedar_bark/nor_gl.jpg', (1.5, 1.6, 1.75), 1, 1, None, .3),
}
N = 5; only = next((a[7:].split(',') for a in sys.argv if a.startswith('--only=')), None); A = np.zeros((N * 512, N * 512, 4), np.uint8); B = np.zeros((N * 512, N * 512, 3), np.uint8); mean = {}
if only: k = np.load(f'{SRC}/levha.npz'); A, B = k['a'], k['b'] # redo only these layers
lin = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
for i, name in enumerate(LAYERS):
    print(name, round(__import__('time').process_time() - T0, 1), flush=True)
    x, y = i % N * 512, i // N * 512
    if only and name not in only: a = A[y:y + 512, x:x + 512].astype(np.float32) / 255; m = (a[..., 3] > .5) & ((B[y:y + 512, x:x + 512, 2] > 90) | (i >= 19)); m[:, 256:] &= name != 'palmiye'; mean[name] = [round(float(v), 4) for v in lin(a[..., :3][m]).mean(0)] + [round(float(m.mean()), 3)]; continue
    parts = [c.done() for c in CELLS[name]()] if name in CELLS else [BARKS[name]]
    rgb, a, n, t = [np.concatenate([p[k] for p in parts], 1) for k in range(4)]
    A[y:y + 512, x:x + 512] = np.concatenate([np.clip(rgb, 0, 1) * 255, np.clip(a, 0, 1)[..., None] * 255], 2).round(); B[y:y + 512, x:x + 512] = (np.concatenate([np.clip(n * .5 + .5, 0, 1), np.clip(t, 0, 1)[..., None]], 2) * 255).round()
    m = (a > .5) & ((t > .35) | (i >= 19)); m[:, 256:] &= name != 'palmiye'; mean[name] = [round(float(v), 4) for v in lin(rgb[m]).mean(0)] + [round(float(m.mean()), 3)]
np.savez_compressed(f'{SRC}/levha.npz', a=A, b=B)
import os
for name, im, o in (('yaprak', A, dict(quality=86, alpha_quality=92, exact=True)), ('egim', B, dict(quality=88))): # a running game never sees half a file
    Image.fromarray(im).save(f'{SRC}/{name}.webp', method=6, **o); os.replace(f'{SRC}/{name}.webp', f'{OUT}/{name}.webp')
open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), '..', 'ort.ts'), 'w', encoding='utf8').write('/** Mean linear colour of every layer of yaprak.webp (written by arac/dokular.py). */\nexport const LEAF_MEAN: readonly (readonly [number, number, number])[] = [\n' + ''.join(f'  [{v[0]:.4f}, {v[1]:.4f}, {v[2]:.4f}], // {k}\n' for k, v in mean.items()) + '];\n')
if len(sys.argv) > 3 and not sys.argv[3].startswith('-'):
    bg = Image.new('RGB', (N * 512, N * 512), (150, 180, 215)); im = Image.fromarray(A); bg.paste(im, (0, 0), im); bg.resize((1800, 1800), Image.LANCZOS).save(sys.argv[3], quality=88)
