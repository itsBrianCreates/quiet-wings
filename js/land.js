// The world: one piece of ground with three lands on it round a pond, a stream running through, and everything that grows there.
// To her it is miles across; to us it is about the size of a garden.
import * as THREE from 'three';
import { V, rng, clamp, lerp, smooth, fbm2, noise2, hex, mixc, pick, jitter } from './util.js';
import { Mesher, Strokes, Leaves, Blades, dir, at, facing, standing } from './mesh.js';
import * as S from './shaders.js';
import * as F from './flora.js';

const D = 128, spot = a => [Math.cos(a) * D, Math.sin(a) * D], TAU = Math.PI * 2;
export const LANDS = [
  { id: 'forest', name: 'Forest', at: spot(Math.PI * 7 / 6) },
  { id: 'hollow', name: 'Mushrooms', at: spot(-Math.PI / 6) },
  { id: 'meadow', name: 'Meadow', at: spot(Math.PI / 2) },
];
for (const l of LANDS) { l.yaw = Math.atan2(-l.at[0], -l.at[1]); l.front = dir(l.yaw); } // every house looks out at the pond
// where there is something to do. Nothing big grows there, nor in front of it: land, how far out from the house, how far to the side, which way it faces, half its width, how far in front is kept open
export const SITES = { easel0: [0, 32, -36, 2.27, 3.6, 11], easel1: [1, 16, 23, 4.45, 3.6, 11], easel2: [2, 18, -24, 3.84, 3.6, 11], bells: [0, 68, 14, 4.19, 5.2, 13], pot: [1, 54, 46, 3.49, 3.4, 9], garden: [2, 31, 17, 2.27, 5.6, 9] }, OPEN = Object.values(SITES).map(([l, f, s, yaw, r, far]) => { const m = LANDS[l], d = dir(yaw); return { x: m.at[0] + m.front.x * f + m.front.z * s, z: m.at[1] + m.front.z * f - m.front.x * s, dx: d.x, dz: d.z, yaw, r, far }; });
const kept = (x, z, r, far = 1) => OPEN.some(o => { const a = x - o.x, b = z - o.z; if (Math.abs(a) > 40 || Math.abs(b) > 40) return false; const k = clamp(a * o.dx + b * o.dz, -.5, o.far * far); return Math.hypot(a - o.dx * k, b - o.dz * k) < o.r + r; });
export const EDGE = 236, TOP = 88;

// how much each land has to say at x, z
export function weigh(x, z) {
  const wob = (fbm2(x * .017 + 50, z * .017 + 50, 3) - .5) * 60, w = LANDS.map((l, i) => Math.exp(-(Math.hypot(x - l.at[0], z - l.at[1]) + wob * (i - 1)) / 13)), s = w[0] + w[1] + w[2]; return w.map(k => k / s);
}

// ---------------------------------------------------------------- water
const stream = (path, w, y) => { const c = new THREE.CatmullRomCurve3(path.map(p => V(p[0], 0, p[1])), false, 'centripetal'), q = [], n = path.length * 34; let s = 0, l = null; for (let i = 0; i <= n; i++) { const p = c.getPoint(i / n), t = c.getTangent(i / n); if (l) s += p.distanceTo(l); l = p; q.push({ x: p.x, z: p.z, tx: t.x, tz: t.z, s, w: w * (1 + .22 * Math.sin(s * .07) + .12 * Math.sin(s * .19 + 2)), y: 0, foam: 0 }); } const fall = y ? q.reduce((a, b) => Math.hypot(b.x - y.at[0], b.z - y.at[1]) < Math.hypot(a.x - y.at[0], a.z - y.at[1]) ? b : a).s : 0; if (y) for (const p of q) { const a = p.s - fall; p.y = y.drop * (1 - smooth(-2.2, 2.2, a)); p.foam = Math.max(Math.exp(-((a / 2.6) ** 2)), .8 * smooth(1, 2.5, a) * Math.exp(-Math.max(0, a - 2) / 7)); } q.near = (x, z) => { let b = q[0], d = 1e9; for (const p of q) { const e = (p.x - x) ** 2 + (p.z - z) ** 2; if (e < d) { d = e; b = p; } } return [b, Math.sqrt(d)]; }; return q; };
const UP = stream([[-300, -34], [-250, -8], [-205, -16], [-165, 6], [-128, -6], [-96, 12], [-66, 2], [-46, 6], [-28, 2]], 5.2, { at: [-52, 5], drop: 6.5 }), DOWN = stream([[14, 16], [34, 40], [52, 62], [44, 92], [58, 122], [46, 154], [66, 190], [58, 232], [80, 300]], 5.6);
export const FALL = V(-50, 3, 5);

const N = 264, HALF = 340, cell = () => ({ solid: new Mesher(), big: new Strokes(), leafy: new Strokes(), leaf: new Leaves(), crown: new Leaves(true), fallen: new Leaves(true), grass: new Blades(), sward: new Blades(true), dab: new Strokes() });
export class World {
  constructor(o = {}) {
    this.r = rng(20261); this.cells = new Map(); this.solid = []; this.clocks = []; this.taken = []; this.alive = []; this.scene = new THREE.Group(); this.shadow = new THREE.Scene(); this.lite = o.lite; this.H = new Float32Array((N + 1) ** 2);
    this.m = { solid: S.solidMat(), big: S.strokeMat(260), leafy: S.strokeMat(150), leaf: S.leafMat(240), crown: S.leafMat(600), fallen: S.leafMat(100), grass: S.grassMat(o.lite ? 105 : 150), sward: S.grassMat(o.lite ? 42 : 60), dab: S.strokeMat(o.lite ? 90 : 130) };
  }
  height(x, z) {
    const r = Math.hypot(x, z); let h = 5.5 + (fbm2(x * .013 + 20, z * .013 + 20, 4) - .5) * 30 + (fbm2(x * .06 + 70, z * .06 + 70, 3) - .5) * 4.2; h = h < 2.4 ? 2.4 - 1.4 * (1 - Math.exp((h - 2.4) / 1.4)) : h;
    for (const l of LANDS) { l.h ??= 5.2; const d = Math.hypot(x - l.at[0] - l.front.x * 6, z - l.at[1] - l.front.z * 6); h = lerp(l.h, h, smooth(25, 46, d)); }
    h += smooth(225, 330, r) * 20;
    for (const q of [UP, DOWN]) { const [p, d] = q.near(x, z); if (d > 40) continue; const bank = p.y + clamp((d - p.w) * .42, -1, 9), bed = p.y - 2.3 * (1 - (d / p.w) ** 2) - .15; h = d < p.w ? bed : lerp(bank, Math.max(h, p.y + .8), smooth(p.w * 1.3, p.w * 4.4, d)); }
    const rp = r + (fbm2(x * .03 + 9, z * .03 + 9, 3) - .5) * 30; return lerp(-5.5, h, smooth(23, 47, rp));
  }
  y(x, z) { const a = clamp((x / HALF + 1) / 2, 0, .99999) * N, b = clamp((z / HALF + 1) / 2, 0, .99999) * N, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, k = j * (N + 1) + i, H = this.H; return lerp(lerp(H[k], H[k + 1], u), lerp(H[k + N + 1], H[k + N + 2], u), v); }
  n(x, z) { return V(this.y(x - 1, z) - this.y(x + 1, z), 2, this.y(x, z - 1) - this.y(x, z + 1)).normalize(); }
  // the surface of the water at x, z, or null on dry land
  water(x, z) { if (Math.hypot(x, z) < 58 && this.y(x, z) < 0) return 0; for (const q of [UP, DOWN]) { const [p, d] = q.near(x, z); if (d < p.w * .96) return p.y; } return null; }
  at(x, z) { if (this.lost) return this.lost; const i = Math.floor(x / 52), j = Math.floor(z / 52), k = i * 1000 + j; let c = this.cells.get(k); if (!c) this.cells.set(k, c = cell()); return c; }
  free(x, z, r, wet) {
    if (Math.hypot(x, z) > 300) return false; const g = this.y(x, z); if (!wet && g < .9) return false; if (!wet) for (const q of [UP, DOWN]) { const [p, d] = q.near(x, z); if (d < p.w * 1.15 + r) return false; }
    for (const l of LANDS) { const dx = x - l.at[0], dz = z - l.at[1], f = dx * l.front.x + dz * l.front.z, s = Math.abs(dx * l.front.z - dz * l.front.x); if (f > -14 && f < 50 && s < 23 + r) return false; if (f >= 50 && f < 84 && s < 5 + r + f * .09) return false; } // a glade round each house, and a way open to it from the pond
    for (const t of this.taken) if (Math.hypot(x - t[0], z - t[1]) < t[2] + r) return false; return true;
  }
  // throw the dice for places in a land until n are found
  yard(x, z) { const m = LANDS[weigh(x, z).indexOf(Math.max(...weigh(x, z)))], p = V(x - m.at[0], 0, z - m.at[1]).applyAxisAngle(V(0, 1, 0), -m.yaw); return p.z > -4 && p.z < 34 && Math.abs(p.x) < 10; } // kept swept, for the path
  sow(n, land, r, f, o = {}) {
    const { r: d } = this; let c = 0; for (let k = 0; k < n * 30 && c < n; k++) { const l = LANDS[land] || null, R = o.R || 112, a = d() * TAU, q = Math.sqrt(d()) * R, x = (l ? l.at[0] : 0) + Math.cos(a) * q, z = (l ? l.at[1] : 0) + Math.sin(a) * q; if (l && weigh(x, z)[land] < (o.w || .55)) continue; if (Math.hypot(x, z) > (o.max || 250) || !this.free(x, z, r)) continue; if (r > .4) this.taken.push([x, z, r]); c++; if (!kept(x, z, o.out ?? r)) { f(x, z, d); continue; } const n = this.solid.length, m = this.clocks.length; this.lost = cell(); f(x, z, d); this.lost = null; this.solid.length = n; this.clocks.length = m; }
  }

  *build() {
    const { r: d, H } = this;
    for (let j = 0; j <= N; j++) { for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = this.height((i / N * 2 - 1) * HALF, (j / N * 2 - 1) * HALF); if (j % 20 === 0) yield .12 * j / N; }
    this.ground(); this.waters(); yield .14;
    yield* this.forest(); yield .36; yield* this.hollow(); yield .52; yield* this.meadow(); yield .68; this.pond(); yield .70; yield* this.carpet(); yield .90;
    for (const c of this.cells.values()) this.finish(c); yield .96;
    this.hash(); this.scene.add(this.motes = this.dust(this.lite ? 160 : 300), this.beams());
  }

  ground() {
    const g = new THREE.BufferGeometry(), p = [], n = [], w = [], ix = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = (i / N * 2 - 1) * HALF, z = (j / N * 2 - 1) * HALF, y = this.H[j * (N + 1) + i], m = this.n(x, z); p.push(x, y, z); n.push(m.x, m.y, m.z); let above = Math.hypot(x, z) < 90 ? y : 9; for (const q of [UP, DOWN]) { const [s, e] = q.near(x, z); if (e < 26) above = Math.min(above, y - s.y); } w.push(...weigh(x, z), above); if (i < N && j < N) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1; ix.push(a, c, b, b, c, c + 1); } }
    [['position', p, 3], ['normal', n, 3], ['aW', w, 4]].forEach(([k, a, c]) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, c))); g.setIndex(ix); const m = new THREE.Mesh(g, S.groundMat()); m.frustumCulled = false; this.scene.add(m);
  }
  waters() {
    const make = (p, q, e, ix, st) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(e, 1)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, S.waterMat(st)); m.renderOrder = 2; this.scene.add(m); };
    { const p = [], q = [], e = [], ix = [], n = 64; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = (i / n * 2 - 1) * 62, z = (j / n * 2 - 1) * 62; p.push(x, 0, z); q.push(0, 0, 0); e.push(-this.y(x, z) - 3 * smooth(50, 60, Math.hypot(x, z))); if (i < n && j < n) { const a = j * (n + 1) + i; ix.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } } make(p, q, e, ix, false); }
    for (const s of [UP, DOWN]) { const p = [], q = [], e = [], ix = [], M = 10; s.forEach((c, i) => { for (let j = 0; j <= M; j++) { const o = (j / M * 2 - 1) * c.w * 1.25, x = c.x - c.tz * o, z = c.z + c.tx * o; p.push(x, c.y + .03 - .5 * smooth(28, 20, Math.hypot(x, z)), z); q.push(c.s + (6.5 - c.y) * 1.4, o, c.foam); e.push(c.y - this.y(x, z)); if (i < s.length - 1 && j < M) { const a = i * (M + 1) + j; ix.push(a, a + 1, a + M + 1, a + 1, a + M + 2, a + M + 1); } } }); make(p, q, e, ix, true); }
  }

  // ---------------------------------------------------------------- the forest
  *forest() {
    const d = this.r, L = LANDS[0], solid = this.solid;
    this.home = { x: L.at[0], z: L.at[1], shape: { r: 13.5, h: 170, seed: 3, n: 5, ph: Math.PI, front: 0 } }; F.tree(this, L.at[0], L.at[1], { ...this.home.shape, yaw: L.yaw }); this.taken.push([...L.at, 26]); yield .16;
    this.sow(11, 0, 17, (x, z) => F.tree(this, x, z, { r: lerp(6.5, 11.5, d()), h: lerp(140, 180, d()), seed: Math.floor(d() * 90) }), { R: 118, w: .6, out: 9 }); yield .24;
    for (let i = 0; i < 34; i++) { const a = (i + d() * .6) / 34 * TAU, q = lerp(262, 318, d()), x = Math.cos(a) * q, z = Math.sin(a) * q, w = weigh(x, z); if (d() < w[2] * .8) continue; F.tree(this, x, z, { r: lerp(9, 16, d()), h: 170, seed: i, far: true, bark: w[1] > .5 ? [.38, .34, .42] : undefined, green: w[1] > .5 ? [[.24, .36, .34], [.30, .40, .42], [.36, .34, .50]] : undefined }); } yield .28;
    // a root that loops up out of the ground: a gateway
    { const c = this.along(0, 56, -3), a = L.yaw + Math.PI / 2, p = []; for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI, X = c.x + Math.sin(a) * Math.cos(t) * 13, Z = c.z + Math.cos(a) * Math.cos(t) * 13; p.push(V(X, this.y(X, Z) - 2 + Math.sin(t) * 14 + (i % 2) * .5, Z)); } const m = this.at(c.x, c.z), f = m.solid.mark; m.solid.tube(p, (v, b) => lerp(2.1, 1.3, Math.sin(v * Math.PI)) * (1 + .12 * Math.sin(b * 3 + v * 14)), [.45, .34, .27], { nu: 14, nv: 46, kind: 1, turns: 1, glow: (_, q, n) => -smooth(.0, .8, n.y) }); m.solid.strokes(m.big, f, { r: d, dens: .5, size: [.8, 2.2], along: 'side', tints: [[.52, .56, .28], [.62, .52, .44]] }); for (let i = 0; i < p.length - 1; i++) for (const t of [.25, .75]) solid.push({ c: p[i].clone().lerp(p[i + 1], t), s: [1.9, 1.9, 1.9] }); }
    this.sow(16, 0, 7, (x, z) => F.stone(this, x, z, lerp(2.5, 7, d() ** 1.6), { moss: 1 }));
    this.sow(this.lite ? 26 : 40, 0, 4.5, (x, z) => F.fern(this, x, z, lerp(13, 24, d())), { out: 11 }); yield .31;
    this.sow(26, 0, 1.5, (x, z) => F.curl(this, x, z, lerp(6, 13, d())));
    this.sow(34, 0, 1, (x, z) => F.clover(this, x, z, { n: 6, spread: 5 }));
    this.sow(24, 0, 1, (x, z) => F.daisy(this, x, z, lerp(4.5, 8, d()), 1.7, { n: 7, rows: 1, fat: .30, tip: [.98, .96, .99], col: [.90, .86, .95], up: .35, curl: -.4 }));
    this.sow(16, 0, .8, (x, z) => F.toadstool(this, x, z, { h: lerp(2.5, 6, d()), R: lerp(1.3, 2.4, d()), shape: pick(d, ['round', 'bell', 'wide']), col: pick(d, [[.72, .42, .20], [.80, .56, .30], [.60, .34, .24]]), spots: 'none' }));
    this.sow(14, 0, 5, (x, z) => F.bells(this, x, z, lerp(12, 18, d()), [.45, .48, .86], { side: true, n: 9, size: 1.5, from: .55, rad: .15 }));
    const cols = [[.72, .44, .16], [.60, .28, .14], [.50, .34, .18], [.78, .60, .24], [.44, .42, .18]]; for (let i = 0; i < (this.lite ? 420 : 800); i++) { const a = d() * TAU, q = Math.sqrt(d()) * 125, x = L.at[0] + Math.cos(a) * q, z = L.at[1] + Math.sin(a) * q; if (weigh(x, z)[0] > .4 && this.y(x, z) > .8 && this.water(x, z) == null && !this.yard(x, z)) F.litter(this, x, z, pick(d, cols)); }
    this.sow(22, 0, 1.2, (x, z) => { const c = this.at(x, z), y = this.y(x, z), s = lerp(1.0, 1.5, d()); F.acorn(c.solid, standing(V(x, y + .55 * s, z), V(Math.sin(d() * 6), .25, Math.cos(d() * 6)).normalize()), s); solid.push({ c: V(x, y + .5 * s, z), s: [.8 * s, .6 * s, .8 * s] }); });
    // things that people have dropped: a thimble and two buttons
    { const c = this.along(0, 34, 26), y = this.y(c.x, c.z), m = this.at(c.x, c.z).solid; m.lathe([[2.3, 0], [2.34, .35], [2.16, .5], [2.02, 2.4], [1.72, 3.9], [1.2, 4.5], [0, 4.6]], (u, v) => mixc([.62, .60, .58], [.92, .88, .78], .5 + .5 * Math.sin(v * 9)), { M: at(c.x, y - .1, c.z), kind: 6, nu: 28, nv: 16 }); for (let k = 0; k < 70; k++) { const v = .32 + .5 * (k / 70), a = k * 2.39996, r = lerp(2.02, 1.72, (v - .32) / .5), p = dir(a).multiplyScalar(r).add(V(c.x, y + lerp(1.6, 3.9, (v - .32) / .5), c.z)); m.ball(p, .11, [.40, .38, .40], { nu: 6, nv: 4 }); } solid.push({ x: c.x, z: c.z, r: () => 2.2, y0: y - 1, y1: y + 4.3, big: 3 }, { c: V(c.x, y + 4, c.z), s: [2, .8, 2], top: true }); this.taken.push([c.x, c.z, 4]);
      const b = this.along(0, 46, -24); this.button(b.x, b.z, 2.7, [.20, .46, .62], .35); }
  }
  button(x, z, R, col, tip = 0) { const y = this.y(x, z), m = this.at(x, z).solid, n = V(tip, 1, tip * .4).normalize(), M = standing(V(x, y + .35 + tip * R * .8, z), n); m.lathe([[0, 0], [R * .9, 0], [R, .16], [R, .36], [R * .93, .52], [R * .80, .42], [R * .72, .30], [0, .28]], (u, v) => mixc(col, [1, .98, .92], v > .5 && v < .72 ? .32 : .05), { M, kind: 6, nu: 34, nv: 16 }); for (let k = 0; k < 4; k++) m.ball(dir(k * Math.PI / 2 + .78).multiplyScalar(R * .28).add(V(0, .29, 0)), [R * .10, .03, R * .10], mixc(col, [.08, .08, .12], .8), { M, nu: 10, nv: 4 }); this.solid.push({ c: V(x, y + .3 + tip * R * .8, z), s: [R, .6, R], top: true }); }
  // a point `f` along the way from a house to the pond, `s` to the side
  along(l, f, s = 0) { const { at: a, front: q } = LANDS[l]; return V(a[0] + q.x * f + q.z * s, 0, a[1] + q.z * f - q.x * s); }

  // ---------------------------------------------------------------- among the toadstools
  *hollow() {
    const d = this.r, L = LANDS[1], solid = this.solid; this.taken.push([...L.at, 20]);
    { // a fallen log, hollow from end to end
      const c = this.along(1, 22, -40), a = L.yaw + 1.25, ax = dir(a), len = 34, R = 8.6, r = 6.9, y = this.y(c.x, c.z) + 5.6, m = this.at(c.x, c.z), M = facing(V(c.x, y, c.z), ax), f = m.solid.mark, end = q => 1.6 * Math.sin(q * 3) + 1.1 * Math.sin(q * 7 + 1), P = (k, q, z) => V(Math.sin(q) * k, Math.cos(q) * k, z);
      m.solid.surf(56, 30, (u, v) => { const q = u * TAU, z = (v * 2 - 1) * len; return P(R * (1 + .04 * Math.sin(q * 9 + z * .1) + .03 * Math.sin(q * 4 + z * .15)), q, z + end(q) * (v * 2 - 1) ** 5); }, [.42, .34, .33], { M, kind: 1, flip: true, uv: (u, v) => [v * len * 2, u * 2], glow: (_, p, n) => -smooth(-.1, .7, n.y) });
      m.solid.surf(44, 14, (u, v) => { const q = u * TAU, z = (v * 2 - 1) * len; return P(r * (1 + .05 * Math.sin(q * 7 + z * .13)), q, z + end(q) * (v * 2 - 1) ** 5); }, (u, v) => mixc([.34, .23, .20], [.60, .40, .26], Math.abs(v * 2 - 1) ** 3), { M, kind: 1, uv: (u, v) => [v * len * 2, u] });
      for (const s of [-1, 1]) m.solid.surf(56, 2, (u, v) => { const q = u * TAU; return P(lerp(r, R, v) * (1 + .03 * Math.sin(q * 9)), q, s * len + end(q) * s); }, (u, v) => mixc([.78, .58, .36], [.56, .38, .26], v), { M, kind: 9, flip: s > 0, uv: (u, v) => [v * 3.4 + .2, u * 5] });
      m.solid.strokes(m.big, f, { r: d, dens: .22, size: [1.4, 3.6], along: 'side', tints: [[.44, .54, .28], [.50, .46, .54], [.62, .50, .42]], tint: .5 }); solid.push({ log: V(c.x, y, c.z), ax, len, r, R }); for (let k = -3; k <= 3; k++) this.taken.push([c.x + ax.x * k * 10, c.z + ax.z * k * 10, 10]);
      const keep = this.y; for (let i = 0; i < 15; i++) { const z = (d() * 2 - 1) * len * .85, q = (d() - .5) * 1.5, p = P(R * .97, q, z).applyMatrix4(M); this.y = () => p.y + .3; F.toadstool(this, p.x, p.z, { h: lerp(1.6, 4.4, d()), R: lerp(1, 2.4, d()), shape: pick(d, ['round', 'bell']), col: pick(d, [[.88, .60, .26], [.82, .44, .22]]), spots: 'none' }); } delete this.y; if (this.y !== keep) this.y = keep; }
    yield .38;
    const red = [.80, .17, .13], kinds = [
      () => ({ shape: 'round', col: jitter(d, red, .1, .03), spots: 'dots', ring: true }), () => ({ shape: 'wide', col: [.72, .56, .40], spots: 'scales', ring: true, sr: 1 }), () => ({ shape: 'bell', col: [.55, .50, .70], spots: 'none' }), () => ({ shape: 'round', col: [.86, .52, .20], spots: 'none' }), () => ({ shape: 'hat', col: [.44, .52, .62], spots: 'none' }), () => ({ shape: 'button', col: [.92, .82, .68], spots: 'none' }), () => ({ shape: 'round', col: jitter(d, red, .1, .03), spots: 'big', ring: true }) ];
    // the great ones first, then ever smaller
    let k = 0; this.sow(9, 1, 11, (x, z) => { const o = kinds[[0, 1, 0, 2, 1, 6, 3, 0, 4][k++ % 9]](), h = lerp(24, 42, d()); F.toadstool(this, x, z, { ...o, h, R: h * lerp(.34, .46, d()) * (o.shape === 'bell' || o.shape === 'hat' ? .7 : 1), sr: h * lerp(.065, .09, d()) }); }, { R: 100, out: 5 }); yield .43;
    this.sow(26, 1, 5, (x, z) => { const o = pick(d, kinds)(), h = lerp(9, 18, d()); F.toadstool(this, x, z, { ...o, h, R: h * lerp(.32, .5, d()), sr: h * lerp(.07, .11, d()) }); }, { R: 108, out: 7 }); yield .46;
    this.sow(this.lite ? 26 : 46, 1, 1.2, (x, z) => { const o = pick(d, kinds)(), n = 1 + Math.floor(d() * 4); for (let i = 0; i < n; i++) { const h = lerp(1.6, 5.5, d()), a = d() * TAU, q = i * 1.4; F.toadstool(this, x + Math.sin(a) * q, z + Math.cos(a) * q, { ...o, h, R: h * lerp(.32, .46, d()), n: 14, ring: false }); } }); yield .48;
    // small ones that shine by themselves
    this.sow(22, 1, 2.5, (x, z) => { const col = pick(d, [[.45, .86, .82], [.62, .80, .96], [.56, .92, .70]]); for (let i = 0, n = 3 + Math.floor(d() * 5); i < n; i++) { const h = lerp(2.5, 8, d()), a = d() * TAU, q = .6 + i * .7; F.toadstool(this, x + Math.sin(a) * q, z + Math.cos(a) * q, { shape: 'bell', col, spots: 'none', h, R: h * .22, sr: h * .035, glow: .55, stem: [.80, .92, .90], gill: col, tilt: .2 }); } (this.glows ||= []).push({ p: V(x, this.y(x, z) + 4, z), c: col }); });
    // an arch of old stones on the way in
    { const c = this.along(1, 58), a = L.yaw + Math.PI / 2; for (let i = 0; i <= 10; i++) { const t = i / 10 * Math.PI, X = c.x + Math.sin(a) * Math.cos(t) * 11, Z = c.z + Math.cos(a) * Math.cos(t) * 11, y = this.y(X, Z); F.stone(this, X, Z, lerp(4.2, 2.9, Math.sin(t)), { y: y * (1 - Math.sin(t) * .3) + Math.sin(t) * 19, sink: 0, flat: lerp(3, 1.3, Math.sin(t)), R: new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(d() * .4, a, 0)), moss: 1.2, col: [.64, .61, .60] }); } }
    this.sow(18, 1, 7.5, (x, z) => F.stone(this, x, z, lerp(2.2, 7.5, d() ** 1.4), { moss: 1.1, col: pick(d, [[.60, .58, .60], [.64, .60, .62]]) }));
    this.sow(16, 1, 4, (x, z) => F.fern(this, x, z, lerp(10, 19, d()), { col: pick(d, [[.22, .40, .34], [.26, .44, .30], [.34, .36, .46]]) }), { out: 10 }); this.sow(26, 1, 1.4, (x, z) => F.curl(this, x, z, lerp(6, 16, d()), pick(d, [[.36, .50, .38], [.46, .40, .54]]))); this.sow(30, 1, 1, (x, z) => F.clover(this, x, z, { col: [.24, .44, .34], n: 5 }));
    this.sow(9, 1, 3, (x, z) => { const c = this.at(x, z), R = lerp(1.6, 3.6, d()), y = this.y(x, z), f = c.solid.mark; c.solid.ball(V(x, y + R * .8, z), [R, R * .95, R], [.93, .90, .84], { rough: .06, nu: 24, nv: 14 }); c.solid.strokes(c.big, f, { r: d, dens: 1.4, size: [.4, 1], tints: [[.80, .74, .70], [.76, .76, .86]] }); solid.push({ c: V(x, y + R * .8, z), s: [R, R, R] }); });
    for (let i = 0; i < 160; i++) { const a = d() * TAU, q = Math.sqrt(d()) * 110, x = L.at[0] + Math.cos(a) * q, z = L.at[1] + Math.sin(a) * q; if (weigh(x, z)[1] > .5 && this.y(x, z) > .8 && this.water(x, z) == null && !this.yard(x, z)) F.litter(this, x, z, pick(d, [[.50, .30, .30], [.44, .32, .42], [.60, .44, .28]]), .9); }
    { // an old key, leaning
      const c = this.along(1, 38, 28), y = this.y(c.x, c.z), m = this.at(c.x, c.z).solid, M = facing(V(c.x, y + 1.0, c.z), V(.4, .55, .7).normalize()), g = [.66, .50, .26]; m.tube([V(0, 0, -1), V(0, 0, 15)], .62, g, { M, kind: 6, nv: 12 }); const ring = []; for (let i = 0; i <= 18; i++) { const t = i / 18 * TAU; ring.push(V(Math.sin(t) * 2.7, 0, 17.2 - Math.cos(t) * 2.7)); } m.tube(ring, .56, g, { M, kind: 6, nv: 50 }); m.ball(V(0, 0, 13.6), [.95, .95, .5], g, { M, kind: 6 }); for (const [z, w] of [[0, 2.4], [1.7, 1.7], [3.2, 2.4]]) m.box(w, .6, .9, g, M.clone().multiply(at(w / 2, -.3, z)), { kind: 6 }); for (let i = 0; i < 8; i++) solid.push({ c: V(0, 0, i * 2).applyMatrix4(M), s: [.9, .9, .9] }); this.taken.push([c.x, c.z, 5]); }
  }

  // ---------------------------------------------------------------- the meadow
  *meadow() {
    const d = this.r, L = LANDS[2], solid = this.solid, lt = this.lite; this.taken.push([...L.at, 20]);
    { // a teacup, left on its side in the grass
      const c = this.along(2, 40, 35), y = this.y(c.x, c.z), m = this.at(c.x, c.z), f = m.solid.mark, R = 9, M = new THREE.Matrix4().makeTranslation(c.x, y + 5.2, c.z).multiply(new THREE.Matrix4().makeRotationY(-1.1)).multiply(new THREE.Matrix4().makeRotationX(1.12)), w = [.95, .93, .88], b = [.28, .42, .66], band = (u, v) => v > .80 && v < .90 ? b : v > .30 && v < .64 && Math.sin(u * 50) * Math.sin(v * 34) > .45 ? mixc(b, w, .25) : w;
      const pr = [[0, -5], [3.6, -5], [4, -4.4], [3.6, -4.1], [5.8, -2.6], [7.9, .6], [8.7, 4.2], [9, 6.6]]; m.solid.lathe(pr, band, { M, kind: 6, nu: 60, nv: 36 }); m.solid.lathe(pr.slice(2).map(([a, h]) => [Math.max(0, a - .55), h + .25]).concat([[9, 6.6]]).map((q, i) => i ? q : [0, -3.9]), w, { M, kind: 6, nu: 48, nv: 22, flip: true }); m.solid.tube([V(8.2, 3.6, 0), V(12.4, 4.4, 0), V(13, .6, 0), V(9.6, -1.6, 0), V(6.8, -1.6, 0)], .8, w, { M, kind: 6, nu: 12, nv: 30 }); m.solid.strokes(m.big, f, { r: d, dens: .12, size: [.8, 2], jit: .05, tints: [[.84, .86, .92], [1, .97, .88]] });
      for (let i = 0; i < 16; i++) for (const h of [-2.4, 1, 4.6]) { const a = i / 16 * TAU, q = h < -2 ? 5.6 : h < 2 ? 7.9 : 8.7; solid.push({ c: V(Math.sin(a) * q, h, Math.cos(a) * q).applyMatrix4(M), s: [1.3, 1.3, 1.3] }); } solid.push({ c: V(0, -4.4, 0).applyMatrix4(M), s: [3.4, 2, 3.4] }); this.taken.push([c.x, c.z, 13]); this.cup = Array.from({ length: 72 }, (_, i) => V(Math.sin(i / 72 * TAU) * 8.9, 5.2, Math.cos(i / 72 * TAU) * 8.9).applyMatrix4(M)).sort((p, q) => q.y - p.y)[0]; } // the highest place on its rim
    const reds = [[.90, .28, .18], [.92, .40, .28], [.86, .22, .24]];
    this.sow(lt ? 30 : 46, 2, 3.4, (x, z) => F.daisy(this, x, z, lerp(12, 28, d()), lerp(3.6, 6.2, d()))); yield .56; this.sow(lt ? 20 : 32, 2, 3, (x, z) => F.poppy(this, x, z, lerp(11, 24, d()), lerp(3.4, 5.4, d()), pick(d, reds)));
    this.sow(12, 2, 3, (x, z) => F.bells(this, x, z, lerp(24, 38, d()), pick(d, [[.80, .42, .66], [.70, .46, .80], [.94, .70, .72]]), { n: 26, size: 2.5, rad: .34, from: .34 })); yield .60;
    this.sow(16, 2, 3, (x, z) => { const y = lerp(15, 24, d()); F.daisy(this, x, z, y, lerp(3, 4.4, d()), { n: 13, rows: 2, fat: .15, col: [.30, .38, .80], tip: [.46, .54, .94], eye: [.36, .24, .52], up: .5, curl: -.3 }); }); // cornflowers
    this.sow(lt ? 16 : 26, 2, 1.6, (x, z) => { for (let i = 0; i < 4; i++) F.lavender(this, x + (d() - .5) * 5, z + (d() - .5) * 5, lerp(12, 20, d())); }); this.sow(lt ? 14 : 24, 2, 1.6, (x, z) => F.daisy(this, x, z, lerp(7, 14, d()), lerp(1.8, 2.8, d()), { n: 5, rows: 1, fat: .52, col: [.96, .76, .16], tip: [.99, .86, .26], up: .7, curl: -.5, eye: [.86, .62, .14] })); // buttercups
    this.sow(9, 2, 4.5, (x, z) => F.clock(this, x, z, lerp(15, 24, d()), lerp(3.4, 4.6, d()))); this.sow(40, 2, 1, (x, z) => F.clover(this, x, z, { n: 6, spread: 5, s: 1.2 })); yield .64;
    this.sow(12, 2, 7, (x, z) => F.stone(this, x, z, lerp(2.2, 6.5, d() ** 1.5), { moss: .5, col: pick(d, [[.74, .70, .62], [.68, .66, .66]]) }));
    { const c = this.along(2, 60, -30); let y = this.y(c.x, c.z); for (const [s, f] of [[7.5, .42], [5.6, .40], [4.2, .46], [2.7, .5], [1.6, .6]]) { F.stone(this, c.x + (d() - .5) * s * .25, c.z + (d() - .5) * s * .25, s, { y: y - s * f * .2, sink: .9, flat: s * f / s, moss: .4 }); y += s * f * 1.45; } this.taken.push([c.x, c.z, 9]); } // stones that someone has stacked
  }

  // ---------------------------------------------------------------- pond and banks
  pond() {
    const d = this.r, solid = this.solid, pads = this.pads = [];
    for (let k = 0; k < 400 && pads.length < 17; k++) { const a = d() * TAU, q = Math.sqrt(d()) * 40, x = Math.cos(a) * q, z = Math.sin(a) * q, R = lerp(2.6, 5.6, d()); if (this.y(x, z) > -1.3 || pads.some(p => Math.hypot(x - p.x, z - p.z) < p.R + R - .4) || Math.hypot(x + 28, z - 3) < 11) continue; pads.push({ x, z, R });
      const m = this.at(x, z), f = m.solid.mark, y0 = d() * TAU, g = jitter(d, pick(d, [[.30, .50, .26], [.38, .56, .28], [.26, .44, .30]]), .1, .03); m.solid.surf(40, 7, (u, v) => { const t = lerp(.16, TAU - .16, u) + y0, r = R * v * (1 + .03 * Math.sin(t * 5)); return V(x + Math.sin(t) * r, .16 + .30 * smooth(.86, 1, v) + .03 * Math.sin(t * 9) * v, z + Math.cos(t) * r); }, (u, v) => mixc(mixc(g, [.72, .78, .44], .3 * (1 - v)), [.62, .36, .32], .55 * smooth(.88, 1, v)), { kind: 2, flip: true, uv: (u, v) => [v * 2, u * 5] }); m.solid.strokes(m.big, f, { r: d, dens: .8, size: [.5, 1.6], tints: [[.60, .70, .36], [.22, .40, .30]], tint: .35 }); solid.push({ c: V(x, -.2, z), s: [R, .55, R], top: true, pad: true });
      if (pads.length % 4 === 1) { const p = V(x + R * .3, .25, z + R * .2); for (let r = 0; r < 4; r++) for (let i = 0; i < 9 - r; i++) { const t = (i + r * .5) / (9 - r) * TAU, c = mixc([.97, .92, .92], [.94, .62, .70], .25 + r * .12); m.leaf.add(p.clone().add(V(0, r * .16, 0)), dir(t).add(V(0, .22 + r * .55, 0)).normalize(), dir(t).negate().add(V(0, 1, 0)).normalize(), R * lerp(.62, .36, r / 3), R * .15, mixc(c, [.94, .60, .70], .4), c, { shape: 0, curl: -.3, cup: .35, seed: d() }); } m.solid.ball(p.clone().add(V(0, .7, 0)), [.45, .35, .45], [.95, .74, .22], { glow: .1 }); } }
    // reeds and flags along the water
    for (let i = 0, n = 0; i < 6000 && n < (this.lite ? 230 : 380); i++) { const x = (d() - .5) * 130, z = (d() - .5) * 130, y = this.y(x, z); if (y < -1.1 || y > 1.0 || noise2(x * .07 + 40, z * .07 + 40) < .52) continue; if (LANDS.some(l => Math.abs(x * l.front.z - z * l.front.x) < 10 && x * l.at[0] + z * l.at[1] > 0) || Math.hypot(x + 44, z - 5) < 12) continue; n++; const c = jitter(d, [.34, .50, .24], .14, .04); this.at(x, z).grass.add(x, Math.max(y, -.6), z, c, d() * 6.3, lerp(13, 24, d()), .10 + .25 * d(), lerp(.30, .52, d()), d()); }
    // stones by the fall, in the shallows and along the stream
    for (const [x, z, s] of [[-51, 15.5, 5.5], [-54, -5.5, 6], [-45, 13.5, 3.4], [-45, -4, 3], [-58, 16, 4.5], [-60, -6, 4], [-42, 9.5, 1.8], [-40, 1, 1.6]]) F.stone(this, x, z, s, { moss: .9, col: [.66, .63, .59] });
    for (const q of [UP, DOWN]) for (let i = 14; i < q.length - 8; i += 5 + Math.floor(d() * 7)) { const p = q[i], s = d() < .5 ? -1 : 1, o = p.w * lerp(.80, 1.5, d()) * s, x = p.x - p.tz * o, z = p.z + p.tx * o; if (Math.hypot(x, z) < 40 || Math.hypot(x, z) > 270) continue; F.stone(this, x, z, lerp(1, 3.4, d() ** 1.6), { moss: .7 }); if (d() < .6) for (let k = 0; k < 7; k++) { const X = x + (d() - .5) * 7, Z = z + (d() - .5) * 7; if (this.y(X, Z) < p.y - .8) continue; this.at(X, Z).grass.add(X, this.y(X, Z) - .2, Z, jitter(d, [.36, .52, .24], .14, .04), d() * 6.3, lerp(8, 17, d()), .1 + .4 * d(), lerp(.25, .42, d()), d()); } }
    for (const [i, o] of [[70, -.5], [74, .15], [79, .55], [130, -.4], [135, .3]]) { const p = DOWN[i]; F.stone(this, p.x - p.tz * o * p.w, p.z + p.tx * o * p.w, 1.9, { y: p.y - .5, flat: .7, sink: 0, moss: .5 }); }
  }

  // ---------------------------------------------------------------- grass, moss and the brushwork of the ground itself
  *carpet() {
    const spare = cell(), d = this.r, lt = this.lite ? .55 : 1, R = 262, area = Math.PI * R * R, tall = [[[.30, .44, .18], [.38, .50, .22], [.24, .38, .20]], [[.24, .42, .34], [.32, .44, .30], [.34, .36, .44]], [[.40, .56, .20], [.50, .62, .24], [.32, .50, .22], [.58, .60, .28]]], short = [[[.30, .42, .16], [.42, .50, .20], [.26, .36, .16]], [[.22, .40, .32], [.30, .48, .32], [.24, .34, .38]], [[.42, .58, .22], [.52, .64, .26], [.36, .52, .20]]];
    const dry = (x, z) => { const y = this.y(x, z); if (y < .55) return false; for (const q of [UP, DOWN]) { const [p, e] = q.near(x, z); if (e < p.w * 1.02) return false; } return true; }, plot = (x, z) => LANDS.some(l => { const dx = x - l.at[0], dz = z - l.at[1], f = dx * l.front.x + dz * l.front.z, s = Math.abs(dx * l.front.z - dz * l.front.x); const e = 3 * Math.sin(f * .31 + s * .17); return f > -11 && f < 40 + e && s < 18 + e || f >= 40 && f < 80 && s < 5 + (f - 22) * .06; });
    for (let i = 0, n = Math.floor(area * .20 * lt); i < n; i++) { if (i % 6000 === 0) yield .70 + .07 * i / n; const a = d() * TAU, q = Math.sqrt(d()) * R, x = Math.cos(a) * q, z = Math.sin(a) * q, w = weigh(x, z), clump = noise2(x * .055 + 90, z * .055 + 90), p = (w[0] * .30 + w[1] * .13 + w[2] * 1.3) * smooth(.22, .66, clump) + smooth(200, 236, q) * .5; if (d() > p || plot(x, z) || !dry(x, z)) continue; const l = w.indexOf(Math.max(...w)), h = (lerp(6, 12, d()) * w[0] + lerp(4, 9, d()) * w[1] + lerp(8, 19, d()) * w[2]) * lerp(.75, 1.2, clump) * (1 + .5 * smooth(195, 240, q)); (kept(x, z, 1.2) ? spare : this.at(x, z)).grass.add(x, this.y(x, z) - .25, z, jitter(d, pick(d, tall[l]), .16, .04), d() * 6.3, h, .12 + .62 * d(), lerp(.20, .44, d()) * (.7 + h * .025), d()); }
    for (let i = 0, n = Math.floor(area * .62 * lt); i < n; i++) { if (i % 9000 === 0) yield .77 + .08 * i / n; const a = d() * TAU, q = Math.sqrt(d()) * 246, x = Math.cos(a) * q, z = Math.sin(a) * q; if (noise2(x * .11 + 10, z * .11 + 10) < .34 || !dry(x, z)) continue; const w = weigh(x, z), l = w.indexOf(Math.max(...w)), pl = plot(x, z); if (l === 0 && d() < .35 || pl && d() < .4) continue; (kept(x, z, .1, .3) ? spare : this.at(x, z)).sward.add(x, this.y(x, z) - .1, z, jitter(d, pick(d, short[l]), .18, .05), d() * 6.3, lerp(.7, 2.6, d() ** 1.6) * (pl ? .5 : 1) * (l === 1 ? .7 : 1), .15 + .7 * d(), lerp(.07, .17, d()), d()); }
    const gc = [[[.40, .31, .17], [.44, .47, .19], [.58, .40, .20], [.32, .37, .16], [.50, .30, .16]], [[.26, .40, .32], [.22, .30, .34], [.40, .36, .46], [.34, .46, .32]], [[.42, .52, .20], [.56, .60, .26], [.66, .60, .32], [.36, .46, .20]]], shore = [[.62, .55, .38], [.72, .64, .46], [.52, .48, .36], [.56, .56, .54]];
    for (let i = 0, n = Math.floor(area * .27 * lt); i < n; i++) { if (i % 9000 === 0) yield .85 + .05 * i / n; const a = d() * TAU, q = Math.sqrt(d()) * 250, x = Math.cos(a) * q, z = Math.sin(a) * q, y = this.y(x, z); if (y < -1.6) continue; const w = weigh(x, z), k = d(), l = k < w[0] ? 0 : k < w[0] + w[1] ? 1 : 2, c = dry(x, z) ? pick(d, gc[l]) : pick(d, shore), s = lerp(1.2, 3.6, d() ** 1.5), nn = this.n(x, z); this.at(x, z).dab.add(V(x, y, z), nn, dir(d() * 6.3).cross(nn).normalize(), s, s * lerp(.26, .5, d()), jitter(d, c, .15, .04), { brush: d() < .9 ? 0 : 1, seed: d() }); }
    for (let i = 0; i < 700 * lt; i++) { const a = d() * TAU, q = 30 + d() * 34, x = Math.cos(a) * q, z = Math.sin(a) * q, y = this.y(x, z); if (y < -1.5 || y > 1.6) continue; const s = lerp(.25, 1.0, d() ** 2), c = this.at(x, z); c.solid.ball(V(x, y + s * .1, z), [s * 1.2, s * .7, s], jitter(d, pick(d, [[.70, .66, .58], [.56, .57, .60], [.78, .72, .62], [.62, .50, .44]]), .1, .02), { nu: 8, nv: 5, rough: .2, seed: i }); } // pebbles
  }

  finish(c) {
    const cast = { solid: S.solidShadowMat, leaf: S.leafShadowMat, crown: S.leafShadowMat, grass: S.grassShadowMat }, far = { solid: 900, big: 260, leafy: 150, leaf: 240, crown: 900, fallen: 100, grass: this.m.grass.uniforms.uFarD.value, sward: this.m.sward.uniforms.uFarD.value, dab: this.m.dab.uniforms.uFarD.value }; this.sm ||= Object.fromEntries(Object.entries(cast).map(([k, f]) => [k, f()]));
    for (const k in this.m) { const b = c[k]; if (!(k === 'solid' ? b.i.length : b.d.length)) continue; const g = b.geometry(); if (k === 'solid') g.computeBoundingSphere(); const m = new THREE.Mesh(g, this.m[k]); m.userData.far = far[k]; m.matrixAutoUpdate = false; this.scene.add(m); (this.meshes ||= []).push(m); if (cast[k] && !(k === 'grass' && this.lite)) { const s = new THREE.Mesh(g, this.sm[k]); this.shadow.add(s); } c[k] = null; }
  }
  // leave out what is too far off to be painted
  cull(eye) { for (const m of this.meshes) { const s = m.geometry.boundingSphere; m.visible = Math.hypot(s.center.x - eye.x, s.center.z - eye.z) - s.radius < m.userData.far; } }
  dust(n) { const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = this.r(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; const m = new THREE.Mesh(g, S.moteMat()); m.frustumCulled = false; m.renderOrder = 6; return m; }
  beams() {
    const d = this.r, p = [], b = []; this.sow(24, 0, 0, (x, z) => { p.push(x, this.y(x, z) - 3, z, lerp(5, 13, d())); b.push(lerp(110, 150, d()), d()); }, { R: 95 }); this.sow(7, 1, 0, (x, z) => { p.push(x, this.y(x, z) - 3, z, lerp(5, 11, d())); b.push(120, d()); }, { R: 80 });
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(p), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(b), 2)); g.instanceCount = b.length / 2; const m = this.beam = new THREE.Mesh(g, S.beamMat()); m.frustumCulled = false; m.renderOrder = 5; return m;
  }

  // ---------------------------------------------------------------- what she can bump into, or land on
  hash() { this.grid = new Map(); for (const s of this.solid) this.file(s); }
  file(s) { const c = s.c || s.log || s, r = s.log ? s.len + s.R : s.r ? s.big : Math.max(...s.s) + 1; s.cells = []; for (let i = Math.floor((c.x - r) / 20); i <= Math.floor((c.x + r) / 20); i++) for (let j = Math.floor((c.z - r) / 20); j <= Math.floor((c.z + r) / 20); j++) { const k = i * 1000 + j; (this.grid.get(k) || this.grid.set(k, []).get(k)).push(s); s.cells.push(k); } }
  unfile(s) { for (const k of s.cells || []) { const a = this.grid.get(k), i = a.indexOf(s); if (i >= 0) a.splice(i, 1); } }
  around(p) { return this.grid.get(Math.floor(p.x / 20) * 1000 + Math.floor(p.z / 20)) || []; }
  // the same for something r wide, which may reach into the next squares
  about(p, r) { const a = Math.floor((p.x - r) / 20), b = Math.floor((p.x + r) / 20), c = Math.floor((p.z - r) / 20), d = Math.floor((p.z + r) / 20); if (a === b && c === d) return this.around(p); const all = new Set(); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (const s of this.grid.get(i * 1000 + j) || []) all.add(s); return all; }
  // push p out of whatever it is in; returns the surface it rests against
  collide(p, rad, vy = 0, riding = null) { // riding: on whose back she is. It finds the way, so nothing else can push her off, and she keeps hold
    let hit = null, who = null; const touch = (n, s) => { who ||= s.who; if (!hit || n.y > hit.n.y) hit = { n, s }; };
    for (const s of this.alive.length ? this.around(p).concat(this.alive) : this.around(p)) {
      if (riding && s.who !== riding) continue;
      if (s.log) { const q = p.clone().sub(s.log), a = q.dot(s.ax); if (Math.abs(a) > s.len + rad) continue; q.addScaledVector(s.ax, -a); const d = q.length(), mid = (s.r + s.R) / 2; if (d < s.r - rad || d > s.R + rad) continue; q.normalize(); if (d > mid) { p.addScaledVector(q, s.R + rad - d); touch(q.clone(), s); } else { p.addScaledVector(q, s.r - rad - d); touch(q.clone().negate(), s); } }
      else if (s.r) { if (p.y < s.y0 || p.y > s.y1) continue; const o = s.off ? s.off(p) : 0, dx = p.x - s.x - (o ? Math.sin(s.ta) * o : 0), dz = p.z - s.z - (o ? Math.cos(s.ta) * o : 0), d = Math.hypot(dx, dz), R = s.r(p) + rad; if (d > R || d < 1e-4) continue; p.x += dx / d * (R - d); p.z += dz / d * (R - d); touch(V(dx / d, 0, dz / d), s); }
      else {
        const q = p.clone().sub(s.c); if (s.R) q.applyMatrix4(s.R); const a = s.s[0] + rad, b = s.s[1] + rad * .9, c = s.s[2] + rad, e = V(q.x / a, q.y / b, q.z / c), l = e.length(); if (l >= (riding ? 1.05 : 1) || l < 1e-4) continue;
        if (s.half && q.y < 0) { if (q.y > -rad) { p.y = s.c.y - rad; touch(V(0, -1, 0), s); } continue; }
        if (s.top) { if (vy > .6 || q.y < b * .15) continue; p.y = s.c.y + b * Math.sqrt(Math.max(0, 1 - e.x * e.x - e.z * e.z)); touch(V(0, 1, 0), s); continue; }
        const g = V(e.x / a, e.y / b, e.z / c), k = (1 - l) * l / g.lengthSq(), n = g.clone().normalize(), mv = g.multiplyScalar(k); if (s.R) { const back = s.R.clone().invert(); mv.transformDirection ? mv.applyMatrix4(back) : 0; n.applyMatrix4(back); } if (s.who && n.y > (riding ? .1 : .60) && vy <= .6) { p.y = s.c.y + b * Math.sqrt(Math.max(0, 1 - e.x * e.x - e.z * e.z)); touch(V(0, 1, 0), s); continue; } /* sitting on an animal's back */ if (l >= 1) continue; p.add(mv); touch(n, s);
      }
    }
    const w = this.water(p.x, p.z), g = Math.max(this.y(p.x, p.z), w ?? -99); if (p.y < g + rad * .9) { p.y = g + rad * .9; touch(w != null && w >= g - .01 ? V(0, 1, 0) : this.n(p.x, p.z), { ground: true, water: w != null && w >= g - .01 }); }
    if (hit) hit.who = who; return hit;
  }
}
