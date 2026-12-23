// What grows here: trees, toadstools, flowers, ferns, stones. Each takes the place it is planted in (W) and draws from its dice.
import * as THREE from 'three';
import { V, rng, clamp, lerp, smooth, hex, mixc, pick, jitter, noise3 } from './util.js';
import { dir, at, facing, standing } from './mesh.js';

const TAU = Math.PI * 2, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const near = (a, b) => Math.abs(wrap(a - b));

// ---------------------------------------------------------------- trees
export function trunkShape({ r, h, seed, n = 5 + seed % 3, ph = seed * 1.7, front }) {
  return (y, a) => {
    const lobe = Math.pow(.5 + .5 * Math.cos(n * a + ph), 1.5), flare = Math.exp(-Math.max(0, y) / (r * .60)), face = front == null ? 1 : 1 - Math.exp(-((near(a, front) / .42) ** 2));
    return r * (1 - .32 * clamp(y / h)) * (1 + flare * (.10 + .80 * lobe) * lerp(.12, 1, face) + .035 * face * Math.sin(a * 13 + 2.4 * Math.sin(y * .06 + seed) + ph) + .05 * face * Math.sin(a * 5 + y * .05 + seed));
  };
}
export function tree(W, x, z, o) {
  const { r: d } = W, yaw = o.yaw || 0, h = o.h || 150, R = trunkShape({ ...o, h }), y0 = W.y(x, z) - 1.5, c = W.at(x, z), m = c.solid, from = m.mark, n = o.n ?? 5 + o.seed % 3, ph = o.ph ?? o.seed * 1.7, M = at(x, y0, z, yaw), bark = o.bark || [.45, .34, .27], far = o.far;
  m.surf(far ? 26 : 84, far ? 14 : 44, (u, v) => { const y = h * v ** 1.9, a = u * TAU, k = R(y - 1.5, a); return V(Math.sin(a) * k + Math.sin(y * .02 + o.seed) * y * .03, y, Math.cos(a) * k + Math.cos(y * .017 + o.seed) * y * .02); }, (u, v, p) => mixc(bark, o.bark2 || [.56, .45, .36], .5 + .5 * Math.sin(u * 19 + v * 8)), { kind: 1, M, uv: (u, v) => [h * v ** 1.9, u * (o.turns || 2)], glow: (_, p, nn) => -smooth(26, 2, p.y - y0) * (.30 + .5 * smooth(-.1, .5, nn.y)) * (o.moss ?? 1) });
  W.solid.push({ x, z, r: q => { const a = Math.atan2(q.x - x, q.z - z) - yaw; return R(q.y - y0 - 1.5, a); }, y0: -20, y1: h, big: o.r * 2.1 });
  if (!far) {
    for (let k = 0; k < n; k++) {
      const a = (TAU * k - ph) / n; if (o.front != null && near(a, o.front) < .5) continue; let p = dir(a + yaw).multiplyScalar(o.r * 1.12).add(V(x, 0, z)), t = a + yaw; const pts = [], len = 4 + Math.floor(d() * 3), rr = o.r * lerp(.20, .30, d());
      for (let i = 0; i <= len; i++) { const f = i / len, rad = rr * (1 - .86 * f); pts.push(V(p.x, W.y(p.x, p.z) + rad * lerp(1.1, .25, f), p.z)); if (i && i < len) W.solid.push({ c: V(p.x, W.y(p.x, p.z) + rad * .2, p.z), s: [rad * 1.15, rad * 1.15, rad * 1.15] }); t += (d() - .5) * .75; p = p.clone().add(dir(t).multiplyScalar(o.r * lerp(.40, .28, f))); }
      m.tube(pts, (v, a2) => rr * (1 - .86 * v) * (1 + .10 * Math.sin(a2 * 3 + v * 9)), bark, { nu: 12, nv: 26, kind: 1, turns: 1, glow: (_, p2, nn) => -smooth(.1, .8, nn.y) * .8 });
    }
    m.strokes(c.big, from, { r: d, dens: .085, size: [2.2, 5.5], along: 'up', loose: .5, tints: [[.62, .52, .44], [.36, .36, .52], [.30, .20, .20], [.52, .56, .28]], tint: .5, when: p => p.y < 72 });
  }
  // the crown, far overhead
  const green = o.green || [[.26, .42, .16], [.38, .52, .18], [.20, .34, .17], [.52, .58, .22]], clumps = far ? 9 : 15;
  for (let k = 0; k < clumps; k++) {
    const a = d() * TAU, low = !far && k < 3, y = low ? lerp(38, 56, d()) : lerp(70, 128, d()), q = low ? lerp(20, 34, d()) : lerp(12, 48, d()), e = dir(a).multiplyScalar(q).add(V(x, y0 + y, z)), g = pick(d, green);
    if (o.front != null && low && near(a, yaw) < 1.1) continue;
    if (!far) m.tube([V(x, y0 + y - q * .5, z).add(dir(a).multiplyScalar(o.r * .4)), dir(a).multiplyScalar(q * .55).add(V(x, y0 + y - q * .08, z)), e], v => lerp(o.r * .16, .5, v), bark, { nu: 7, nv: 8, kind: 1, turns: 1 });
    for (let i = 0, N = far ? 16 : low ? 26 : 32; i < N; i++) { const s = far ? 1.9 : 1, p = e.clone().add(V((d() - .5) * 30, (d() - .45) * 13, (d() - .5) * 30).multiplyScalar(low ? .55 : 1)), dd = dir(d() * TAU).add(V(0, -.35 - .4 * d(), 0)).normalize(), nn = V((d() - .5) * .9, 1, (d() - .5) * .9).normalize(), cc = jitter(d, g, .2, .05); W.at(p.x, p.z).crown.add(p, dd, nn, lerp(5.5, 9, d()) * s, lerp(1.9, 3.1, d()) * s, cc, mixc(cc, [.70, .74, .30], .35), { curl: .3 + d() * .4, shape: 3, seed: d(), h: 14 }); }
  }
}

// ---------------------------------------------------------------- toadstools
export const CAPS = { // [radius, height] from the rim over the top, in units of the cap's own radius
  round: { pts: [[.93, -.10], [1, .01], [.985, .16], [.90, .38], [.72, .58], [.48, .71], [.24, .77], [0, .79]], under: .10 },
  bell: { pts: [[.92, -.07], [1, 0], [.93, .20], [.81, .50], [.67, .84], [.50, 1.12], [.28, 1.31], [0, 1.37]], under: .34 },
  wide: { pts: [[.95, -.06], [1, 0], [.93, .10], [.74, .20], [.50, .29], [.28, .39], [.12, .46], [0, .47]], under: .08 },
  hat: { pts: [[.94, -.05], [1, .01], [.85, .11], [.62, .27], [.45, .58], [.31, 1.0], [.16, 1.44], [0, 1.72]], under: .13, lean: .26 },
  button: { pts: [[.80, -.28], [.95, -.13], [1, .10], [.95, .40], [.78, .66], [.52, .83], [.26, .91], [0, .93]], under: .1 },
};
const along = (pts, v) => { const n = pts.length - 1, x = clamp(v) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i, g = k => pts[clamp(i + k, 0, n)], s = k => .5 * (2 * g(0)[k] + (g(1)[k] - g(-1)[k]) * t + (2 * g(-1)[k] - 5 * g(0)[k] + 4 * g(1)[k] - g(2)[k]) * t * t + (3 * g(0)[k] - g(-1)[k] - 3 * g(1)[k] + g(2)[k]) * t * t * t); return [Math.max(0, s(0)), s(1)]; };
export function capPoint(shape, R, seed = 0) {
  const C = CAPS[shape]; return (a, v) => { const [r, y] = along(C.pts, v), rim = smooth(.45, 0, v), q = R * r * (1 + .025 * Math.sin(a * 3 + seed)), l = (C.lean || 0) * Math.max(0, y) ** 2; return V(Math.sin(a) * q + l * R * .5, R * (y + rim * .035 * Math.sin(a * 4 + seed * 2)), Math.cos(a) * q); };
}
// the cap alone, sitting with its rim at y = 0 of M
export function cap(m, st, o) {
  const { R, shape = 'round', col, M, seed = 1, spots = 'dots', r = rng(seed * 77 + 5), stem = R * .3, glow = 0, k = 1 } = o, P = capPoint(shape, R, seed), edge = o.edge || mixc(col, [1, .86, .66], .22), deep = mixc(col, [.35, .10, .22], .30), from = m.mark;
  m.surf(o.nu || 40, o.nv || 18, (u, v) => P(u * TAU, v), (u, v) => v < .16 ? mixc(edge, col, smooth(0, .16, v)) : mixc(col, deep, .5 * smooth(.5, 1, v)), { kind: 2, M, uv: (u, v) => [v, u * 6], glow });
  if (o.st !== false && st) { const w = o.sway; m.strokes(st, from, { r, dens: 26 / (R * R), size: [R * .10, R * .26], along: 'up', loose: .7, jit: .13, tints: [edge, deep], tint: .4 }); }
  const under = CAPS[shape].under * R, pale = o.gill || [.93, .87, .76];
  m.surf(o.nu || 40, 5, (u, v) => { const a = u * TAU, p = P(a, 0), rr = Math.hypot(p.x, p.z), q = lerp(rr, stem, v), y = lerp(p.y, under, Math.sin(v * 1.57)); return V(Math.sin(a) * q, y, Math.cos(a) * q); }, (u, v) => mixc(pale, mixc(pale, [.55, .42, .44], .5), v * .8), { kind: 5, M, flip: true, uv: (u, v) => [v, u * Math.round(38 + R)], glow: glow * 1.2 });
  const dot = (a, v, s, c2, flat = .30) => { const p = P(a, v), e = .02, du = P(a + e, v).sub(p), dv = P(a, clamp(v + e)).sub(p), n = du.cross(dv).normalize(); if (n.y < -.2) n.negate(); m.ball(V(), [s * lerp(.86, 1.14, r()), s * flat, s * lerp(.86, 1.14, r())], c2, { nu: 10, nv: 6, M: (M ? M.clone() : new THREE.Matrix4()).multiply(standing(p, n, 1, r() * 6)), glow }); };
  const cream = o.cream || [.98, .94, .85];
  if (spots === 'dots') { const N = o.n || 26; for (let i = 0; i < N; i++) { const v = lerp(.20, .97, Math.sqrt((i + .5) / N)), a = i * 2.39996 + (r() - .5) * .5; dot(a, 1 - v * .86 + .02, R * lerp(.055, .105, r()) * lerp(1.1, .8, v), cream); } }
  else if (spots === 'big') for (let i = 0; i < 9; i++) dot(i < 1 ? 0 : i * 2.39996, i < 1 ? .97 : lerp(.32, .72, (i % 3) / 2), R * lerp(.15, .20, r()), cream, .18);
  else if (spots === 'rings') for (const v of [.24, .46, .68, .86]) m.surf(40, 3, (u, w) => { const p = P(u * TAU, v + w * .07 + .012 * Math.sin(u * TAU * 5 + v * 9)), n = V(p.x, R * .45, p.z).normalize(); return p.addScaledVector(n, R * .022 * Math.sin(w * Math.PI) + R * .004); }, cream, { kind: 2, M, glow });
  else if (spots === 'scales') for (let i = 0; i < 60; i++) { const v = lerp(.12, .97, 1 - Math.sqrt((i + .5) / 60)); dot(i * 2.39996, v, R * .075, mixc(col, [.32, .18, .12], .55), .22); }
  else if (spots === 'stars') for (let i = 0; i < 15; i++) { const v = lerp(.24, .9, 1 - Math.sqrt((i + .5) / 15)), a = i * 2.39996, p = P(a, v), n = P(a + .02, v).sub(p).cross(P(a, v + .02).sub(p)).normalize(); const F = (M ? M.clone() : new THREE.Matrix4()).multiply(standing(p.addScaledVector(n, R * .012), n, R * .10, r() * 6)); m.surf(20, 2, (u, w) => { const an = u * TAU, q = w * (.62 + .38 * Math.cos(an * 5)) * 1.1; return V(Math.sin(an) * q, .20 * (1 - w), Math.cos(an) * q); }, cream, { kind: 0, M: F, glow }); }
}
export function toadstool(W, x, z, o) {
  const { r: d } = W, y0 = W.y(x, z) - .4, h = o.h, R = o.R, sr = o.sr || R * .22, c = W.at(x, z), m = c.solid, from = m.mark, tilt = (o.tilt ?? .12), ta = d() * TAU, top = V(x + Math.sin(ta) * tilt * h, y0 + h, z + Math.cos(ta) * tilt * h), stem = o.stem || [.92, .86, .76], gl = o.glow || 0;
  m.tube([V(x, y0, z), V(lerp(x, top.x, .22), y0 + h * .36, lerp(z, top.z, .22)), V(lerp(x, top.x, .62), y0 + h * .72, lerp(z, top.z, .62)), top.clone().add(V(0, R * CAPS[o.shape || 'round'].under, 0))], (v, a) => sr * lerp(1.45, .82, Math.sqrt(v)) * (1 + .05 * Math.sin(a * 4 + v * 5)), (u, v) => mixc(mixc(stem, [.52, .46, .48], .45), stem, smooth(0, .4, v)), { nu: 14, nv: 14, kind: 3, turns: 1, uv: (u, v) => [v * h * .4, u * .4], glow: gl * .4 || ((_, p) => -smooth(5, 0, p.y - y0) * .8) });
  if (o.ring) m.lathe([[sr * .9, .3], [sr * 1.5, .1], [sr * 1.9, -R * .10]], stem, { nu: 22, nv: 4, M: at(lerp(x, top.x, .74), y0 + h * .80, lerp(z, top.z, .74)), wob: a => [0, .12 * Math.sin(a * 6)] });
  if (R > 3) m.strokes(c.big, from, { r: d, dens: .22, size: [.6, 1.9], along: 'up', loose: .4, tints: [[.80, .70, .62], [.62, .62, .74]] });
  const lean = new THREE.Matrix4().makeRotationAxis(V(Math.cos(ta), 0, -Math.sin(ta)), tilt * .9);
  cap(m, R > 2.2 ? c.big : null, { ...o, M: new THREE.Matrix4().makeTranslation(top.x, top.y, top.z).multiply(lean), seed: d() * 50, r: d, stem: sr * .85, nu: R > 5 ? 44 : 26, nv: R > 5 ? 20 : 12 });
  const H = CAPS[o.shape || 'round'].pts.at(-1)[1] * R; W.solid.push({ c: top.clone().add(V(0, -.1 * R, 0)), s: [R, H + .1 * R, R], half: true }); if (sr > .5) W.solid.push({ x, z, r: q => sr * 1.25, off: q => tilt * clamp((q.y - y0) / h) * h, ta, y0: y0 - 5, y1: y0 + h, big: sr * 1.5 + tilt * h });
}

// ---------------------------------------------------------------- flowers
const stalk = (W, x, z, h, rad, col, lean = .10) => { const { r: d } = W, y0 = W.y(x, z) - .3, a = d() * TAU, top = V(x + Math.sin(a) * lean * h, y0 + h, z + Math.cos(a) * lean * h), c = W.at(x, z), mid = V(lerp(x, top.x, .35) + (d() - .5) * h * .05, y0 + h * .55, lerp(z, top.z, .35) + (d() - .5) * h * .05); c.solid.tube([V(x, y0, z), mid, top], v => rad * lerp(1.15, .72, v), (u, v) => mixc(mixc(col, [.22, .28, .16], .5), col, v), { nu: 7, nv: 12, kind: 7, uv: (u, v) => [v * h, u] }); return { top, y0, a, c, mid }; };
const sprig = (W, s, h, n, len, col) => { const { r: d } = W; for (let i = 0; i < n; i++) { const t = lerp(.08, .6, (i + d() * .5) / n), a = d() * TAU, p = V().lerpVectors(V(s.mid.x * 2 - s.top.x, s.y0, s.mid.z * 2 - s.top.z), s.mid, clamp(t * 1.8)); p.y = s.y0 + t * h; p.x = lerp(s.mid.x, p.x, .3); p.z = lerp(s.mid.z, p.z, .3); const cc = jitter(d, col, .15, .04); s.c.leaf.add(p, dir(a).add(V(0, .8, 0)).normalize(), dir(a).multiplyScalar(-.8).add(V(0, 1, 0)).normalize(), len * lerp(.7, 1.2, d()), len * .17, cc, mixc(cc, [.70, .74, .34], .3), { curl: -.7, h: t * h, seed: d() }); } };
export function daisy(W, x, z, h, R, o = {}) {
  const { r: d } = W, s = stalk(W, x, z, h, R * .055 + .10, [.42, .54, .22], o.lean ?? .10), n = V(Math.sin(s.a) * .35, 1, Math.cos(s.a) * .35).normalize(), F = standing(s.top, n), N = o.n || 19, c0 = o.col || [.97, .95, .90], c1 = o.tip || [.99, .97, .94];
  for (let k = 0; k < (o.rows || 2); k++) for (let i = 0; i < N; i++) { const a = (i + k * .5 + (d() - .5) * .3) / N * TAU, e = dir(a).multiplyScalar(R * .20).applyMatrix4(F), D = dir(a).add(V(0, (o.up ?? .10) - k * .06 + (d() - .5) * .16, 0)).transformDirection(F); s.c.leaf.add(e, D, n, R * lerp(.80, .98, d()), R * (o.fat || .115), jitter(d, mixc(c0, [.80, .82, .62], .30), .05, .02), jitter(d, c1, .06, .03), { shape: 1, curl: (o.curl ?? -.22) - d() * .15, cup: .22, h: h, seed: d(), thru: .5 }); }
  const m = s.c.solid, f = m.mark; m.ball(V(0, R * .03, 0), [R * .27, R * .15, R * .27], o.eye || [.93, .70, .16], { M: F, nu: 16, nv: 8, kind: 7, uv: () => [h, 0], glow: .04 }); m.strokes(s.c.leafy, f, { r: d, dens: 22 / (R * R * .25), size: [R * .05, R * .09], brush: 2, tints: [[.99, .86, .34], [.70, .42, .08]], tint: .7, sway: s.y0 });
  sprig(W, s, h, 5, h * .28, [.36, .50, .20]); W.solid.push({ c: s.top.clone(), s: [R * .85, R * .16, R * .85], top: true, bob: true }); return s;
}
export function poppy(W, x, z, h, R, col = [.90, .30, .20]) {
  const { r: d } = W, s = stalk(W, x, z, h, .16, [.44, .52, .26], .13), n = V(Math.sin(s.a) * .5, 1, Math.cos(s.a) * .5).normalize(), F = standing(s.top, n), dark = mixc(col, [.22, .05, .10], .75);
  for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) { const a = (i / 4 + k / 8 + (d() - .5) * .04) * TAU, D = dir(a).add(V(0, 1.15 - k * .45, 0)).normalize().transformDirection(F), N2 = dir(a).multiplyScalar(-1.1).add(V(0, 1, 0)).normalize().transformDirection(F); s.c.leaf.add(s.top, D, N2, R * lerp(.95, 1.12, d()), R * .62, jitter(d, dark, .1, .02), jitter(d, col, .12, .05), { shape: 1, curl: -.55, cup: .42, h, seed: d(), thru: 1.0 }); }
  s.c.solid.ball(V(0, R * .20, 0), [R * .15, R * .20, R * .15], [.35, .40, .24], { M: F, kind: 7, uv: () => [h, 0], nu: 10, nv: 7 }); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, p = dir(a).multiplyScalar(R * .28).add(V(0, R * (.24 + .1 * d()), 0)).applyMatrix4(F); s.c.leafy.add(p, n, V(1, 0, 0), R * .10, R * .08, [.15, .08, .16], { brush: 2, bill: 1, h, seed: d() }); }
  sprig(W, s, h, 4, h * .24, [.40, .50, .26]); return s;
}
export function bells(W, x, z, h, col, o = {}) { // foxgloves and bluebells: bells hung down a stalk
  const { r: d } = W, s = stalk(W, x, z, h, o.rad || .22, [.42, .50, .26], .07), N = o.n || 18, m = s.c.solid, b = o.size || 1.5, lip = mixc(col, [1, .93, .92], .55);
  for (let i = 0; i < N; i++) { const t = lerp(o.from ?? .42, .99, i / (N - 1)), k = b * lerp(1, .32, smooth(.55, 1, t)), a = o.side ? s.a + (d() - .5) * 1.6 : i * 2.39996, p = V(lerp(s.mid.x, s.top.x, smooth(.5, 1, t)), s.y0 + t * h, lerp(s.mid.z, s.top.z, smooth(.5, 1, t))), out = dir(a), M = facing(p.clone().addScaledVector(out, k * .35), out.clone().add(V(0, 1.1 + .2 * d(), 0)).normalize().negate());
    m.surf(12, 7, (u, v) => { const q = u * TAU, r = k * (.16 + .34 * smooth(0, .45, v) + .20 * smooth(.7, 1, v) * (1 + .30 * Math.cos(q * 5))); return V(Math.sin(q) * r, Math.cos(q) * r, v * k * 1.55); }, (u, v) => mixc(mixc(col, [.55, .62, .40], .35 * (1 - v)), lip, smooth(.72, 1, v)), { kind: 7, M, uv: () => [t * h, u01(i)], glow: .03 }); }
  sprig(W, s, h, 6, h * .26, [.34, .46, .22]); return s;
}
const u01 = i => (i * .618) % 1;
export function lavender(W, x, z, h, col = [.52, .42, .74]) {
  const { r: d } = W, s = stalk(W, x, z, h, .11, [.50, .56, .40], .16); for (let i = 0; i < 44; i++) { const t = lerp(.62, 1.02, Math.sqrt(i / 44)), a = i * 2.39996, p = V(lerp(s.mid.x, s.top.x, smooth(.5, 1, t)), s.y0 + t * h, lerp(s.mid.z, s.top.z, smooth(.5, 1, t))), k = lerp(1.1, .5, smooth(.7, 1, t)), c = jitter(d, mixc(col, [.80, .70, .92], d() * .5), .15, .05); s.c.leaf.add(p, dir(a).add(V(0, .9, 0)).normalize(), dir(a).negate().add(V(0, .7, 0)).normalize(), k, k * .30, mixc(c, [.30, .22, .46], .45), c, { shape: 1, curl: -.4, h: t * h, seed: d() }); } sprig(W, s, h, 5, h * .3, [.50, .58, .42]);
}
export function clock(W, x, z, h, R) { // a dandelion gone to seed
  const { r: d } = W, s = stalk(W, x, z, h, .20, [.62, .58, .40], .06), p = s.top; s.c.solid.ball(p, R * .15, [.60, .50, .34], { kind: 7, uv: () => [h, 0], nu: 10, nv: 7 });
  for (let i = 0; i < 150; i++) { const y = 1 - 2 * (i + .5) / 150, a = i * 2.39996, q = Math.sqrt(1 - y * y), n = V(q * Math.cos(a), y, q * Math.sin(a)), t = V().crossVectors(n, V(0, 1, .01)).normalize(); s.c.leaf.add(p, n, t, R * .92, .022 * R, [.70, .62, .46], [.95, .94, .90], { shape: 2, curl: 0, cup: 0, h, seed: d(), thru: .3 }); s.c.leafy.add(p.clone().addScaledVector(n, R), n, t.applyAxisAngle(n, d() * 6), R * .30, R * .24, [.97, .96, .93], { brush: 1, h, seed: d() }); }
  for (let i = 0; i < 7; i++) { const a = d() * TAU, g = jitter(d, [.36, .50, .18], .15, .04); s.c.leaf.add(V(x, s.y0 + .3, z), dir(a).add(V(0, .5, 0)).normalize(), V(0, 1, 0), h * .42, h * .06, g, mixc(g, [.6, .66, .3], .3), { shape: 0, curl: -.8, seed: d(), h: 1 }); } W.clocks.push({ p: p.clone(), R, t: -99 }); return s;
}

// ---------------------------------------------------------------- the undergrowth
export function fern(W, x, z, h, o = {}) {
  const { r: d } = W, y0 = W.y(x, z), c = W.at(x, z), N = o.n || 7, g = o.col || pick(d, [[.36, .54, .22], [.44, .60, .24], [.32, .50, .28]]), a0 = d() * TAU;
  for (let k = 0; k < N; k++) {
    const a = a0 + k / N * TAU + (d() - .5) * .4, L = h * lerp(.8, 1.15, d()), f = dir(a), P = t => V(x, y0, z).addScaledVector(f, L * (.12 + .75 * t) * t).add(V(0, L * (1.05 * t - .62 * t * t * t), 0)), cc = jitter(d, g, .12, .04), side = V().crossVectors(V(0, 1, 0), f);
    c.solid.tube([0, .3, .6, .85, 1].map(P), v => lerp(.20, .04, v) * h / 16, mixc(cc, [.42, .32, .16], .45), { nu: 5, nv: 10, kind: 7, uv: (u, v) => [L * v * .4, 0] });
    for (let i = 0; i < 17; i++) { const t = lerp(.16, .99, i / 16), p = P(t), T = P(Math.min(1, t + .02)).sub(P(t - .02)).normalize(), nn = V().crossVectors(T, side).normalize(); if (nn.y < 0) nn.negate(); const len = L * .30 * Math.sin(Math.PI * clamp(.14 + t * .84)) ** .8 + .3; for (const s of [-1, 1]) c.leaf.add(p, side.clone().multiplyScalar(s).addScaledVector(T, .55).addScaledVector(nn, .10).normalize(), nn, len * lerp(.9, 1.1, d()), len * .17, jitter(d, mixc(cc, [.16, .26, .14], .25), .08, .02), mixc(cc, [.66, .72, .30], .30), { curl: -.35, h: L * t * .4, seed: d(), shape: 0 }); }
  }
}
export function curl(W, x, z, h, col = [.44, .54, .24]) { // a fern still rolled up
  const { r: d } = W, y0 = W.y(x, z) - .2, a = d() * TAU, f = dir(a), c = W.at(x, z), pts = [V(x, y0, z), V(x, y0 + h * .5, z).addScaledVector(f, -h * .05)], R = h * .20, cx = V(x, y0 + h * .92, z).addScaledVector(f, R * .9); for (let i = 0; i <= 15; i++) { const t = i / 15, an = Math.PI - t * 9.2, r = R * (1 - .84 * t); pts.push(cx.clone().addScaledVector(f, Math.cos(an) * r).add(V(0, Math.sin(an) * r, 0))); }
  c.solid.tube(pts, v => h * .040 * (1 - .72 * v), (u, v) => mixc(col, [.62, .44, .26], .5 * Math.abs(Math.sin(v * 40))), { nu: 8, nv: 70, kind: 7, uv: (u, v) => [h * Math.min(v * 2, .8), u] });
}
export function clover(W, x, z, o = {}) {
  const { r: d } = W, n = o.n || 5; for (let k = 0; k < n; k++) { const a = d() * TAU, q = Math.sqrt(d()) * (o.spread || 4), X = x + Math.sin(a) * q, Z = z + Math.cos(a) * q, h = lerp(2.2, 5.2, d()) * (o.s || 1), y = W.y(X, Z), p = V(X + (d() - .5), y + h, Z + (d() - .5)), c = W.at(X, Z), g = jitter(d, o.col || [.30, .48, .20], .16, .04), L = lerp(1.1, 1.9, d()) * (o.s || 1); c.solid.tube([V(X, y - .1, Z), p], .07, g, { nu: 4, nv: 3, kind: 7, uv: (u, v) => [v * h, 0] }); const b = d() * 6; for (let i = 0; i < 3; i++) { const e = dir(b + i * TAU / 3); c.leaf.add(p, e.clone().add(V(0, .16, 0)).normalize(), V(0, 1, 0), L, L * .52, mixc(g, [.72, .82, .56], .22), g, { shape: 1, curl: -.15, cup: .30, h, seed: d() }); } }
}
export function stone(W, x, z, s, o = {}) {
  const { r: d } = W, c = W.at(x, z), m = c.solid, from = m.mark, sx = s * lerp(.8, 1.25, d()), sy = s * (o.flat || lerp(.5, .85, d())), sz = s * lerp(.8, 1.25, d()), y = (o.y ?? W.y(x, z)) + sy * (o.sink ?? .15), sd = Math.floor(d() * 999), base = o.col || pick(d, [[.70, .67, .62], [.64, .63, .63], [.72, .66, .57], [.60, .58, .58]]), R = o.R || new THREE.Matrix4().makeRotationY(d() * 6);
  const pl = Array.from({ length: 13 }, (_, i) => { const Y = 1 - 2 * (i + .5) / 13, a = i * 2.39996 + d() * 1.1, q = Math.sqrt(1 - Y * Y); return [q * Math.cos(a), Y + (d() - .5) * .4, q * Math.sin(a), .72 + d() * .26]; }), form = v => { let e = 0; for (const p of pl) { const k = v.x * p[0] + v.y * p[1] + v.z * p[2]; if (k > .08) e += Math.exp(-13 * p[3] / k); } return -Math.log(e) / 13 * (1 + .10 * (noise3(v.x * 2.2 + 9, v.y * 2.2 + 9, v.z * 2.2 + 9, sd) - .5)); };
  const M = new THREE.Matrix4().makeTranslation(x, y, z).multiply(R), nu = clamp(Math.round(14 + s * 4), 16, 52);
  m.surf(nu, Math.round(nu * .6), (u, v) => { const a = u * TAU, h = Math.PI * v, q = Math.sin(h), e = V(Math.sin(a) * q, -Math.cos(h), Math.cos(a) * q), k = form(e); return V(e.x * k * sx, e.y * k * sy, e.z * k * sz); }, (u, v, p) => mixc(mixc(base, [.55, .55, .60], smooth(.44, .66, noise3(p.x * 2 / s + 30, p.y * 3 / s + 30, p.z * 2 / s + 30, 4)) * .7), [.84, .80, .74], smooth(.45, .25, noise3(p.x * 2 / s + 50, p.y * 2 / s + 30, p.z * 2 / s + 30, 8)) * .5), { M, glow: (_, p, n) => -(o.moss ?? .8) * smooth(.25, .9, n.y) });
  m.strokes(c.big, from, { r: d, dens: 15 / (s * s) + .10, size: [s * .12, s * .34], tints: [[.52, .55, .62], [.84, .78, .69], [.64, .55, .47], [.56, .58, .36]], tint: .45 }); if (!o.ghost) W.solid.push({ c: V(x, y, z), s: [sx * .94, sy * .94, sz * .94], R: R.clone().invert() }); return { x, y, z, sx, sy, sz };
}
export function litter(W, x, z, col, s = 1) { const { r: d } = W, p = V(x, W.y(x, z) + .12 + d() * .25, z), n = W.n(x, z).add(V((d() - .5) * .5, 0, (d() - .5) * .5)).normalize(), c = jitter(d, col, .18, .05), L = lerp(3.0, 5.6, d()) * s; W.at(x, z).fallen.add(p, dir(d() * TAU), n, L, L * .33, c, mixc(c, pick(d, [[.80, .56, .22], [.62, .30, .16], [.50, .36, .20]]), .5), { shape: 3, curl: lerp(-.1, .65, d()), cup: lerp(.05, .5, d()), seed: d(), thru: .7 }); }
export function acorn(m, M, s = 1, o = {}) { m.lathe([[0, 0], [.10, .03], [.34, .28], [.46, .70], [.44, 1.06]], (u, v) => mixc([.62, .42, .18], [.78, .60, .28], v), { M: M.clone().scale(V(s, s, s)), kind: 6, nu: 16 }); m.lathe([[.40, .98], [.56, 1.02], [.55, 1.22], [.36, 1.40], [.10, 1.47], [.05, 1.66], [0, 1.68]], [.48, .35, .22], { M: M.clone().scale(V(s, s, s)), kind: 8, nu: 18, uv: (u, v) => [v * 9, u * 14] }); }
