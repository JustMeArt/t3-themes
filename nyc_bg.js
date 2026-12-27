'use strict';
// Pixel New York. No dependencies; runs in node and in the browser. 456 x 336 pixels, 6 fps, loops after N frames (48 s).
// Moods (n): 0 day = light mode, 1 lights off = dark mode. city(n) -> (buffer, frame) => draw.
// Full T3 window (chat area about 2276 x 1338 px): all columns, about 268 rows, one block = 5 CSS px; the chat covers x 136 to 320.
// Split window (about 1001 x 1338 px): all rows, about 250 columns from x = 31 on, one block = 4 CSS px.
const W = 456, H = 336, FPS = 6, N = 288, TAU = Math.PI * 2;

// ---------- helpers ----------
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = (a, b = 0, c = 0) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); return ((h ^ h >>> 13) >>> 0) / 4294967296; };
const hex = s => typeof s === 'number' ? s : parseInt(s.slice(1), 16);
const mix = (a, b, t) => { a = hex(a); b = hex(b); const f = s => Math.round((a >> s & 255) + ((b >> s & 255) - (a >> s & 255)) * t); return f(16) << 16 | f(8) << 8 | f(0); };
const mul = (c, r, g = r, b = r) => { c = hex(c); const f = (s, k) => Math.max(0, Math.min(255, Math.round((c >> s & 255) * k))); return f(16, r) << 16 | f(8, g) << 8 | f(0, b); };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const mod = (a, n) => (a % n + n) % n;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
const bay = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

// A layer: colour per pixel (-1 = see-through), plus the windows: w = random number of the window (0 = none), k = its light colour.
const layer = () => ({ c: new Int32Array(W * H).fill(-1), w: new Float32Array(W * H), k: new Int32Array(W * H) });
const px = (l, x, y, c) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) { const p = y * W + x; l.c[p] = hex(c); l.w[p] = 0; } };
const rect = (l, x, y, w, h, c) => { for (let j = Math.round(y); j < Math.round(y + h); j++) for (let i = Math.round(x); i < Math.round(x + w); i++) if (i >= 0 && j >= 0) px(l, i, j, c); };
const win = (l, x, y, w, h, off, id, lit) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < W && j < H) { const p = j * W + i; l.c[p] = off; l.w[p] = id || 1e-6; l.k[p] = lit; } };
const line = (l, x0, y0, x1, y1, c, every = 1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) if (i % every === 0) px(l, Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), c); };
const disc = (l, cx, cy, r, c) => { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + .4) px(l, x, y, c); };
// the frame buffer is a plain Int32Array; these draw straight into it
const put = (b, x, y, c) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) b[y * W + x] = c; };
const add = (b, x, y, c, a) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) b[y * W + x] = mix(b[y * W + x], c, a); };
const box = (b, x, y, w, h, c) => { x = Math.round(x); y = Math.round(y); for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0) put(b, i, j, c); };
const seg = (b, x0, y0, x1, y1, c) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) put(b, Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), c); };
const halo = (b, x, y, r, c, a) => { for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) { const d = Math.hypot(i - x, j - y) / r; if (d < 1) { const k = Math.floor((1 - d) * 4 + bay(i, j) - .3) / 4; if (k > 0) add(b, i, j, c, a * k); } } };
const lay = (b, l) => { const c = l.c; for (let p = 0; p < c.length; p++) if (c[p] >= 0) b[p] = c[p]; };

// flat colour bands with a thin dithered seam, the way pixel-art skies are drawn
const bands = (l, stops, y0, y1, x0 = 0, x1 = W) => { for (let y = y0; y < y1; y++) { const t = (y - y0) / (y1 - y0) * (stops.length - 1), i = Math.min(stops.length - 2, t | 0), f = clamp((t - i - .5) * 2.6 + .5, 0, 1); for (let x = x0; x < x1; x++) px(l, x, y, hex(stops[f > bay(x, y) ? i + 1 : i])); } };

// ---------- lights ----------
const LIT = .055;   // share of lit windows with the lights off
// collect the window pixels of a layer
const collect = l => { const out = []; for (let p = 0; p < W * H; p++) if (l.w[p] > 0 && l.c[p] >= 0) out.push([p, l.w[p], l.k[p]]); return out; };
const glow = (b, wins, f, mood) => {
  if (!mood) return;
  f = mod(f, N);
  for (const [p, h, k] of wins) { const r = h * 7919 % 1; if (r < .05 ? mod(f / N + r * 200, 1) < .12 : h < LIT) b[p] = k; }   // a few windows change during the loop
};

// ---------- birds and clouds ----------
const FLAP = [[-2, -1, 0, -1, -2], [0, -1, 0, -1, 0], [1, 0, 0, 0, 1], [0, -1, 0, -1, 0]];
const bird = (b, x, y, f, c, small) => { const k = FLAP[(f >> 1) & 3]; for (let i = small ? 1 : 0; i < (small ? 4 : 5); i++) put(b, Math.round(x) + i - 2, Math.round(y) + k[i], c); };
const flock = (seed, n) => { const r = rng(seed); return Array.from({ length: n }, (_, i) => [-(i + 1 >> 1) * (5 + r() * 3) , (i & 1 ? -1 : 1) * (i + 1 >> 1) * (2.4 + r() * 2), r() * 8 | 0]); };
const cloud = (seed, w, h) => { const r = rng(seed), top = new Float32Array(w); for (let k = 0; k < 6; k++) { const c = w * (.16 + r() * .68), rad = w * (.1 + r() * .15), ht = h * (.45 + r() * .55); for (let x = 0; x < w; x++) { const d = (x - c) / rad; if (Math.abs(d) < 1) top[x] = Math.max(top[x], Math.sqrt(1 - d * d) * ht); } } for (let x = 0; x < w; x++) top[x] = Math.max(top[x], h * .2 * Math.min(1, Math.min(x, w - x) / (w * .16))); return { w, h, top }; };
const drawCloud = (b, k, x, y, c, shade, keep) => { x = Math.round(x); for (let i = 0; i < k.w; i++) { const t = Math.round(k.top[i]); for (let j = 0; j < t; j++) if (x + i >= 0 && x + i < W && (!keep || keep(x + i, y - j))) put(b, x + i, y - j, j < t * .38 ? shade : c); } };
// clouds [shape, x, y, px per loop] drift on; in the last two seconds they dissolve back to where they started, so the loop is clean
const drift = (b, clouds, f, c, shade) => { for (const [k, x0, y, v] of clouds) { const t = clamp((f - N + 24) / 24, 0, 1), x = x0 + v * f / N; drawCloud(b, k, x, y, c, shade, t ? (i, j) => bay(i, j) >= t : null); if (t) drawCloud(b, k, x - v, y, c, shade, (i, j) => bay(i, j) < t); } };
const puff = (b, X0, Y0, f, n, v, dx, up, r0, r1, c, a = .4) => { for (let i = 0; i < n; i++) { const t = mod(i / n + f / N * v, 1), X = X0 + Math.sin(t * 4 + i) * 3 * r0 / 1.4 + t * dx, Y = Y0 - t * up, R = r0 + t * r1; for (let y = Math.floor(Y - R); y <= Y + R; y++) for (let x = Math.floor(X - R); x <= X + R; x++) if ((x - X) ** 2 + (y - Y) ** 2 < R * R && bay(x, y) < .55 - t * .55) add(b, x, y, c, a); } };

// ---------- palettes: the city and the brick houses ----------
const CITY = [{ // golden morning
  sky: ['#8fc3d2', '#a6d0d8', '#c2dfdc', '#e2ead3', '#f8e4bd', '#fcd49c'], cloud: ['#fdf6e6', '#f0d9c0'], disc: '#fff3cf', far: ['#b4ccce', '#a0bec6'],
  walls: ['#ecd3a8', '#e3ab7a', '#c9764c', '#d99d5f', '#8fb0b8', '#b7ccc8', '#f1e3c6', '#a9583a'], cool: '#50788c', off: .74, lit: ['#fff0c0'],
  water: ['#a5cccd', '#8dbcc3', '#77abb7'], shine: '#f3f2da', stone: '#c39c74', stone2: '#8d6f5b', steel: '#6f6a68', deck: '#8a6a55', wire: '#8d8178', tree: ['#d9772b', '#e8a03a', '#a9502a', '#7d8a45'], bird: '#4b5f69', crown: ['#fff3d6', '#c8b79a', '#fff3d6'], quay: '#8b7a68',
}, { // lights off
  sky: ['#02090c', '#030d11', '#041318', '#061a20', '#082229', '#0b2a30'], cloud: ['#071b21', '#05151a'], disc: '#cfe3df', far: ['#07191f', '#061419'],
  walls: ['#0d1f24', '#101c1f', '#141a1a', '#0c1c20', '#08202a', '#0a242c', '#112529', '#12171a'], cool: '#02090c', off: .72, lit: ['#e39a3c', '#c97f2e', '#f0b95e'],
  water: ['#06181d', '#051318', '#030e12'], shine: '#1d4046', stone: '#1b2626', stone2: '#0c1517', steel: '#101d20', deck: '#0d181a', wire: '#1c2f32', tree: ['#0f1b18', '#122019', '#0b1512', '#0a1614'], bird: '#3d5a5e', crown: ['#24393b', '#13262a', '#8a5a24'], quay: '#0a1517',
}];
const STREET = [{ // clear autumn day
  sky: ['#93c9cf', '#aed6d5', '#cde2d6', '#ecebd2', '#f9e6c0'], cloud: ['#fdf7e8', '#ecdcc8'], far: ['#a9c3c4', '#b9cdc9', '#98b6bb'], water: ['#8fbfc6', '#cfe6df'],
  left: { brick: '#cc7146', brick2: '#b65f38', mortar: '#d88659', trim: '#f4e6cb', trim2: '#b99f80', cornice: '#6d4a3c', glass: '#6f97a1', glass2: '#94b8bd', shop: '#3f6b66', awn: ['#f4e6cb', '#3f8f7c'] },
  right: { brick: '#dfae72', brick2: '#cb985c', mortar: '#e8bd87', trim: '#fbf0da', trim2: '#b98f60', cornice: '#8a5a3a', glass: '#6f97a1', glass2: '#94b8bd', shop: '#7b3f2c', awn: ['#fbf0da', '#c8553a'] },
  cool: '#4d7487', steel: '#6f93a2', steel2: '#4f7283', deck: '#7d8f95', road: '#8b9497', road2: '#7e888c', walk: '#c4bfb2', walk2: '#aaa598', paint: '#eee9da', iron: '#3b3f45', wood: '#8a5a3c', wood2: '#64402c', leaf: '#7d9a4a', tree: ['#e08a2c', '#edb045', '#c65a2a'], lit: ['#fff0c0'], bird: '#4b5f69', 
}, { // lights off
  sky: ['#02080a', '#030b0e', '#040f13', '#061419', '#081a20'], cloud: ['#06151a', '#051014'], far: ['#08181d', '#0a1d23', '#071317'], water: ['#06161b', '#12292e'],
  left: { brick: '#2d1810', brick2: '#24130c', mortar: '#341d13', trim: '#474135', trim2: '#25201a', cornice: '#0d0b0c', glass: '#081216', glass2: '#0e1c21', shop: '#0a1717', awn: ['#2d2a24', '#0f2a27'] },
  right: { brick: '#2a2013', brick2: '#21190e', mortar: '#312719', trim: '#494437', trim2: '#262118', cornice: '#0e0c0a', glass: '#081216', glass2: '#0e1c21', shop: '#160c0a', awn: ['#2f2c26', '#32140f'] },
  cool: '#02080a', steel: '#12262b', steel2: '#0c1b20', deck: '#10222a', road: '#080e10', road2: '#060b0d', walk: '#12191a', walk2: '#0e1415', paint: '#2c3634', iron: '#050809', wood: '#1c120c', wood2: '#120b07', leaf: '#13211a', tree: ['#1c1209', '#23170c', '#150d07'], lit: ['#e0963a', '#c67c2c', '#efb85c'], bird: '#41595c', 
}];
// one house front as a function of (u across, v down from the roof) -> [colour, window number, light colour]
const front = (B, lit, id, first, pitch, w, vfirst, vpitch, h, shop) => (u, v) => {
  const k = hash(id, u >> 1, v);
  if (v < 7) return [v < 1 ? mix(B.cornice, 0xffffff, .22) : v > 4 ? (mod(u, 4) < 2 ? B.cornice : mix(B.cornice, B.brick, .55)) : B.cornice];
  if (v >= shop) { const d = v - shop, a = mod(u, 34);
    if (d < 1) return [B.trim]; if (d < 6) return [mod(u + (d > 4 ? 1 : 0), 6) < 3 ? B.awn[0] : B.awn[1]]; if (d < 7) return [mix(B.shop, 0, .45)];
    if (a > 25 && a < 32) return a === 26 || a === 31 ? [B.trim2] : d < 9 ? [B.glass2] : a === 30 && d > 15 && d < 18 ? [B.trim] : [mix(B.shop, 0xffffff, .08)];
    if (a > 2 && a < 23 && d < 20) return a === 3 || a === 22 || a === 12 || d === 7 ? [mix(B.shop, 0xffffff, .16)] : [d < 12 ? B.glass2 : B.glass, .012 + hash(id, u / 34 | 0, 9) * .06, mix(lit[0], lit[lit.length > 2 ? 2 : 0], d < 13 ? .8 : .2)];
    return [B.shop]; }
  const cu = mod(u - first, pitch), cv = mod(v - vfirst, vpitch), c = Math.floor((u - first) / pitch), r = Math.floor((v - vfirst) / vpitch);
  if (v >= vfirst - 2 && r >= -1) {
    const V = cv > vpitch - 3 ? cv - vpitch : cv, rr = cv > vpitch - 3 ? r + 1 : r;
    if (vfirst + rr * vpitch + h < shop - 2 && rr >= 0) {
      if (V < 0 && V >= -2 && (cu < w + 1 || cu === pitch - 1)) return [V === -2 ? mix(B.trim, 0xffffff, .12) : B.trim];
      if (V === h && (cu < w + 1 || cu === pitch - 1)) return [B.trim]; if (V === h + 1 && cu < w) return [B.trim2];
      if (cu < w && V >= 0 && V < h) {
        const seed = hash(id, c, rr), l = lit[seed * 97 % lit.length | 0];
        if (seed > .72 && V >= h - 5 && cu > 1 && cu < w - 2) return [V === h - 5 ? B.trim : mod(V, 2) ? B.trim2 : mix(B.trim, B.trim2, .5)];                      // air conditioner
        if (cu === 0 || cu === w - 1 || V === 0) return [mix(B.trim2, B.glass, .35)]; if (V === (h >> 1)) return [B.trim2]; if (cu === (w >> 1) && w > 7) return [mix(B.trim2, B.glass, .4)];
        const blind = V < 2 + seed * 31 % 6; return [blind ? mix(B.glass2, B.trim, .35) : (cu + V) % 9 < 2 ? B.glass2 : B.glass, seed, blind ? mix(l, B.trim, .35) : V > h * .72 ? mix(l, B.brick2, .3) : l];
      }
    }
  }
  return [v % 3 === 0 && k > .45 ? B.mortar : k < .13 ? B.brick2 : B.brick];
};
// a small tower for the far horizon
const tower = (l, x, w, h, b, C, style, id) => {
  const sh = Math.max(1, Math.round(w * .3)), y = b - h;
  rect(l, x, y, w, h, C.body); rect(l, x + w - sh, y, sh, h, C.shade); rect(l, x, y, w, 1, C.edge);
  const lit = (i, j) => C.lit[hash(id, i, j + 77) * C.lit.length | 0];
  if (style === 'dots') for (let j = y + 3, r = 0; j < b - 2; j += 3, r++) for (let i = x + 1, c = 0; i < x + w - 1; i += 2, c++) win(l, i, j, 1, 1, i >= x + w - sh ? C.off2 : C.off, hash(id, c, r), lit(c, r));
  if (style === 'big') for (let j = y + 3, r = 0; j < b - 3; j += 4, r++) for (let i = x + 1, c = 0; i < x + w - 2; i += 3, c++) win(l, i, j, 2, 2, i >= x + w - sh ? C.off2 : C.off, hash(id, c, r), lit(c, r));
  if (style === 'floors') for (let j = y + 2, r = 0; j < b - 1; j += 2, r++) for (let i = x + 1; i < x + w - 1; i++) win(l, i, j, 1, 1, i >= x + w - sh ? C.off2 : C.off, hash(id, i >> 2, r), lit(i >> 2, r));
  if (style === 'piers') for (let i = x + 1, c = 0; i < x + w - 1; i += 2, c++) for (let j = y + 2, r = 0; j < b - 1; j++) if (j % 3) win(l, i, j, 1, 1, i >= x + w - sh ? C.off2 : C.off, hash(id, c, j / 3 | 0), lit(c, j / 3 | 0));
};

// ---------- brick houses close to us ----------
const plot = (l, x, y, t, cool, k = 0) => { const c = k ? mix(t[0], cool, k) : hex(t[0]); t[1] ? win(l, x, y, 1, 1, c, t[1], k ? mix(t[2], cool, k * .55) : t[2]) : px(l, x, y, c); };
// about one window in four stays on in the houses close to us
const near = T => (u, v) => { const t = T(u, v); return t[1] ? [t[0], t[1] * .19, t[2]] : t; };
const facade = (l, x, y, w, h, T, S) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (x + i >= 0) plot(l, x + i, y + j, T(i, j), S.cool); };
// a side wall folding away towards the vanishing point (VX, VY); K = how much the far edge shrinks, yb = where it ends at the bottom
const flank = (l, S, T, e, y, yb, VX, VY, K, dim = .42) => { const far = VX + (e - VX) * K; for (let x = e, i = 0; x < far; x++, i++) { const k = (x + .5 - VX) / (e - VX), a = Math.round(VY + (y - VY) * k), z = Math.round(VY + (yb - VY) * k); for (let j = a; j < z; j++) plot(l, x, j, T(i * 3 + 2, Math.round((j - a) / k)), S.cool, dim); } };
const waterTank = (l, x, y, S) => { for (const i of [0, 7, 14]) rect(l, x + i, y - 9, 1, 9, S.iron); line(l, x, y - 8, x + 14, y - 1, S.iron); line(l, x + 14, y - 8, x, y - 1, S.iron); rect(l, x - 1, y - 10, 17, 1, S.iron); for (let i = 0; i < 15; i++) rect(l, x + i, y - 24, 1, 14, i % 3 === 2 ? S.wood2 : mix(S.wood, i > 9 ? S.wood2 : S.wood, .7)); rect(l, x, y - 21, 15, 1, S.wood2); rect(l, x, y - 14, 15, 1, S.wood2); for (let j = 0; j < 6; j++) rect(l, x + j * 1.4 - 1, y - 25 - j, 17 - j * 2.8, 1, j ? mix(S.wood2, S.iron, .3) : S.iron); };
const chimney = (l, x, y, h, S) => { const B = S.left; rect(l, x, y - h, 6, h, B.brick2); rect(l, x + 4, y - h, 2, h, mix(B.brick2, S.cool, .4)); rect(l, x - 1, y - h - 1, 8, 2, B.trim2); };
const aerial = (l, x, y, S) => { rect(l, x, y - 16, 1, 16, S.iron); rect(l, x - 4, y - 15, 9, 1, S.iron); rect(l, x - 2, y - 12, 5, 1, S.iron); };
// iron drawn in front of a wall: collect the pixels, throw a small shadow, then lay the iron on top
const ironwork = (l, S, draw) => { const on = new Set(), shade = new Set(); draw((x, y, w = 1, h = 1) => { for (let j = Math.round(y); j < Math.round(y) + h; j++) for (let i = Math.round(x); i < Math.round(x) + w; i++) if (i >= 0 && j >= 0 && i < W && j < H) on.add(j * W + i); }); for (const p of on) for (const q of [p + W + 1, p + 2 * W + 2]) if (q < W * H && !on.has(q) && l.c[q] >= 0) shade.add(q); shade.forEach(q => { l.c[q] = mix(l.c[q], S.cool, .26); }); on.forEach(p => { l.c[p] = hex(S.iron); l.w[p] = 0; }); };
// fire escape: platforms at every height in ys, stairs zigzag between them, a drop ladder at the bottom
const escape = (l, S, x0, x1, ys, { rail = 7, bar = 3, step = 5, drop = 0 } = {}) => ironwork(l, S, pen => ys.forEach((y, k) => {
  pen(x0, y, x1 - x0); for (let i = x0; i < x1; i += 2) pen(i, y + 1); pen(x0, y - rail, x1 - x0); for (let i = x0; i <= x1; i += bar) pen(Math.min(i, x1 - 1), y - rail, 1, rail); pen(x0 + 1, y + 2, 1, 2); pen(x1 - 2, y + 2, 1, 2);
  const n = (ys[k + 1] || 0) - y; if (n > 0) { const right = k & 1, a = right ? x0 + 6 : x1 - 7 - step, e = right ? x1 - 14 - step : x0 + 13; for (let j = 0; j < n; j++) { const x = a + (e - a) * j / n; pen(x, y + j); pen(x + step, y + j); if (j % 3 === 1) pen(x, y + j, step); } }
  else if (drop) for (let j = 0; j < drop; j++) { pen(x0 + 5, y + j); pen(x0 + 9, y + j); if (j % 3 === 1) pen(x0 + 5, y + j, 5); }
}));
const pot = (l, x, y, S, i) => { rect(l, x, y - 2, 3, 2, i % 2 ? S.wood : S.left.trim2); disc(l, x + 1, y - 4, 1.5, i % 3 ? S.leaf : S.tree[i % 3]); px(l, x + 1, y - 5, S.tree[(i + 1) % 3]); };
const CAT = ['.K.K..', '.KKK..', '.KWK..', '.KKKK.', '.KKKK.', '.KKKK.'];
const cat = (b, x, y, f, n) => { const c = n ? 0x7a766a : 0xfbf3e4, t = n ? 0x3b3630 : 0x6a5346; CAT.forEach((r, j) => [...r].forEach((q, i) => { if (q !== '.') put(b, x + i, y - 6 + j, q === 'W' ? t : c); })); const w = Math.sin(f / N * TAU * 9) > .2 ? 1 : 0; put(b, x + 5, y - 1, c); put(b, x + 6, y - 1 - w, t); put(b, x + 7, y - 2 - w, t); };
const COATS = [[0xc8553a, 0x3f6b66, 0x3b4a5c, 0xe0a03a, 0x7b4a6a], [0x3a1a13, 0x12302c, 0x141e28, 0x40300f, 0x291a27]];

// ---------- a block world seen through a raised camera ----------
// World: x to the right, z away from us, h up. A cell has a height and a material; a second slab can float above it (bridge deck, arches).
// The horizon sits at VY and vertical lines stay vertical, so house fronts keep crisp, regular windows at any distance.
// A world can also be turned, moved and finer than the picture's own axes (the bridge is): see `turned`.
const [WATER, ROAD, PAINT, PAVE, GRASS, LEAF, QUAY, DECK, ROOF, METAL, WOOD, STONE, TRACK, POOL, RIM, CROWN, COPPER] = Array.from({ length: 17 }, (_, i) => i);
const EYE = { ut: 1, ux: 0, q: 1, ox: 0, oz: 0 }, SUN = [-.62, -.5, .6];
// the z axis of the new world runs from the point at [screen x, depth] a to b; a gets z = z1; q cells per unit
const turned = (C, [xa, ta], [xb, tb], z1, q) => { const la = (xa - C.VX) * ta / C.f, lb = (xb - C.VX) * tb / C.f, d = Math.hypot(lb - la, tb - ta), ut = (tb - ta) / d, ux = (lb - la) / d; return { ...C, ut, ux, q, ox: (ta * ux - la * ut) * q, oz: z1 - (la * ux + ta * ut) * q, len: d * q, at: t => la + (lb - la) * (t - ta) / (tb - ta) }; };
const toScreen = (C, x, z, h) => { const a = (x - C.ox) / C.q, d = (z - C.oz) / C.q, t = d * C.ut - a * C.ux; return [C.VX + (a * C.ut + d * C.ux) * C.f / t, C.VY + (C.ch - h / C.q) * C.f / t, t]; };
const ray = (C, x, y) => { const xs = (x + .5 - C.VX) / C.f, hs = -(y + .5 - C.VY) / C.f || 1e-6; return [(xs * C.ut - C.ux) * C.q || 1e-6, (xs * C.ux + C.ut) * C.q || 1e-6, C.ch * C.q, hs * C.q]; };
const world = (MX, MZ, X0) => { const n = MX * MZ; return { MX, MZ, X0, top: new Float32Array(n), mat: new Uint8Array(n), bid: new Int16Array(n), lo2: new Float32Array(n).fill(9999), top2: new Float32Array(n).fill(-1), mat2: new Uint8Array(n), B: [null] }; };
const cells = (w, x, z, dx, dz, fn) => { const x0 = Math.max(0, Math.round(x + w.X0)), x1 = Math.min(w.MX, Math.round(x + w.X0 + dx)), z1 = Math.min(w.MZ, Math.round(z + dz)); for (let j = Math.max(0, Math.round(z)); j < z1; j++) for (let i = x0; i < x1; i++) fn(j * w.MX + i, i - w.X0, j); };
const ground = (w, x, z, dx, dz, m, h = 0) => cells(w, x, z, dx, dz, i => { w.mat[i] = m; w.top[i] = h; w.bid[i] = 0; });
const slab = (w, x, z, dx, dz, lo, top, m) => cells(w, x, z, dx, dz, i => { w.lo2[i] = lo; w.top2[i] = top; w.mat2[i] = m; });
const STY = [[3, 4, 1, 2], [2, 3, 1, 2], [1, 3, 1, 1], [2, 3, 1, 2], [4, 5, 2, 3], [4, 4, 3, 3]];   // windows: [pitch across, pitch up, width, height]
const house = (w, x, z, dx, dz, h, wall, sty, o = {}) => {
  x = Math.round(x); z = Math.round(z); const B = { x, z, dx, dz, h, wall, sty, id: w.B.length, ...o }; w.B.push(B); const flat = dx < 7 || dz < 7 || o.flat; B.H = flat ? h : h + 1;
  cells(w, x, z, dx, dz, (i, a, b) => { const e = !flat && (a < x + 1 || b < z + 1 || a >= x + dx - 1 || b >= z + dz - 1); w.top[i] = e ? h + 1 : h; w.mat[i] = o.mat || (e ? RIM : ROOF); w.bid[i] = B.id; }); return B;
};
const tree = (w, x, z, r, h, tint) => cells(w, x - r, z - r, r * 2 + 1, r * 2 + 1, (i, a, b) => { const d = Math.hypot(a - x, b - z); if (d <= r + .2) { const t = h + Math.sqrt(Math.max(0, r * r + .6 - d * d)); if (t > w.top[i]) { w.top[i] = t; w.mat[i] = LEAF; w.bid[i] = -1 - tint; } } });
const clutter = (w, b, r) => { const { x, z, dx, dz, h } = b; if (dx < 9 || dz < 9) return; const k = r(), put_ = (X, Z, a, c, H, m) => ground(w, X, Z, a, c, m, h + H);
  if (k < .3) { const tx = x + 2 + (r() * (dx - 8) | 0), tz = z + 2 + (r() * (dz - 8) | 0); cells(w, tx, tz, 5, 5, (i, a, c) => { const d = Math.hypot(a - tx - 2, c - tz - 2); if (d < 2.6) { w.lo2[i] = h + 3; w.top2[i] = h + 11 - d * 1.2; w.mat2[i] = WOOD; if (a !== tx + 2 && c !== tz + 2) { w.top[i] = h + 3; w.mat[i] = METAL; w.bid[i] = 0; } } }); }
  else if (k < .7) put_(x + 2 + r() * (dx - 9), z + 2 + r() * (dz - 9), 5, 5, 3, METAL);
  else if (k < .82) put_(x + 2, z + 2, dx - 4, dz - 4, 0, GRASS);
  else if (k < .86) put_(x + 3, z + 3, dx - 6, Math.min(5, dz - 6), 0, POOL);
  if (r() < .5) put_(x + dx - 5, z + dz - 5, 2, 2, 3, METAL); };

// trace every pixel into a world; hits closer than what the grid g already holds win, so worlds can be combined
const grid = () => { const n = W * H; return { z: new Float32Array(n).fill(1e9), h: new Float32Array(n), cell: new Int32Array(n).fill(-1), face: new Uint8Array(n), up: new Uint8Array(n), src: new Uint8Array(n), dark: new Uint8Array(n) }; };
const cast = (w, C, tn, g, src) => {   // faces: 0 top, 1 left side, 2 front, 3 right side, 4 underside
  const { MX, MZ, X0, top, lo2, top2 } = w, { ox, oz } = C, high = new Float32Array(MZ); w.tall = 0;
  for (let j = 0; j < MZ; j++) { let m = 0; for (let i = j * MX, e = i + MX; i < e; i++) { if (top[i] > m) m = top[i]; if (top2[i] > m) m = top2[i]; } high[j] = m; w.tall = Math.max(w.tall, m); }
  for (let p = 0; p < W * H; p++) {
    const [dX, dZ, H0, dH] = ray(C, p % W, p / W | 0); if (dZ < .05) continue;
    const hit = (k, t, h, face, up) => { if (t < g.z[p]) { g.z[p] = t; g.h[p] = h; g.cell[p] = k; g.face[p] = face; g.up[p] = up; g.src[p] = src; } return true; };
    const probe = (k, ta, tb, face) => { const ha = H0 + dH * ta, hb = H0 + dH * tb, u = top2[k], t1 = top[k];
      if (u >= 0) { const lo = lo2[k]; if (ha <= u && ha >= lo) return hit(k, ta, ha, face, 1); if (ha > u && hb <= u) return hit(k, (u - H0) / dH, u, 0, 1); if (ha < lo && hb > lo) return hit(k, (lo - H0) / dH, lo, 4, 1); }
      if (ha <= t1) return hit(k, ta, ha, face, 0); if (hb <= t1) return hit(k, (t1 - H0) / dH, t1, 0, 0); return false; };
    for (let j = Math.max(0, Math.ceil(oz + dZ * tn)); j < MZ; j++) {
      const a = (j - oz) / dZ, z = (j + 1 - oz) / dZ; if (a > g.z[p]) break; if (H0 + dH * (dH < 0 ? z : a) > high[j]) continue;
      let i = Math.floor(ox + dX * a + X0), t = a, face = 2, done = false; const e = Math.floor(ox + dX * z + X0), d = e > i ? 1 : -1;
      for (;;) { const tb = i === e ? z : ((d > 0 ? i + 1 : i) - X0 - ox) / dX; if (i >= 0 && i < MX && probe(j * MX + i, t, tb, face)) { done = true; break; } if (i === e) break; i += d; t = tb; face = d > 0 ? 1 : 3; }
      if (done) break;
    }
  }
};
// the sun stands behind us on the left
const shadows = (ws, g) => { const S = ws.map(({ w, C }) => ({ w, C, dx: SUN[0] * C.ut - SUN[1] * C.ux, dz: SUN[0] * C.ux + SUN[1] * C.ut }));
  for (let p = 0; p < W * H; p++) { if (g.cell[p] < 0) continue; const t = g.z[p] - .4, C0 = ws[0].C, l = (p % W + .5 - C0.VX) / C0.f * t, h = g.h[p] / ws[g.src[p]].C.q + .35;
    g.dark[p] = S.some(({ w, C, dx, dz }) => { const { MX, MZ, X0, top, lo2, top2, tall } = w; let X = C.ox + (l * C.ut - t * C.ux) * C.q + X0, Z = C.oz + (l * C.ux + t * C.ut) * C.q, y = h * C.q; for (let i = 0; i < 240 && y < tall; i++) { X += dx; Z += dz; y += SUN[2]; const a = Math.floor(X), b = Math.floor(Z); if (a < 0 || b < 0 || a >= MX || b >= MZ) continue; const k = b * MX + a; if (y <= top[k] || y <= top2[k] && y >= lo2[k]) return true; } return false; }) ? 1 : 0; } };
// turn the hits into colours and windows
const paintWorld = (ws, g, P, n) => {
  const l = layer(), cool = hex(P.cool), M = P.m.map(hex), walls = P.walls.map(hex), lits = P.lit.map(hex), leaf = P.leaf.map(hex);
  for (let p = 0; p < W * H; p++) {
    const k = g.cell[p]; if (k < 0) continue; const { w, C } = ws[g.src[p]], [dX, dZ] = ray(C, p % W, p / W | 0), t = g.z[p], h = g.h[p], f = g.face[p], X = C.ox + dX * t, z = C.oz + dZ * t, cx = k % w.MX, cz = k / w.MX | 0, m0 = g.up[p] ? w.mat2[k] : w.mat[k], m = m0 === ROAD && f ? STONE : m0, bid = g.up[p] ? 0 : w.bid[k], B = bid > 0 ? w.B[bid] : null, r = hash(cx, cz, 3), side = f === 1 ? 1.05 : .62;
    let c, id = 0, lit = 0;
    if (B && f) {
      const s = C.f / B.z, hp = Math.floor(B.H * s), v = Math.floor(h * s), u = Math.floor((X - B.x) * s), wp = Math.round(B.dx * s), k1 = f === 2 ? .96 : side, base = walls[B.wall];
      c = k1 < 1 ? mix(base, cool, (1 - k1) * .95) : mix(base, 0xffffff, (k1 - 1) * .8);
      const [pu, pv, wu, wv] = STY[B.sty], Q = f === 2 ? s : s * Math.abs(X) / z, U = Math.max(2, Math.round(pu * Q)), Vp = Math.max(2, Math.round(pv * s)), wU = pu === 1 ? U : clamp(Math.round(wu * Q), 1, U - 1), wV = clamp(Math.round(wv * s), 1, Vp - 1), uu = (f === 2 ? u : Math.floor((z - B.z) * Q)) - 1, vv = hp - 3 - v, wide = f === 2 ? wp : Math.floor(B.dz * Q);
      if (uu >= 0 && uu < wide - 2 && vv >= 0 && v > 1 && mod(uu, U) < wU && mod(vv, Vp) < wV) { id = hash(B.id, pu === 1 ? uu >> 2 : Math.floor(uu / U), Math.floor(vv / Vp) + f * 90) || .001; lit = lits[id * 991 % lits.length | 0]; c = mix(c, P.glass, n ? .55 : .42); }
      if (f === 2 && v >= hp - 1) c = mix(c, 0xffffff, n ? .09 : .34);
      if (B.mat === CROWN) c = mix(c, P.crown[Math.floor(h) % 4 < 1 ? 1 : 0], n ? .5 : .75); if (B.mat === COPPER) c = mix(M[COPPER], cool, f === 2 ? .06 : side < 1 ? .4 : 0);
      if (n && h < 8) c = mix(c, P.lamp, .13 * (1 - h / 8));
    } else {
      c = M[m];
      if (m === LEAF) { c = leaf[(-bid - 1) % leaf.length]; c = mix(c, cool, clamp((f ? .3 : .05) + (r - .5) * .3, 0, .6)); }
      else if (m === ROOF || m === RIM || m === CROWN) c = mix(mix(M[m === CROWN ? RIM : m], walls[B ? B.wall : 0], .25 + (B ? hash(B.id, 5) * .3 : 0)), 0xffffff, m === ROOF && r < .06 ? (n ? .03 : .1) : 0);
      else if (m === WOOD && !f) c = mix(c, cool, .3); else if (r < .12 && m !== WATER) c = mix(c, cool, m === GRASS ? .16 : .07);
      if (f && (m === DECK || m === TRACK || m === PAINT)) {                    // the steel truss below the road, a railing on top
        const v = Math.floor(w.top2[k] - h), u = Math.floor(f === 2 ? X : z), T = Math.round(w.top2[k] - w.lo2[k]); c = mix(P.steel, cool, v < 1 || v >= T - 1 ? .05 : mod(u + v, 6) < 1 || mod(u - v, 6) < 1 ? .12 : .62); if (f === 4) c = mix(P.steel, cool, .7);
      } else if (f) {
        const tp = g.up[p] ? w.top2[k] : w.top[k], k1 = f === 2 ? (m === STONE ? .8 : .94) : f === 4 ? .3 : side; c = mix(c, cool, clamp((1 - k1) * .9 + .06, 0, .7)); if (m === WOOD && cx % 2) c = mix(c, cool, .16);
        if (m === STONE && (f === 1 && X > -15.5 && X < 13 && h > 7 || f === 3)) c = mix(c, cool, h > BR.DK ? .5 : .12); if (m === STONE && f < 4) { const v = Math.floor(h), u = Math.floor(f === 2 ? X : z) + (v % 6 < 3 ? 0 : 3); if (v % 3 === 0 && hash(u >> 1, v, 8) < .55 || mod(u, 7) === 0 && hash(u, v / 3 | 0, 4) < .4) c = mix(c, cool, .13); if (tp > 60 && tp - h < 2) c = mix(c, 0xffffff, n ? .07 : .3); } }
      if (n && !f && (m === ROAD || m === PAINT || m === PAVE || m === QUAY)) { const d = Math.min(Math.hypot(mod(X, 15) - 7.5, mod(z, 15) - 7.5) / 10, 1); c = mix(c, P.lamp, (m === ROAD ? .34 : .2) * (1 - d * .75)); }
    }
    if (g.dark[p] && !n) c = mix(c, cool, m === WATER ? .16 : .34);
    const a = clamp((t - P.hz[0]) / P.hz[1], 0, 1) ** .8 * P.hz[2]; if (a > 0) { c = mix(c, P.haze, a); if (lit) lit = mix(lit, P.haze, a * .5); }
    l.c[p] = c; l.w[p] = id; l.k[p] = lit;
  }
  return l;
};
// a small moving box; col(x, z, h, face) gives its colours, -1 = see-through
const thing = (C, g, b, x0, z0, h0, dx, dz, dh, col) => {
  let ax = 1e9, bx = -1e9, ay = 1e9, by = -1e9; for (const x of [x0, x0 + dx]) for (const z of [z0, z0 + dz]) for (const h of [h0, h0 + dh]) { const [sx, sy, t] = toScreen(C, x, z, h); if (t < 15) return; ax = Math.min(ax, sx); bx = Math.max(bx, sx); ay = Math.min(ay, sy); by = Math.max(by, sy); }
  for (let y = Math.max(0, Math.floor(ay)); y <= Math.min(H - 1, by); y++) for (let x = Math.max(0, Math.floor(ax)); x <= Math.min(W - 1, bx); x++) {
    const p = y * W + x, [dX, dZ, H0, dH] = ray(C, x, y), x1 = (x0 - C.ox) / dX, x2 = (x0 + dx - C.ox) / dX, z1 = (z0 - C.oz) / dZ, z2 = (z0 + dz - C.oz) / dZ, h1 = (h0 - H0) / dH, h2 = (h0 + dh - H0) / dH, xi = Math.min(x1, x2), zi = Math.min(z1, z2), t = Math.max(xi, zi, Math.min(h1, h2));
    if (t > Math.min(Math.max(x1, x2), Math.max(z1, z2), Math.max(h1, h2)) || t > g.z[p] + .6) continue;
    const c = col(clamp(C.ox + dX * t - x0, 0, dx - .01), clamp(C.oz + dZ * t - z0, 0, dz - .01), clamp(H0 + dH * t - h0, 0, dh - .01), t === zi ? 2 : t === xi ? 1 : 0); if (c >= 0) b[p] = c;
  }
};
// cars: each lane repeats every `per` units and moves on by a whole number of repeats, so the loop has no jump
const lane = (axis, at, from, to, dir, q, seed, turns = 1, h = 0, per = 240, k = 1) => ({ axis, at, from, to, dir, q, seed, turns, h, per, k });
const drive = (C, g, b, lanes, f, n, paints) => { for (const q of lanes) { const len = Math.ceil((q.to - q.from) / q.per) * q.per, cars = len / q.per * q.q; for (let i = 0; i < cars; i++) {
  const e = i % q.q, a = q.from + mod((i + hash(q.seed, e) * .6) * q.per / q.q + q.dir * f / N * q.per * q.turns, len); if (a > q.to) continue; const alongZ = q.axis === 'z', z = alongZ ? a : q.at, x = alongZ ? q.at : a, K = q.k, [sx, sy, t] = toScreen(C, x + 1.2, z, q.h + .8), s = C.f / t * K / C.q, c = paints[hash(q.seed, e, 7) * paints.length | 0], white = 0xffefc2, red = 0xc9301f; if (t < 20) continue;
  if (s < .72) { const p = (sy | 0) * W + (sx | 0); if (sx < 0 || sy < 0 || sx >= W - 1 || sy >= H || g.z[p] < t - 3) continue; if (n) b[p] = mix(b[p], alongZ ? (q.dir > 0 ? red : white) : e % 2 ? red : white, .55 + s * .6); else { b[p] = c; if (!alongZ && s > .5) b[p + 1] = c; } continue; }
  const L = 5.4 * K, wd = 2.6 * K, glass = n ? 0x0f1c20 : 0x55717b, X0 = alongZ ? x : a, Z0 = alongZ ? a : z, big = s > 1;
  thing(C, g, b, X0, Z0, q.h, alongZ ? wd : L, alongZ ? L : wd, (big ? 1.3 : 2.2) * K, (X, Z, h, face) => { let u = (alongZ ? Z : X) / K; const o = (alongZ ? X : Z) / K; h /= K; if (q.dir < 0) u = 5.4 - u; const end = alongZ && face === 2;
    if (end && h < 1.2 && (o < .8 || o > 1.8)) return q.dir > 0 ? (n ? red : 0xb03426) : n ? white : 0xfff8e4; if (n && !alongZ && h < 1.3 && (u > 4.4 || u < 1)) return u > 2 ? white : red;
    return face ? !big && h > 1.1 && (end || u > 1 && u < 4) ? glass : mul(c, face === 2 ? .84 : .7) : c; });
  if (big) thing(C, g, b, X0 + (alongZ ? .3 : 1.2) * K, Z0 + (alongZ ? 1.2 : .3) * K, q.h + 1.3 * K, alongZ ? wd - .6 * K : L - 2.4 * K, alongZ ? L - 2.4 * K : wd - .6 * K, K, (X, Z, h, face) => face ? glass : mix(c, 0xffffff, n ? .06 : .2));
} } };

// ---------- the stone bridge, in its own finer world: piers at [screen x, depth], q cells per unit, the deck ends at depth `stop` ----------
const BR = { DK: 38, TT: 100, TH: 6, Z1: 170 };
const bridge = (C, a, e, q, stop) => { const { DK, TT, TH, Z1 } = BR, V = turned(C, a, e, Z1, q), Z2 = Math.round(Z1 + V.len), end = Math.round(Z1 + (stop - a[1]) / V.ut * q), w = world(56, end, 28); w.top.fill(-9);
  slab(w, -12, 0, 24, end, DK - TH, DK, DECK); slab(w, -3, 0, 6, end, DK - TH, DK, TRACK); for (const x of [-12, 11]) slab(w, x, 0, 1, end, DK - TH, DK + 1.5, DECK);
  for (const z of [Z1, Z2]) { ground(w, -20, z - 7, 40, 14, STONE, 3); ground(w, -18, z - 5, 36, 10, STONE, 7);
    cells(w, -17, z - 4, 34, 8, i => { w.lo2[i] = TT - 4; w.top2[i] = TT + 1; w.mat2[i] = STONE; });                                          // the ledge around the top
    cells(w, -16, z - 3, 32, 6, (i, x) => { const leg = x < -12 || x >= -2 && x < 2 || x >= 12; w.mat[i] = leg ? STONE : ROAD; w.top[i] = leg ? TT : DK; w.lo2[i] = leg ? 9999 : TT - 12 - Math.abs(x + .5 - (x < 0 ? -7 : 7)) ** 1.7 * 1.3; w.top2[i] = leg ? -1 : TT; w.mat2[i] = STONE; }); }
  const land = Z1 + (268 - a[1]) / V.ut * q; for (let z = land; z < end; z += 24) ground(w, -9, z, 18, 6, STONE, DK - TH);
  return { w, C: V, Z1, Z2, end }; };
// main cables and hangers: [pixel, colour, on the main cable?], far side first
const cables = ({ C, Z1, Z2, end }, g, P) => { const { DK, TT } = BR, out = [[], []], mid = (Z1 + Z2) / 2, half = (Z2 - Z1) / 2, top = TT - 3, low = DK + 5, wire = hex(P.wire), thin = mix(P.wire, P.sky[2], .28);
  const sag = z => z < Z1 ? top - (Z1 - z) * .62 : z > Z2 ? top - (z - Z2) * .62 : low + (top - low) * ((z - mid) / half) ** 2;
  [11.5, -12.2].forEach((x, k) => { const dot = (z, h, c, main) => { const [sx, sy, t] = toScreen(C, x, z, h), p = (sy | 0) * W + (sx | 0); if (t > 20 && sx >= 0 && sx < W && sy >= 0 && sy < H && g.z[p] > t - 1.2) out[k].push([p, c, main]); };
    for (let i = 0; i < end * 5; i++) { const z = i / 5, h = sag(z); if (h < DK) continue; if (i % 50 === 0) for (let y = DK; y < h; y += .7) dot(z, y, thin, 0); }
    for (let z = 0; z < end; z += .2) { const h = sag(z); if (h > DK) dot(z, h, wire, 1); } });
  return out; };
const metro = ({ C, end }, g, b, f, n) => { const L = 25, K = 5, head = -60 + mod(f / N + .3, 1) * (end + K * L + 60); for (let i = K - 1; i >= 0; i--) { const s = head - i * L, z0 = Math.max(s, 0), z1 = Math.min(s + L - 1.5, end - 4); if (z1 - z0 < 1) continue;
  thing(C, g, b, -3, z0, BR.DK, 6, z1 - z0, 8, (X, Z, y, face) => { const a = Z + z0 - s; if (!face) return X > 1.8 && X < 4.2 && mod(a, 11) < 6 ? (n ? 0x1a292d : 0xb3c2c5) : (n ? 0x2c3f43 : 0xe8eeea); const wn = y > 3 && y < 6.4 && (face === 2 ? X > .9 && X < 5.1 : mod(a, 5.6) < 4); return wn ? (n ? 0xf0b761 : 0x4f6f7a) : y < 1.9 ? (n ? 0x4a2712 : 0xd9743a) : (n ? 0x24363a : 0xcfdad8); }); } };
// a ship sailing along the river
const ship = (C, g, b, x, z, dir, L, D, c, c2, wn, decks = 2) => { const bow = X => dir > 0 ? L - X : X; thing(C, g, b, x, z, 0, L, D, 3, (X, Z, h, f) => bow(X) < 3 - h && (f || Z < 1 || Z > D - 1) ? -1 : f ? (h > 2 ? c : mul(c, .74)) : mix(c2, 0, .06)); for (let k = 0; k < decks; k++) thing(C, g, b, x + 3 + k * 3, z + 1 + k, 3 + k * 3, L - 7 - k * 6, D - 2 - k * 2, 3, (X, Z, h, f) => f ? (h > .8 && h < 2.2 && mod(f === 2 ? X : Z, 2) < 1.1 ? wn : k % 2 ? c : mul(c2, .93)) : k === decks - 1 ? c2 : mul(c2, .97)); thing(C, g, b, x + L * .42, z + D * .4, 3 + decks * 3, 4, 3, 3, (X, Z, h, f) => mul(c, f ? .82 : 1)); };

// ---------- the city: blocks of 36 x 25 units, avenues of 11, the one on x = 0 runs straight away from us ----------
// landmarks stand in block [n across, k rows back]
const MARK = {
  spire: (w, x, z, k) => { for (const [d, h] of [[31, 24], [27, 40], [22, 70], [17, 77]]) house(w, x - (d >> 1), z + (31 - d >> 1), d, d, Math.round(h * k), 0, 3); for (const [d, h] of [[13, 82], [9, 89], [5, 94], [3, 98]]) house(w, x - (d >> 1), z + (31 - d >> 1), d, d, Math.round(h * k), 0, 3, { mat: CROWN, flat: 1 }); house(w, x, z + 15, 1, 1, Math.round(114 * k), 6, 0, { flat: 1 }); return [31, x, z + 15, Math.round(114 * k)]; },
  arches: (w, x, z, k) => { house(w, x - 10, z, 21, 21, Math.round(30 * k), 6, 1); house(w, x - 8, z + 2, 17, 17, Math.round(58 * k), 6, 1); for (let d = 8; d >= 1; d--) house(w, x - d, z + 10 - d, d * 2 + 1, d * 2 + 1, Math.round((58 + 24 * (1 - (d / 8.6) ** 1.33)) * k), 6, 1, { mat: CROWN, flat: 1 }); house(w, x, z + 10, 1, 1, Math.round(98 * k), 6, 0, { flat: 1 }); return [21, x, z + 10, Math.round(98 * k), { x, z: z + 2, k }]; },
  glass: (w, x, z, k) => { const h = 80 * k; for (let d = 10; d >= 6; d--) house(w, x - d, z + 10 - d, d * 2 + 1, d * 2 + 1, Math.round(h * (.52 + .12 * (10 - d))), 4, 2, { flat: 1 }); house(w, x, z + 10, 1, 1, Math.round(h + 18), 4, 0, { flat: 1 }); return [21, x, z + 10, Math.round(h + 18)]; },
  wedge: (w, x, z, k) => { house(w, x - 9, z, 18, 18, Math.round(62 * k), 5, 2); for (let i = 0; i < 18; i += 2) house(w, x - 9 + i, z, 2, 18, Math.round(78 * k) - i, 5, 2, { flat: 1 }); return [18]; },
  pencil: (w, x, z, k) => { house(w, x - 4, z, 9, 9, Math.round(94 * k), 6, 5); return [9]; },
  copper: (w, x, z, k) => { house(w, x - 9, z, 19, 19, Math.round(44 * k), 0, 1); house(w, x - 7, z + 2, 15, 15, Math.round(60 * k), 0, 1); for (let d = 6; d >= 1; d--) house(w, x - d, z + 9 - d, d * 2 + 1, d * 2 + 1, Math.round(60 * k + (7 - d) * 3), 0, 0, { mat: COPPER, flat: 1 }); house(w, x, z + 9, 1, 1, Math.round(60 * k + 27), 0, 0, { mat: COPPER, flat: 1 }); return [19]; },
  slab: (w, x, z, k) => { house(w, x - 13, z, 27, 13, Math.round(64 * k), 2, 3); return [27]; },
};
const manhattan = (w, C, r, spec, B) => { const { X0, MX, MZ } = w, all = (z, dz, m, h) => ground(w, -X0, z, MX, dz, m, h), masts = [], crowns = [];
  all(0, MZ, ROAD); all(0, 260, WATER); all(260, 4, QUAY, 1.5); all(264, 5, PAVE); all(280, 3, PAVE); for (let x = -X0; x < MX - X0; x += 6 + r() * 5) tree(w, x, 266, 2.4, 2, r() * 5 | 0);
  const tall = (x, z) => Math.abs(x + 6 - B.C.at(z + 10)) < 24 && z < 350 ? 11 : ((z < 300 ? 15 : z < 330 ? 27 : 33) + spec.peaks.reduce((s, [px_, pz, h, a, b]) => s + h * Math.exp(-(((x - px_) / a) ** 2) - ((z - pz) / b) ** 2), 0)) * (z > 580 ? .72 : 1);
  for (let k = 0, z = 284; z < MZ - 8; k++, z += 34) for (let n = Math.floor(-X0 / 47); n * 47 < MX - X0; n++) { const x = n * 47 + 6, m = spec.marks.find(q => q[1] === n && q[2] === k); ground(w, x, z, 36, 25, PAVE);
    if (m) { const [wide, ...top] = MARK[m[0]](w, x + 18, z + 1, m[3]); if (top.length) masts.push(top); if (top[3]) crowns.push(top[3]); const gap = 17 - (wide >> 1); if (gap > 6) for (const e of [x + 1, x + 35 - gap]) clutter(w, house(w, e, z + 3, gap, 19, 12 + r() * (k ? 22 : 9) | 0, r() * 8 | 0, r() * 4 | 0), r); continue; }
    for (let a = 1; a < 30;) { let dx = 10 + (r() * 9 | 0); if (35 - a - dx < 8) dx = 35 - a; for (const [q, dz] of r() < .45 ? [[1, 23]] : [[1, 12], [13, 11]]) { const h = Math.max(6, Math.round(tall(x + a, z + q) * (.55 + r() * .85))), wall = r() * 8 | 0, sty = wall === 3 || wall === 4 ? (r() < .6 ? 2 : 1) : r() * 4 | 0, A = house(w, x + a, z + q, dx, dz, h, wall, sty);
      if (h > 30 && dx > 12 && dz > 11 && r() < .75) { const T = house(w, x + a + 2, z + q + 2, dx - 4, dz - 4, h + 6 + (r() * 12 | 0), wall, sty); clutter(w, T, r); if (r() < .2) house(w, x + a + (dx >> 1), z + q + (dz >> 1), 1, 1, T.h + 14, wall, 0, { flat: 1 }); } else clutter(w, A, r); } a += dx; } }
  return { masts, crowns, lanes: [lane('x', 270, -X0, MX - X0, 1, 3, 1), lane('x', 275, -X0, MX - X0, -1, 2, 2), lane('z', -3.6, 270, 812, -1, 3, 3), lane('z', -1.2, 270, 812, -1, 2, 4), lane('z', 1.2, 270, 812, 1, 2, 5), lane('z', 3.4, 270, 812, 1, 3, 6), ...[47, 94, 141, 188, -47].map((x, i) => lane('z', x, 280, 812, i & 1 ? 1 : -1, 2, 20 + i))] }; };

// ---------- palettes for the raised view, in the order of the materials ----------
const LOOK = [{
  m: ['#9cc6ca', '#b7ada2', '#f8f0de', '#ddd0bb', '#abb873', '#d9822f', '#a48f79', '#b3a596', '#dacdb8', '#bcc6c5', '#9a6142', '#cba57e', '#8d827a', '#6cc0cc', '#f7ecd6', '#fff3d6', '#8fbba6'],
  leaf: ['#d9772b', '#e8a03a', '#b9552c', '#8d9a4c', '#e3b04a'], haze: '#dfe6d6', hz: [300, 520, .6], lamp: '#ffe3a0', glass: '#466c80', steel: '#8a7566',
}, {
  m: ['#06181d', '#0b1315', '#2c3735', '#101b1c', '#0b1711', '#122019', '#0c181b', '#0f1b1e', '#0c181c', '#16272b', '#1d1610', '#1f2b2a', '#0a1417', '#0a2a30', '#182a2e', '#24393b', '#13302c'],
  leaf: ['#17170f', '#1d1b10', '#120f0b', '#0f1c14', '#1a1810'], haze: '#0c2b32', hz: [290, 480, .7], lamp: '#e08a34', glass: '#02080b', steel: '#172529',
}];
const CARS = [[0xf2b429, 0xf2b429, 0xf2b429, 0x52616b, 0xf6f0e2, 0xb8432e], [0x8a6217, 0x8a6217, 0x1b282c, 0x39423f, 0x3f180e]];
const SHIPS = [[[0xe8772e, 0xfbeed8, 0x5d7f8b], [0xf0b52c, 0xfff3d2, 0x3b3a36], [0x3d6a80, 0xf3e8d3, 0x5d7f8b]], [[0x4a2413, 0x2c2a24, 0xe0a04a], [0x6b4c12, 0x33301f, 0xe0a04a], [0x10212a, 0x232c2e, 0xd89a48]]];

// spec: cam, bridge [near pier, far pier, q, stop], marks, peaks, ships (far ones first; last number = px between two boats), front(n) -> { l, move }
const raised = spec => { let G = null; const C = { ...EYE, ...spec.cam }; return n => {
  if (!G) { const X0 = Math.ceil(C.VX / C.f * 880) + 50, w = world(X0 + Math.ceil((W - C.VX) / C.f * 880) + 50, 820, X0), B = bridge(C, ...spec.bridge), E = manhattan(w, C, rng(spec.seed), spec, B), g = grid(), ws = [{ w, C }, B]; if (spec.bare) cells(w, ...spec.bare, i => { w.lo2[i] = 9999; w.top2[i] = -1; w.top[i] = 77; }); cast(w, C, 90, g, 0); cast(B.w, B.C, 30, g, 1); shadows(ws, g); G = { ws, g, E, B }; }
  const { ws, g, E, B } = G, w = ws[0].w, P = { ...CITY[n], ...LOOK[n] }, r = rng(spec.seed + 1), sky = layer(), moon = [], YW = Math.round(C.VY + C.ch * C.f / 260), YH = Math.ceil(C.VY + C.ch * C.f / 820);
  bands(sky, P.sky, Math.min(0, YH - 74), YH + 2); rect(sky, 0, YH + 2, W, H - YH - 2, P.haze);
  if (n) { for (let i = 0; i < 70; i++) px(sky, r() * W, r() * YH, mix(P.sky[1], '#d8efe9', .2 + r() * .5)); const [mx, my] = spec.moon; for (let y = my - 8; y < my + 9; y++) for (let x = mx - 8; x < mx + 9; x++) if ((x - mx) ** 2 + (y - my) ** 2 < 40 && (x - mx - 3.4) ** 2 + (y - my + 2) ** 2 > 34) moon.push([y * W + x, hex(P.disc)]); }
  for (let x = -4, i = 0; x < W; i++) { const q = 4 + r() * 7 | 0; tower(sky, x, q, 2 + r() * r() * 13 | 0, YH + 3, { body: mix(P.haze, P.far[1], .5), shade: mix(P.haze, P.far[1], .7), edge: mix(P.haze, P.far[0], .5), off: mix(P.haze, P.far[1], .6), off2: mix(P.haze, P.far[1], .7), lit: [mix(P.lit[0], P.haze, .5)] }, 'dots', 900 + i); x += q + (r() * 4 | 0); }
  const l = paintWorld(ws, g, P, n);
  for (const { x, z, k } of E.crowns) for (let j = 0; j < 5; j++) { const hh = (60.5 + j * 4.4) * k, hw = 6.6 - j * 1.35; for (let i = -2; i <= 2; i++) { if (j > 2 && i % 2) continue; const [sx, sy, t] = toScreen(C, x + .5 + i * hw / 2, z + j * 1.4, hh - i * i * .5 * k), p = (sy | 0) * W + (sx | 0); if (sx > 1 && sx < W - 1 && sy > 1 && g.src[p] === 0 && g.z[p] > t - 14 && g.z[p] < t + 14) win(l, sx | 0, sy | 0, 1, 2, mix(P.crown[1], P.glass, n ? .3 : .55), .001 + j * .003, hex(P.lit[n ? 2 : 0])); } }   // little triangular lights in the crown
  const wins = [...collect(sky), ...collect(l)], wire = cables(B, g, P), paints = CARS[n], water = [], base = new Float32Array(W).fill(-1);
  for (let p = 0; p < W * H; p++) if (g.cell[p] >= 0) { if (g.src[p]) { const x = p % W, yb = C.VY + C.ch * C.f / g.z[p]; if (yb > base[x]) base[x] = yb; } else if (!g.face[p] && !g.up[p] && w.mat[g.cell[p]] === WATER && g.z[p] < 262) water.push(p); }
  const wet = new Uint8Array(W * H); water.forEach(p => { wet[p] = 1; }); const YB = H - YW, front = spec.front(n), clouds = spec.clouds.map(([k, cw, ch, x, y, v]) => [cloud(k, cw, ch), x, y, v]), gulls = flock(spec.seed, 7);
  const lanes = [[lane('z', 5.2, 0, B.end - 6, 1, 2, 61, 1, BR.DK, 170, 1.7)], [lane('z', -9.6, 0, B.end - 6, -1, 2, 63, 1, BR.DK, 170, 1.7)]];
  const onBridge = (b, f) => { for (const [p, c] of wire[0]) b[p] = c; drive(B.C, g, b, lanes[0], f, n, paints); metro(B, g, b, f, n); drive(B.C, g, b, lanes[1], f, n, paints); for (const [p, c] of wire[1]) b[p] = c; if (n) wire.forEach(k => k.forEach(([p, , main], i) => { if (main && i % 23 === 0) b[p] = i % 69 ? 0x4b5f5a : 0xd79a45; })); };
  return (b, f) => { f = mod(f, N);
    lay(b, sky); drift(b, clouds, f, hex(P.cloud[0]), hex(P.cloud[1])); for (const [p, c] of moon) b[p] = c;
    lay(b, l); glow(b, wins, f, n);
    if (n) for (const [x, z, h] of E.masts) if (mod(f + x, 24) < 12) { const [sx, sy] = toScreen(C, x + .5, z, h); put(b, sx, sy, 0xb8382c); }
    drive(C, g, b, E.lanes, f, n, paints); onBridge(b, f);
    // the river: city and bridge mirrored in broken strips, then glints
    const src = b.slice(); for (const p of water) { const x = p % W, y = p / W | 0, k = y - YW, deep = clamp(k / (YB * .85), 0, 1), sx = clamp(x + Math.round(Math.sin(k * .9 + f / N * TAU * 5) * (1 + Math.min(k, 40) * .05)), 0, W - 1); let c = hex(P.water[deep > .62 + bay(0, y) * .1 ? 2 : deep > .25 ? 1 : 0]); if (g.dark[p] && !n) c = mix(c, P.cool, .16);
      const y2 = Math.round(2 * base[sx] - y), own = base[sx] > 0 && y >= base[sx] && y2 >= 0 && g.src[y2 * W + sx] && g.cell[y2 * W + sx] >= 0, up = YW - 1 - Math.round(k * 1.2), keep = hash(x >> 2, y, 5) > .18 + deep * .3;
      if (own ? hash(x >> 2, y, 5) > .16 : up > 0 && keep) c = mix(c, src[(own ? y2 : up) * W + sx], own ? (n ? .55 : .42) * (1 - clamp((y - base[sx]) / 70, 0, .8)) : (n ? .46 : .3) * (1 - deep * .72)); b[p] = c; }
    for (let i = 0; i < 90; i++) { const y = YW + 3 + (hash(i, 1) ** .8 * (YB - 6) | 0), len = 2 + (hash(i, 2) * (3 + (y - YW) * .14) | 0), t = mod(f / N * (1 + i % 3) + hash(i, 3), 1); if (t < .42) { const x = hash(i, 4) * W + t * 10 | 0; for (let j = 0; j < len; j++) if (x + j < W && wet[y * W + x + j]) add(b, x + j, y, hex(P.shine), .34 + .3 * Math.sin(t / .42 * Math.PI)); } }
    for (const [kind, z, dir, at, L, D, decks, px_] of spec.ships) { const gap = px_ * z / C.f, x0 = -C.VX * z / C.f - L, m = Math.ceil(((W * z / C.f) + 2 * L) / gap), T = SHIPS[n][kind];
      for (let q = 0; q < m; q++) { const x = x0 + mod((q + at + dir * f / N) * gap, m * gap), back = dir > 0 ? x : x + L;
        for (let i = 0; i < 20; i++) if (hash(i, f >> 3) > .35) { const [sx, sy] = toScreen(C, back - dir * i * 1.2, z + (hash(i, f >> 3, 1) - .3) * 4, 0), p = (sy | 0) * W + (sx | 0); if (sx >= 0 && sx < W && sy < H && wet[p]) add(b, sx, sy, n ? hex(P.shine) : 0xffffff, .6 - i * .028); }
        ship(C, g, b, x, z, dir, L, D, T[0], T[1], T[2], decks); } }
    onBridge(b, f);
    gulls.forEach(([dx, dy, k]) => bird(b, mod(f / N * 480 + 210, 960) - 40 + dx, spec.gulls + dy + Math.sin(f / N * TAU * 3 + k) * 2, f + k, n ? hex(P.bird) : 0xfdfaf0, true));
    lay(b, front.l); front.move(b, f);
  };
}; };

// ---------- foregrounds ----------
const lamp = (l, S, x, foot, n) => { rect(l, x, foot - 33, 1, 33, S.iron); rect(l, x - 1, foot - 4, 3, 4, S.iron); for (const [i, j] of [[0, 34], [1, 35], [2, 36], [3, 36], [4, 35], [5, 34]]) px(l, x + i, foot - j, S.iron); rect(l, x + 4, foot - 33, 3, 1, S.iron); rect(l, x + 4, foot - 32, 3, 3, n ? 0xe9a64a : 0xfff6dc); px(l, x + 5, foot - 29, S.iron); };
const lampLight = (b, x, foot, f, n) => { if (!n) return; halo(b, x + 5, foot - 31, 14, 0xffc56a, .26); halo(b, x + 3, foot, 12, 0xffb050, .14); for (let i = 0; i < 3; i++) { const a = f / N * TAU * (5 + i * 2) + i * 2; add(b, x + 5 + Math.cos(a) * (3 + i), foot - 31 + Math.sin(a * 2) * 3, 0xfff0c8, .6); } };
// a strip of quay with a railing along the water; its right end runs towards us
const quay = (l, S, n, x1, y, VX, VY) => { const edge = j => Math.round(VX + (x1 - VX) * (j - VY) / (y - VY)), q = rng(12), at = (X, j) => VX + (X - VX) * (j - VY) / (y - VY);
  for (let j = y; j < H; j++) { rect(l, 0, j, edge(j), 1, j === y ? mix(S.walk, 0xffffff, n ? .05 : .35) : j === y + 6 || j === y + 14 ? S.walk2 : S.walk); px(l, edge(j) - 1, j, mix(S.walk2, S.cool, .35)); px(l, edge(j) - 2, j, mix(S.walk, 0xffffff, n ? .05 : .35)); }
  for (let X = -40; X < x1 - 4; X += 13) for (let j = y + 1; j < H; j++) px(l, at(X, j), j, S.walk2); for (let i = 0; i < 70; i++) px(l, q() * (x1 - 6), y + 1 + q() * (H - y), S.walk2);
  rect(l, 0, y - 8, x1 - 1, 1, S.iron); rect(l, 0, y - 4, x1 - 1, 1, mix(S.iron, S.walk2, .45)); for (let x = 4; x < x1; x += 6) rect(l, x, y - 8, 1, 9, S.iron); for (let j = y; j < H; j++) { const k = (j - VY) / (y - VY); px(l, edge(j) - 2, j - 8 * k, S.iron); px(l, edge(j) - 2, j - 4 * k, mix(S.iron, S.walk2, .45)); if ((j - y) % 7 === 5) rect(l, edge(j) - 2, Math.round(j - 8 * k), 1, Math.round(8 * k), S.iron); } };
const bench = (l, S, n, x, y) => { [[3, 1], [9, 3]].forEach(([i, c]) => { rect(l, x + i, y - 12, 3, 3, n ? 0x17100e : 0x4a3a34); rect(l, x + i - 1, y - 9, 5, 5, COATS[n][c]); }); for (const j of [7, 5, 2]) rect(l, x, y - j, 16, 1, j === 2 ? S.wood2 : S.wood); for (const i of [1, 14]) rect(l, x + i, y - 7, 1, 8, S.iron); };
// the brick house with the fire escape: front from x0 to x1, roof line y, foot at the bottom
const brickHouse = (l, S, n, { x0 = 0, x1, y, foot, eye, K = .905, id = 810, shop = foot - y - 24, pane = [9, 23, 12, 14, 26, 17], stairs = [], left = x0 + 25, iron = {}, pots = [] }) => { const T = near(front(S.left, S.lit.map(hex), id, ...pane, shop));
  flank(l, S, T, x1, y, foot, eye.VX, eye.VY, K, n ? .4 : .46); facade(l, x0, y, x1 - x0, Math.min(foot, H) - y, T, S); pots.forEach(([x, k], i) => pot(l, x, stairs[k], S, i)); escape(l, S, left, x1, stairs, iron); };
// ---------- the masked neighbour: k outline, r red, d dark red, b blue, l light blue, w eyes, h headphones, s web ----------
const SUIT = [{ k: 0x23232b, r: 0xd9342d, d: 0xa82622, b: 0x2c5caa, l: 0x4c84d6, w: 0xffffff, h: 0xf6bd35, s: 0xffffff }, { k: 0x04090c, r: 0xa32c25, d: 0x741d1a, b: 0x1c3a69, l: 0x2f5a97, w: 0xe9f5f1, h: 0xf0aa4a, s: 0x7f9592 }];
const stamp = (b, x, y, rows, P) => rows.forEach((q, j) => [...q].forEach((c, i) => { if (c !== '.') put(b, x + i, y + j, P[c]); }));
const LIE = ['..............kkk....', '....kkkk.....klllkkk.', '...khhhhk...kllbblrrk', '..khrrrrhk..kllk.krrk', '..khwrrwhkk.kllk..kk.', '..hhwwwwhhrkkbbk.....', '..hhrrrrhhrrrbbbkkk..', '...krrrrkrrrrbbbbbrrk', '....kkkkdddddbbbbbrrk'];
const NOTES = [['.k..', '.kk.', '.k.k', '.k..', 'kk..', 'kk..'], ['.kkkkk', '.k...k', '.k...k', 'kk..kk', 'kk..kk']];
// one small note at a time floats off and dissolves
const notes = (b, x, y, f, c) => { const t = mod(f, 36) / 30, q = NOTES[(f / 36 | 0) & 1]; if (t > 1) return; const X = Math.round(x + t * 5 + Math.sin(t * 6) * 1.5), Y = Math.round(y - t * 15); q.forEach((r, j) => [...r].forEach((k, i) => { if (k === 'k' && bay(X + i, Y + j) > (t - .55) * 2.3) put(b, X + i, Y + j, c); })); };
// he lies in a web hammock with headphones on; the raised foot taps to the beat
const hero = (b, f, n, x, y) => { const P = SUIT[n], ink = n ? 0xf0aa4a : 0x33404a, y0 = i => Math.round(y - 4 - ((i / 14 - 1) ** 2) * 13), net = (i, j) => put(b, x + i, y0(i) + j, j && (i + j) % 2 ? mix(P.s, P.b, .45) : P.s);
  for (let i = 0; i <= 28; i++) net(i, 0); stamp(b, x + 3, y - 13, LIE, P); if (mod(f, 6) < 2) { box(b, x + 21, y - 12, 3, 1, P.k); box(b, x + 21, y - 11, 2, 1, P.r); }
  for (let i = 5; i < 24; i++) for (let j = 0; j < 3; j++) if (y0(i) + j > y - 6 && (j < 2 || i > 8 && i < 20)) net(i, j); notes(b, x + 8, y - 17, f, ink); };

// ---------- the neighbour on the fire escape: k outline, c cap, C its fold, h hair, s skin, l lit back, j jacket, J its folds, p trousers, P their folds, w shoes ----------
const COAT = [{ k: 0x23232b, c: 0x2f6f73, C: 0x3f8a8a, h: 0x4a3024, s: 0xd99a6c, l: 0xffd564, j: 0xeeb02c, J: 0xc98a1c, p: 0x3f5f86, P: 0x334d6e, w: 0xfbf3e4 }, { k: 0x04090c, c: 0x173533, C: 0x1f4643, h: 0x140d0a, s: 0x8a5a38, l: 0xe0963a, j: 0x573a12, J: 0x3d280c, p: 0x17222f, P: 0x101923, w: 0x5f5c50 }];
const LEAN = ['........kkkk......', '.......kcccck.....', '......kcccccck....', '......kCCCCCCk....', '......khsssssk....', '......khsskssk....', '......khssssk.....', '.......ksssk......', '.....kkjjjkk......', '....kjjjjjjjk.....', '...kjjjjjjjjjkkk..', '...kljjjJjjjjjjssk', '...kljjjJJkkkkkkk.', '...kljjjjk........', '...kljjjjk........', '...kJJJJJk........', '...kppppppk.......', '...kpppppppk......', '...kpppPpppk......', '...kppPkkppk......', '...kppk.kppk......', '..kppk..kppk......', '..kppk..kppk......', '..kPPk..kPPk......', '..kwwwk.kwwwk.....', '..kwwwwkkwwwwk....'];
const DRAG = ['......khsssskk....', '.......kssskssk...', '.....kkjjjkkjjk...', '....kjjjjjjkjjk...', '...kjjjjjjkjjjk...', '...kljjjJjjjjk....', '...kljjjJJjjkk....'];   // rows 6 to 12 with the hand at the mouth
const DRAGS = [10, 78, 160, 226];   // the frames at which a drag starts, uneven on purpose
// (x, y) is where the arms rest on the railing; one drag: hand up, the tip glows, hand down, smoke, later a flick of ash
const smoker = (b, f, n, x, y) => { const P = COAT[n], X = x - 13, Y = y - 11, t = Math.min(...DRAGS.map(d => mod(f - d, N))), up = t < 9, wisp = n ? 0x9db4b6 : 0x5c717b, cig = n ? 0xb9b4a4 : 0xffffff;
  stamp(b, X, Y, up ? [...LEAN.slice(0, 6), ...DRAG, ...LEAN.slice(13)] : LEAN, P); if (mod(f, 36) === 20) put(b, X + 10, Y + 5, P.s);   // blink
  const [cx, cy] = up ? [X + 14, Y + 6] : [X + 18, Y + 10], hot = up && t > 2 && t < 8; put(b, cx, cy, cig); put(b, cx + 1, cy, cig); put(b, cx + 2, cy, hot ? 0xffd27a : n ? 0xe8662a : 0xe8562a); if (n) halo(b, cx + 2, cy, hot ? 7 : 3, 0xff8a3a, hot ? .4 : .22);
  if (!up) for (let i = 1; i < 16; i++) add(b, cx + 2.5 + Math.sin(i * .5 - f / N * TAU * 24) * (.3 + i * .1), cy - i, wisp, .8 - i * .045);
  if (t > 10 && t < 46) { const s = (t - 11) / 35; for (let q = 0; q < 3; q++) { const u = clamp(s - q * .07, 0, 1), R = 1 + u * 4.4, A = X + 15 + u * 24 - q * 2.5, B = Y + 6 - u * 15 + q; for (let j = Math.floor(B - R); j <= B + R; j++) for (let i = Math.floor(A - R); i <= A + R; i++) if ((i - A) ** 2 + (j - B) ** 2 < R * R && bay(i, j) < 1.15 - u * 1.15) add(b, i, j, wisp, .65 - u * .25); } }
  if (t > 52 && t < 60) put(b, cx + 2, cy + (t - 52) ** 1.6, n ? 0xe8662a : 0x8f8a80); };
const hydrant = (l, x, y, n) => ['..k..', '.rrr.', 'krrrk', '.rrd.', 'rrwrd', 'krrdk', '.rrd.', '.rrd.', 'rrrdd'].forEach((q, j) => [...q].forEach((c, i) => { if (c !== '.') px(l, x + i, y - 9 + j, SUIT[n][c]); }));
const PIGEON = [['.g...', 'cgg..', '.gggd', '..gd.', '..o..'], ['.....', '.ggd.', 'gggdd', 'c.g..', '..o..']];
const pigeons = (b, f, n, at) => at.forEach(([x, y], i) => { const P = n ? { g: 0x232f31, d: 0x182123, c: 0x24403c, o: 0x4a2412 } : { g: 0x8c96a0, d: 0x66707c, c: 0x4f8f86, o: 0xc8553a }; stamp(b, x + (hash(i, f >> 5) > .5 ? 1 : 0), y - 5, PIGEON[hash(i, f >> 2, 3) > .55 ? 1 : 0], P); });

// ---------- the picture ----------
const EYE_CITY = { VX: 122, VY: 144, f: 400, ch: 62 };
// what stands on the left: draws itself into the layer and returns what moves there
const brick = (l, S, n) => { const R = 125, F = 292; chimney(l, 4, R, 8, S); waterTank(l, 17, R, S); aerial(l, 60, R, S);
  brickHouse(l, S, n, { x0: -8, x1: 62, y: R, foot: F, eye: EYE_CITY, id: 870, stairs: [R + 33, R + 59, R + 85, R + 111], iron: { drop: 17 }, pots: [[22, 0], [40, 1], [54, 2], [30, 3]] }); hydrant(l, 47, F + 8, n);
  return (b, f) => { puff(b, 7, R - 10, f, 10, 5, 9, 18, .8, 2.4, n ? 0x51666a : 0xffffff, .5); cat(b, 51, R + 52, f, n); if (n) halo(b, 34, F + 1, 18, 0xffb050, .12); hero(b, f, n, 32, R); }; };
// the same kind of house, closer and almost out of the picture: a strip of its front, and on its side wall a fire escape that sticks out
// in front of the skyline. A point there is (x, y) at the near corner of the wall plus its depth k, 1 = near corner, K = far corner.
const corner = (l, S, n) => {
  const { VX, VY } = EYE_CITY, E = 22, O = 50, R = 92, K = .9, UP = 48, YS = [147, 195, 243, 291, 339], HOME = 0, iron = hex(S.iron), dim = mix(iron, S.cool, n ? .6 : .5), edge = mix(iron, 0xffffff, n ? .1 : .3);
  const T0 = near(front(S.left, S.lit.map(hex), 871, 8, 34, 17, 14, UP, 29, 999)), T = (u, v) => { const t = T0(u, v); return t[1] && ((v - 14) / UP | 0) === HOME ? [t[0], .02, t[2]] : t; };
  const at = (x, y, k) => [VX + (x - VX) * k, VY + (y - VY) * k], beam = (L, x0, y0, k0, x1, y1, k1, c) => line(L, ...at(x0, y0, k0), ...at(x1, y1, k1), c), front2 = layer();
  aerial(l, 15, R, S); chimney(l, 3, R, 9, S);
  flank(l, S, T, E, R, H + 80, VX, VY, K, n ? .4 : .46); facade(l, E - 36, R, 36, H - R, T, S);
  for (let k = K; k <= 1.001; k += .004) [6, 6, 5, 5, 3, 2, 1].forEach((w, j) => { for (let i = 0; i < w; i++) px(l, ...at(E + i, R - 1 + j, k), k > .996 ? (j ? S.left.cornice : mix(S.left.cornice, 0xffffff, .22)) : mix(S.left.cornice, S.cool, .4)); });
  for (let i = YS.length - 1; i >= 0; i--) { const y = YS[i], rows = Math.max(1, Math.round((y - VY) * (1 - K))), L = i === HOME ? front2 : l;
    beam(l, E, y - 15, K, O, y - 15, K, dim); for (let x = E + 4; x <= O; x += 8) beam(l, x, y - 15, K, x, y, K, dim);                                      // far railing
    beam(l, E, y + 15, K, O - 8, y + 2, K, dim); beam(l, E, y + 15, 1, O - 8, y + 2, 1, iron);                                                            // brackets
    for (let r = 0; r < rows; r++) { const [a, q] = at(E, y, K + (1 - K) * r / rows), [e] = at(O, y, K + (1 - K) * r / rows); for (let x = Math.round(a); x <= e; x++) if (!(r % 2) || x % 4 === 0) px(l, x, q, r ? iron : dim); }   // grating
    if (i) { const near_ = i & 1, kb = near_ ? .985 : .915, kt = near_ ? .915 : .985; for (let s = 0; s < 12; s++) { const t = (s + .5) / 12; beam(l, E + 4, y - UP * t, kb + (kt - kb) * t, E + 13, y - UP * t, kb + (kt - kb) * t, iron); } for (const x of [E + 4, E + 13]) beam(l, x, y, kb, x, y - UP, kt, iron); }   // stairs
    else { for (const x of [E + 2, E + 7]) { beam(l, x, y, .97, x, R - 5, .97, iron); } for (let q = y - 3; q > R - 5; q -= 4) beam(l, E + 2, q, .97, E + 7, q, .97, iron); }                         // ladder to the roof
    beam(l, O, y, 1, O, y, K, edge); beam(l, O, y + 1, 1, O, y + 1, K, iron); beam(l, O, y - 15, 1, O, y - 15, K, iron); beam(l, O, y - 7, 1, O, y - 7, K, iron); for (const k of [.95, .9]) beam(l, O, y, k, O, y - 15, k, iron);        // outer railing
    rect(L, E, y - 15, O - E + 1, 1, iron); for (let x = E + 4; x <= O; x += 4) rect(L, x, y - 15, 1, 15, iron); rect(L, O, y - 16, 1, 16, iron); rect(L, E, y, O - E + 1, 1, edge); rect(L, E, y + 1, O - E + 1, 1, iron); }
  const [sx, sy] = at(O, YS[HOME] - 15, .95);
  [[41, 0], [46, 1]].forEach(([x, i]) => pot(l, ...at(x, YS[2], .97).map(Math.round), S, i));
  // at night the window lights up the wall, the iron and the platform around it, not the city behind
  if (n) for (const L of [l, front2]) for (let y = 96; y < 172; y++) for (let x = E; x < 60; x++) { const q = y * W + x, d = Math.hypot((x - E - 5) / 30, (y - YS[HOME] + 16) / 34); if (L.c[q] >= 0 && !L.w[q] && d < 1) L.c[q] = mix(L.c[q], 0xffa844, .3 * (1 - d)); }
  return (b, f) => { cat(b, 43, YS[1] - 2, f, n); smoker(b, f, n, Math.round(sx), Math.round(sy)); lay(b, front2); };
};
const picture = (left, bare) => raised({ cam: EYE_CITY, bare, bridge: [[392, 160], [262, 262], 1.8, 345], seed: 73, moon: [342, 56], gulls: 262, ships: [[1, 239, 1, .1, 13, 6, 1, 260], [0, 212, -1, .3, 28, 10, 2, 240]],
  clouds: [[3, 74, 9, 40, 62, 46], [8, 52, 7, 166, 46, 34], [5, 40, 5, 262, 78, 26], [12, 62, 8, -20, 44, 40], [21, 66, 8, 350, 56, 38]],
  peaks: [[70, 420, 40, 90, 80], [-50, 400, 32, 60, 70], [215, 400, 34, 60, 80]], marks: [['spire', -1, 0, .93], ['arches', 4, 2, 1.16], ['pencil', 0, 2, 1.08], ['copper', 0, 1, .8], ['glass', 6, 2, 1.02], ['wedge', 1, 3, 1.2], ['slab', 5, 1, 1.12]],
  front: n => { const S = STREET[n], l = layer(), F = 292; quay(l, S, n, 160, 280, 122, 144); const moves = left && left(l, S, n); bench(l, S, n, 106, F - 3); lamp(l, S, 84, F - 1, n); const wins = collect(l);
    return { l, move: (b, f) => { glow(b, wins, f, n); if (moves) moves(b, f); lampLight(b, 84, F - 1, f, n); pigeons(b, f, n, [[66, F + 7], [75, F + 11], [96, F + 9], [132, F + 6]]); } }; } });
const city = picture(brick), open = picture(), smoke = picture(corner, [-65, 425, 5, 5]);   // with the brick house, without it, with the fire escape at the side (no water tank behind the cigarette)

const SCENES = { city, open, smoke };
if (typeof module !== 'undefined') module.exports = { W, H, FPS, N, SCENES, ...SCENES };
