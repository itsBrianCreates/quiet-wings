// The fairy. About as tall as a clothes peg: petal dress, a daisy in her hair, four wings.
import * as THREE from 'three';
import { V, clamp, lerp, smooth, mixc } from './util.js';
import { Mesher, mats, standing, facing, at, dir } from './mesh.js';
import { wingMat } from './shaders.js';
import { cap } from './flora.js';

const TAU = Math.PI * 2;
export const LOOK = { skin: [.80, .56, .42], hair: [.30, .16, .11], dress: [.93, .42, .33], hem: [.99, .74, .56], leaf: [.42, .56, .24], shine: [.66, .38, .22], wings: [[.98, .93, .84], [.60, .84, .86], [.93, .72, .86]] };
export function wing(L, W, mat, bend = .22, nx = 10, ny = 20) {
  const p = [], u = [], ix = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const t = Math.sin(j / ny * Math.PI / 2), x = i / nx * 2 - 1, w = W * Math.pow(t, .62) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 4.5))) * 1.12 + .012; p.push(L * t, L * bend * t * t + x * w * (1 - .18 * x), -.10 * L * t * t + .03 * x * x); u.push(x, t); if (i < nx && j < ny) { const a = j * (nx + 1) + i; ix.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.renderOrder = 4; m.frustumCulled = false; return m;
}
const part = (f, pos, parent) => { const m = new Mesher(); f(m); const x = new THREE.Mesh(m.geometry(), mats().fairy); x.frustumCulled = false; const g = new THREE.Group(); g.add(x); if (pos) g.position.set(...pos); parent?.add(g); return g; };

// ---------------------------------------------------------------- what she can wear. Every fairy is dressed from the same basket
export const DRESSES = {
  poppy: {}, // the one she came in: its colours are her own
  leaf: { dress: [.34, .52, .20], hem: [.72, .80, .36], leaf: [.52, .36, .22], cut: 'leaves' },
  moon: { dress: [.20, .25, .54], hem: [.66, .72, .96], leaf: [.82, .84, .95], cut: 'gown' },
  sun: { dress: [.95, .66, .14], hem: [1, .90, .50], leaf: [.46, .58, .24], cut: 'tutu' },
};
export const WINGS = { own: null, monarch: { c: [[1, .74, .22], [1, .48, .07], [.52, .17, .06]], wide: 1.5 }, moonlit: { c: [[.90, .96, 1], [.46, .62, .98], [.96, .84, 1]], wide: 1.12 } };
const dk = (c, k = .3) => mixc(c, [.30, .10, .22], k), sheen = {}, wash = c => sheen[c.join()] ||= wingMat(...c), STAR = Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU, r = i % 2 ? .42 : 1; return [Math.sin(a) * r, Math.cos(a) * r]; });
export const star = (m, M, R, col, o = {}) => { const g = u => { const x = u * 10, i = Math.floor(x) % 10, t = x - Math.floor(x); return [lerp(STAR[i][0], STAR[(i + 1) % 10][0], t), lerp(STAR[i][1], STAR[(i + 1) % 10][1], t)]; }; for (const f of [1, -1]) m.surf(20, 2, (u, v) => { const [x, y] = g(u); return V(x * v * R, y * v * R, f * R * .26 * (1 - v)); }, col, { M, flip: f > 0, ...o }); };
const bloom = (m, M, R, col, n = 6) => { for (let i = 0; i < n; i++) { const a = i / n * TAU; m.ball(dir(a).multiplyScalar(R * .62), [R * .36, R * .13, R * .48], col, { nu: 7, nv: 4, M, R: new THREE.Matrix4().makeRotationY(a), glow: .08 }); } m.ball(V(0, R * .10, 0), [R * .32, R * .22, R * .32], [.96, .72, .18], { M, nu: 7, nv: 5 }); };
// each goes on a head whose hair ends at about y = .61
export const HATS = {
  none() {},
  daisy(m) { const F = standing(V(.205, .515, .125), V(.62, .66, .44), 1.3); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; m.ball(dir(a).multiplyScalar(.062), [.030, .010, .045], [.99, .97, .92], { nu: 7, nv: 4, M: F, R: new THREE.Matrix4().makeRotationY(a), glow: .1 }); } m.ball(V(0, .012, 0), [.034, .022, .034], [.96, .72, .18], { M: F, nu: 8, nv: 5 }); },
  acorn(m) { const M = at(0, .40, -.03).multiply(new THREE.Matrix4().makeRotationX(-.14)); m.lathe([[.30, -.03], [.355, -.02], [.375, .04], [.345, .15], [.25, .26], [.11, .315], [0, .325]], (u, v) => mixc([.60, .42, .24], [.44, .29, .18], v * .7), { M, kind: 8, nu: 40, nv: 20, uv: (u, v) => [v * 11, u * 26] }); m.tube([V(0, .31, 0), V(.01, .39, -.01), V(.06, .45, -.02)], v => lerp(.030, .020, v), [.46, .32, .20], { M, nu: 7, nv: 6, kind: 1 }); for (const s of [0, 1]) m.surf(6, 8, (u, v) => { const x = (u - .5) * 2, w = .055 * Math.sin(Math.PI * Math.pow(v * .96 + .04, .7)); return V(.06 + v * .20, .40 + .05 * Math.sin(v * 3) + s * .05 + x * w, -.02 + x * w * .8 + (s ? -.08 : .05) * v); }, mixc([.42, .56, .22], [.80, .60, .22], s), { M }); },
  crown(m) { const M = at(0, .475, -.02).multiply(new THREE.Matrix4().makeRotationX(-.13)), g = [.98, .76, .26], P = (a, h, r) => V(Math.sin(a) * r, h, Math.cos(a) * r), top = a => .085 + .135 * Math.pow(Math.abs(Math.cos(a * 3.5)), 1.6); for (const q of [0, -.014]) m.surf(84, 5, (u, v) => { const a = u * TAU, h = top(a) * v; return P(a, h, .268 + .20 * h + q); }, (u, v) => mixc(g, [1, .92, .60], v * .5), { M, kind: 6, flip: q < 0, glow: .12 }); m.tube(Array.from({ length: 25 }, (_, i) => P(i / 24 * TAU, .008, .272)), .018, g, { M, nu: 7, nv: 48, kind: 6 }); for (let i = 0; i < 7; i++) { const a = i / 3.5 * Math.PI, h = top(a); m.ball(P(a, h + .012, .27 + .2 * h), .024, [1, .95, .86], { M, nu: 8, nv: 6, kind: 6, glow: .3 }); m.ball(P(a + Math.PI / 7, .046, .286), [.020, .024, .014], [[.86, .16, .22], [.22, .52, .82], [.30, .66, .36]][i % 3], { M, nu: 8, nv: 6, kind: 6, glow: .25, R: new THREE.Matrix4().makeRotationY(a + Math.PI / 7) }); } },
  garland(m) { const cs = [[.97, .56, .60], [.99, .96, .90], [.98, .80, .32], [.56, .64, .94], [.99, .76, .70]]; for (let i = 0; i < 26; i++) { const a = i * 2.39996, y = .45 + .03 * Math.sin(i * 4), p = V(Math.sin(a) * .285, y, Math.cos(a) * .285 - .015), d = V(Math.cos(a), .35 * Math.sin(i * 3), -Math.sin(a)), n = V(Math.sin(a), .5, Math.cos(a)).normalize(); m.surf(4, 5, (u, v) => { const x = (u - .5) * 2, w = .030 * Math.sin(Math.PI * Math.pow(v * .95 + .04, .7)); return p.clone().addScaledVector(d, v * .12).addScaledVector(n, .012 + .02 * v).add(V(0, x * w, 0)); }, mixc([.34, .50, .20], [.62, .70, .30], (i % 4) / 4)); } for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, n = V(Math.sin(a), .55, Math.cos(a)).normalize(); bloom(m, standing(V(Math.sin(a) * .295, .475 + .015 * Math.sin(i * 2.4), Math.cos(a) * .292 - .015), n), i % 2 ? .078 : .100, cs[i % 5], i % 2 ? 5 : 7); } },
  cap(m) { cap(m, null, { R: .46, shape: 'round', col: [.84, .20, .15], spots: 'dots', n: 15, seed: 4, stem: .27, M: at(0, .425, -.03).multiply(new THREE.Matrix4().makeRotationX(-.16)), nu: 40, nv: 16 }); },
  bow(m) { const M = facing(V(0, .60, .02), V(0, .55, .8)), c = [.93, .44, .50]; for (const s of [-1, 1]) { m.ball(V(s * .12, .03, 0), [.115, .085, .035], c, { M, nu: 12, nv: 8, R: new THREE.Matrix4().makeRotationZ(s * .35) }); m.tube([V(0, 0, 0), V(s * .06, -.07, .01), V(s * .10, -.13, 0)], v => .022 + .018 * v, c, { M, nu: 6, nv: 5 }); } m.ball(V(0, .01, .02), .038, dk(c, .15), { M, nu: 8, nv: 6 }); },
  bell(m) { const c = [.46, .52, .88], M = at(0, .40, -.02).multiply(new THREE.Matrix4().makeRotationX(-.12)); m.lathe([[.40, -.05], [.335, .03], [.315, .14], [.25, .26], [.12, .35], [0, .37]], (u, v) => mixc(mixc(c, [1, .96, 1], .5 * (1 - v)), c, v * 1.6 > 1 ? 1 : v * 1.6), { M, kind: 2, nu: 42, nv: 16, wob: (a, v) => (1 - smooth(0, .4, v)) * .055 * Math.cos(a * 6) }); m.tube([V(0, .36, 0), V(.02, .45, 0), V(.09, .48, 0)], v => lerp(.024, .015, v), [.42, .55, .24], { M, nu: 6, nv: 6 }); },
};
const COVERS = new Set(['acorn', 'cap', 'bell']); // no room for a bun under these
export const HELD = {
  none() {},
  wand(m) { m.tube([V(0, 0, -.10), V(0, .01, .20), V(0, 0, .56)], v => lerp(.020, .013, v), [.86, .70, .44], { nu: 7, nv: 6, kind: 3 }); star(m, facing(V(0, 0, .66), V(1, 0, 0)), .135, [1, .88, .46], { kind: 6, glow: .55 }); for (const s of [-1, 1]) m.tube([V(0, 0, .52), V(s * .05, -.07, .46), V(s * .03, -.16, .40)], .010, [.95, .60, .64], { nu: 5, nv: 6 }); },
  brush(m, o) { m.tube([V(0, 0, -.22), V(0, 0, .36)], v => lerp(.014, .021, v), [.80, .60, .34], { nu: 8, nv: 6, kind: 3 }); m.tube([V(0, 0, .34), V(0, 0, .43)], .025, [.86, .84, .78], { nu: 8, nv: 3, kind: 6 }); m.lathe([[.024, 0], [.036, .05], [.026, .11], [0, .17]], (u, v) => v > .35 ? o?.dip || [.93, .42, .33] : [.44, .30, .22], { nu: 10, nv: 8, M: facing(V(0, 0, .43), V(0, 0, 1)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)) }); },
};
// bodice, and below it a skirt hanging from the waist
function bodice(m, L, skin) {
  const { dress, hem, leaf, cut } = L;
  m.lathe([[.125, 0], [.135, .10], [.165, .22], [.175, .32], [.13, .41], [.055, .45], [.052, .54]].slice(0, skin ? 7 : 5), (u, v) => skin && v > .72 ? skin : cut === 'gown' ? mixc(dress, hem, smooth(.45, .72, v) * .6) : mixc(dk(dress), dress, v * 1.4), { nu: 16, nv: 14 }); if (skin) m.lathe([[.114, .420], [.080, .443], [.059, .466], [.056, .50], [.054, .54]], skin, { nu: 16, nv: 6, kind: 10 });
  m.tube([V(-.17, .36, .05), V(0, .30, .16), V(.17, .36, .05)], .022, leaf, { nu: 6, nv: 10 }); m.ball(V(0, .02, 0), [.15, .045, .13], leaf, { nu: 14, nv: 5 });
}
function skirts(m, L) {
  const { dress, hem, cut } = L, put = (n, turn, f, col) => { for (let i = 0; i < n; i++) { const a = (i + turn) / n * TAU, o = dir(a), s = dir(a + Math.PI / 2); m.surf(6, 8, (u, v) => { const x = (u - .5) * 2, [w, r, y] = f(v, x); return o.clone().multiplyScalar(r).addScaledVector(s, x * w + .001).add(V(0, y, 0)); }, typeof col === 'function' ? (u, v) => col(u, v, i) : col, {}); } };
  if (cut === 'leaves') for (let k = 0; k < 3; k++) put(7, k / 3, (v, x) => [.125 * Math.pow(Math.sin(Math.PI * Math.pow(v * .95 + .05, .62)), .75), .115 + (.33 - k * .07) * Math.pow(v, .85) - .05 * (1 - x * x) * v + .012 * k, .03 - (.60 - k * .13) * v + .08 * v * v], (u, v, i) => { const g = mixc(dress, hem, .16 * k + .30 * ((i * .618) % 1)), r = Math.abs(u - .5) < .09 ? .4 : 0; return mixc(mixc(dk(g, .35), g, smooth(0, .4, v)), hem, Math.max(r, smooth(.6, 1, v) * .7)); });
  else if (cut === 'gown') { m.lathe([[.47, -.80], [.41, -.62], [.30, -.36], [.20, -.14], [.125, .04]], (u, v) => mixc(mixc(hem, dress, smooth(0, .34, v)), dk(dress, .25), .5 * smooth(.6, 1, v) + .18 * Math.max(0, Math.cos(u * TAU * 9))), { nu: 54, nv: 18, wob: (a, v) => .034 * Math.cos(a * 9) * (1 - v) }); const pr = [[-.80, .47], [-.62, .41], [-.36, .30], [-.14, .20], [.04, .125]]; for (let i = 0; i < 38; i++) { const a = i * 2.39996, y = lerp(-.72, -.10, (i * .618) % 1), k = pr.findIndex(q => q[0] > y), t = (y - pr[k - 1][0]) / (pr[k][0] - pr[k - 1][0]), r = lerp(pr[k - 1][1], pr[k][1], t) + .034 * Math.cos(a * 9) * (1 - (k - 1 + t) / 4) + .010; star(m, facing(V(Math.sin(a) * r, y, Math.cos(a) * r), V(Math.sin(a), .42, Math.cos(a))), i % 3 ? .024 : .042, [1, .94, .66], { glow: .8 }); } }
  else if (cut === 'tutu') for (let k = 0; k < 3; k++) put(13 - k, k / 3, (v, x) => [.088 * Math.pow(Math.sin(Math.PI * Math.pow(v * .93 + .05, .55)), .7) * (1 - k * .08), .11 + (.40 - k * .07) * Math.pow(v, .85), .035 - (.36 - k * .09) * v - .03 * (1 - x * x) * v + .05 * v * v], (u, v) => mixc(mixc(mixc(dress, [.78, .36, .08], .55), dress, smooth(0, .4, v)), hem, smooth(.35, 1, v) * (.55 + .2 * k)));
  else if (cut === 'tunic') for (let k = 0; k < 2; k++) put(6, k * .5, (v, x) => [(.07 + .10 * Math.sin(v * 1.7)) * Math.sqrt(Math.max(0, 1 - Math.pow(v, 7))), .115 + .13 * Math.pow(v, .8) + .012 * k, .03 - (.33 - k * .05) * v], (u, v) => mixc(mixc(dk(dress, .3), dress, smooth(0, .4, v)), hem, smooth(.7, 1, v) * .8));
  else for (let k = 0; k < 2; k++) put(7, k * .5, (v, x) => [(.07 + .20 * Math.sin(Math.min(1, v * 1.15) * 1.75)) * (1 - .25 * v ** 6) * Math.sqrt(Math.max(0, 1 - Math.pow(v, 9))), .11 + (k ? .25 : .30) * Math.pow(v, .8) - .03 * x * x + .012 * k, .03 - (k ? .50 : .56) * v + .05 * v * v], (u, v) => mixc(mixc(dk(dress, .35), dress, smooth(0, .4, v)), hem, smooth(.45, 1, v) * .9));
}
// one thing by itself, to be looked at: on the shelf, or held out as a present
export function garment(slot, id, look = LOOK) {
  const g = new THREE.Group(); if (slot === 'dress') part(m => { const L = { ...look, ...DRESSES[id] }; bodice(m, L); for (const s of [-1, 1]) m.ball(V(s * .165, .36, 0), [.066, .062, .062], L.hem, { nu: 9, nv: 6 }); skirts(m, L); }, null, g); else if (slot === 'head') part(HATS[id], [0, -.45, 0], g); else if (slot === 'hand') { const x = part(HELD[id], null, g); x.rotation.set(-1.15, 0, 0); }
  else if (slot === 'wings') { const w = WINGS[id], mat = wash(w?.c || look.wings); for (const s of [-1, 1]) for (const lo of [0, 1]) { const h = new THREE.Group(), x = lo ? wing(1.02, .30 * (w?.wide || 1), mat, -.10) : wing(1.50, .40 * (w?.wide || 1), mat, .20); x.rotation.z = lo ? -.52 : .52; h.add(x); h.position.set(s * .05, lo ? .22 : .32, 0); h.scale.x = s; h.rotation.y = s * .25; g.add(h); } } return g;
}

export class Fairy {
  constructor(look = LOOK, on = {}) {
    this.look = look; this.on = { head: 'daisy', dress: 'poppy', wings: 'own', hand: 'none', ...on }; this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt); this.dress();
    Object.assign(this, { flap: 0, pitch: 0, roll: 0, lag: 0, lagV: 0, rest: 0, sit: 0, spin: 0, beat: 0, prev: 0, blink: 0 }); this.root.scale.setScalar(1.12);
  }
  get sheens() { return [...new Set(this.wings.map(w => w.h.children[0].material))]; }
  wear(on) { Object.assign(this.on, on); this.dress(); }
  // everything about her, from what she looks like and what she has on
  dress() {
    this.tilt.traverse(x => x.isMesh && x.geometry.dispose()); this.tilt.clear(); const { look, tilt, on } = this, { skin, hair } = look, L = { ...look, ...(DRESSES[on.dress] || {}) }, { hem, leaf } = L, legs = L.cut === 'tunic' ? dk(L.dress, .45) : skin, lk = L.cut === 'tunic' ? 0 : 10, hi = look.shine || mixc(hair, [.92, .62, .36], .5);
    // bodice and neck, and a skirt of petals
    this.body = part(m => bodice(m, L, skin), null, tilt); this.skirt = part(m => skirts(m, L), [0, .02, 0], tilt);
    // head
    const head = this.head = part(m => {
      m.ball(V(0, .28, 0), [.285, .295, .275], (u, v, p) => p.z > .1 ? mixc(skin, [.95, .52, .44], .55 * Math.exp(-(((Math.abs(p.x) - .165) / .06) ** 2 + ((p.y - .20 + .28 - .28) / .05) ** 2))) : skin, { nu: 26, nv: 18, kind: 10 });
      for (const s of [-1, 1]) { m.ball(V(s * .285, .27, -.01), [.035, .085, .055], skin, { nu: 8, nv: 6, kind: 10 }); m.tube([V(s * .29, .30, -.01), V(s * .37, .40, -.05)], v => .040 * (1 - v) + .004, skin, { nu: 7, nv: 4, kind: 10 }); m.ball(V(s * .105, .275, .245), [.036, .058, .022], [.13, .08, .10], { nu: 10, nv: 8, kind: 6 }); m.ball(V(s * .105 + .012, .298, .266), .011, [1, 1, 1], { nu: 6, nv: 4, glow: 1 }); m.tube([V(s * .145, .365, .225), V(s * .10, .382, .245), V(s * .06, .37, .255)], .009, hair, { nu: 5, nv: 6 }); }
      m.ball(V(0, .225, .275), [.018, .014, .014], mixc(skin, [.9, .4, .34], .4), { nu: 6, nv: 4, kind: 10 }); m.tube([V(-.045, .165, .258), V(0, .150, .268), V(.045, .165, .258)], .0095, [.66, .22, .22], { nu: 5, nv: 6 });
    }, [0, .50, .01], tilt);
    const H = part(m => {
      m.surf(34, 14, (u, v) => { const a = u * TAU, f = Math.cos(a), low = lerp(2.10, 1.02, smooth(-.15, .95, f)) + .10 * Math.sin(a * 5) * smooth(-.2, .6, f), t = v * low, r = 1.09 + .035 * Math.sin(a * 11 + t * 2); return V(Math.sin(a) * Math.sin(t) * .285 * r, .285 + Math.cos(t) * .30 * r, Math.cos(a) * Math.sin(t) * .278 * r - .012); }, (u, v) => mixc(hair, hi, .42 * (.5 + .5 * Math.sin(u * 60 + v * 4))), { flip: true, kind: 0 });
      if (look.style !== 'crop') for (const s of [-1, 1]) m.tube([V(s * .25, .40, .10), V(s * .305, .24, .09), V(s * .28, .08, .06), V(s * .315, .00, .05)], v => .035 * (1 - v * .85), hair, { nu: 7, nv: 10 });
    }, null, head);
    const tress = (m, p, r) => m.tube(p, v => r * Math.pow(Math.sin(Math.PI * clamp(.25 + v * .74)), .8), (u, v) => mixc(hair, hi, .45 * (.5 + .5 * Math.sin(u * 20 + v * 12))), { nu: 7, nv: 12 }), puff = (m, p, r) => m.ball(p, r, (u, v) => mixc(hair, hi, .45 * (.5 + .5 * Math.sin(u * 30 + v * 9))), { nu: 14, nv: 9, rough: .16, seed: p.x * 9 }), covered = COVERS.has(on.head), style = look.style || 'bun';
    this.bun = part(m => { if (style === 'bun' && !covered) { m.ball(V(0, .12, -.02), [.155, .145, .15], (u, v) => mixc(hair, hi, .45 * (.5 + .5 * Math.sin(u * 30 + v * 9))), { nu: 16, nv: 10, rough: .10 }); for (let i = 0; i < 3; i++) m.tube([V(.04 * (i - 1), .22, -.04), V(.08 * (i - 1), .31, -.10), V(.13 * (i - 1), .33, -.17)], v => .022 * (1 - v), hair, { nu: 5, nv: 6 }); } else if (style === 'bun') puff(m, V(0, -.36, -.14), .11); // tucked in, low at the back
      if (style === 'long') for (let i = 0; i < 9; i++) { const a = Math.PI + (i - 4) * .30, e = dir(a); tress(m, [e.clone().multiplyScalar(.24).add(V(0, -.18, .13)), e.clone().multiplyScalar(.32).add(V(0, -.45, .11)), e.clone().multiplyScalar(.33).add(V((i - 4) * .015, -.78 - .10 * Math.sin(i * 2), .08))], .085); }
      if (style === 'curls') for (let i = 0; i < 22; i++) { const a = i * 2.39996, y = lerp(-.42, covered ? -.16 : .10, i / 21), e = dir(a); if (e.z > .35 && y < -.02) continue; puff(m, e.multiplyScalar(.30 * Math.sqrt(Math.max(.1, 1 - Math.pow((y + .22) / .36, 2)))).add(V(0, y, .13)), .092); }
      if (style === 'braids') for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) puff(m, V(s * (.27 + .012 * i), -.26 - i * .088, .20 - .012 * i), .058 - i * .004); m.ball(V(s * .345, -.785, .13), .030, leaf, { nu: 8, nv: 6 }); }
      if (style === 'puffs' && !covered) for (const s of [-1, 1]) puff(m, V(s * .235, .04, .04), .145); else if (style === 'puffs') for (const s of [-1, 1]) puff(m, V(s * .25, -.30, .02), .11); }, [0, .50, -.13], head);
    this.hat = part(m => HATS[on.head]?.(m), null, head);
    // arms and legs hang from joints
    this.arm = [-1, 1].map(s => { const g = part(m => { m.tube([V(0, 0, 0), V(s * .02, -.17, .01)], v => lerp(.042, .034, v), skin, { nu: 8, nv: 4, kind: 10 }); m.ball(V(0, .01, 0), [.066, .062, .062], hem, { nu: 9, nv: 6 }); }, [s * .165, .35, 0], tilt); g.low = part(m => { m.tube([V(0, 0, 0), V(0, -.17, .01)], v => lerp(.034, .026, v), skin, { nu: 8, nv: 4, kind: 10 }); m.ball(V(0, -.195, .012), [.032, .042, .026], skin, { nu: 8, nv: 6, kind: 10 }); }, [s * .02, -.17, .01], g); return g; });
    this.leg = [-1, 1].map(s => { const g = part(m => m.tube([V(0, 0, 0), V(0, -.36, 0)], v => lerp(.062, .046, v), legs, { nu: 9, nv: 5, kind: lk }), [s * .075, 0, 0], tilt); g.low = part(m => { m.tube([V(0, 0, 0), V(0, -.33, 0)], v => lerp(.046, .034, v), legs, { nu: 8, nv: 5, kind: lk }); m.ball(V(0, -.35, .045), [.050, .044, .100], leaf, { nu: 10, nv: 6 }); m.tube([V(0, -.345, .13), V(0, -.315, .185)], v => .022 * (1 - v) + .004, leaf, { nu: 6, nv: 3 }); m.lathe([[.045, 0], [.062, .035], [.045, .06]], mixc(leaf, hem, .3), { nu: 9, nv: 3, M: new THREE.Matrix4().makeTranslation(0, -.32, 0) }); }, [0, -.36, 0], g); return g; });
    if (on.hand !== 'none') { const h = part(m => HELD[on.hand]?.(m, on), [0, -.20, .03], this.arm[1].low); h.rotation.x = .5; }
    // wings
    const W = WINGS[on.wings], w = wash(W?.c || look.wings), wide = W?.wide || 1; this.wings = [];
    for (const s of [-1, 1]) for (const lo of [0, 1]) { const h = new THREE.Group(), x = lo ? wing(1.02, .30 * wide, w, -.10) : wing(1.50, .40 * wide, w, .20); x.rotation.z = lo ? -.52 : .52; h.add(x); h.position.set(s * .05, lo ? .22 : .32, -.15); h.scale.x = s; tilt.add(h); this.wings.push({ h, s, lo }); }
  }
  // s: how she moves: { go 0..1, vy -1..1, turn -1..1, rest, sit, wave, t }
  pose(dt, s) {
    const e = (a, b, r) => a + (b - a) * (1 - Math.exp(-dt * r)), t = s.t, k = this.rest = e(this.rest, s.rest ? 1 : 0, 5), q = this.sit = e(this.sit, s.rest && s.sit ? 1 : 0, 3), air = 1 - k;
    this.pitch = e(this.pitch, air * (s.go * (.72 - s.vy * .55) + (s.go < .2 ? -s.vy * .06 : 0)), 4); this.roll = e(this.roll, -s.turn * .42 * air * (.4 + .6 * s.go), 4);
    const a = s.go * 1.1 - s.vy * .5; this.lagV += ((a - this.lag) * 60 - this.lagV * 7) * dt; this.lag += this.lagV * dt; if (this.spin > 0) this.spin = Math.max(0, this.spin - dt * 1.15); const sp = this.spin, turn = (1 - smooth(0, 1, 1 - sp)) * TAU;
    this.tilt.rotation.set(this.pitch, turn, this.roll, 'YXZ'); this.tilt.position.y = air * Math.sin(t * 1.9) * .05 - q * .44 + Math.sin((1 - sp) * Math.PI) * (sp > 0 ? .35 : 0);
    // quick when she climbs or hurries, slow when she glides or rests
    const f = lerp(lerp(24, 33, clamp(s.go * .5 + Math.max(0, s.vy) * .6)), 2.0, k); this.beat += dt * f; const am = lerp(.62, .22, k), mid = lerp(.62, 1.02, k) + .16 * s.go * air; for (const w of this.wings) { w.h.rotation.y = w.s * (mid + (w.lo ? .16 : 0) + am * Math.sin(this.beat - (w.lo ? .5 : 0))); w.h.rotation.z = w.s * (.06 * Math.cos(this.beat)) * air; } this.stroke = Math.sin(this.beat);
    this.head.rotation.set(-this.pitch * .72 + .04 * Math.sin(t * .9) + (s.nod || 0), s.look || 0, -this.roll * .5 + .03 * Math.sin(t * .7)); this.bun.rotation.x = -this.lag * .22; this.skirt.rotation.x = this.lag * .30 * air + this.pitch * -.12 - q * .55; this.skirt.scale.set(1 + .03 * Math.sin(t * 3) * air + q * .1, 1 - q * .25, 1 + q * .15);
    for (let i = 0; i < 2; i++) { const d = i ? 1 : -1, bob = Math.sin(t * 1.7 + i * 1.6); const A = this.arm[i], L = this.leg[i];
      A.rotation.set(lerp(.25 + s.go * .85 + .08 * bob, lerp(.05, -.35, q), k), 0, d * lerp(.62 - .20 * s.go + .06 * bob + Math.max(0, s.vy) * .3, lerp(.16, .30, q), k)); A.low.rotation.x = -lerp(.45, lerp(.15, .5, q), k); if (i) { const h = this.hi = e(this.hi || 0, s.wave ? 1 : 0, 9); if (h > .01) { A.rotation.set(A.rotation.x * (1 - h), 0, lerp(A.rotation.z, 2.5 + .25 * Math.sin(t * 9), h)); A.low.rotation.x = lerp(A.low.rotation.x, -.2, h); } }
      L.rotation.set(lerp(.20 + s.go * .22 + .10 * bob * (1 - s.go * .6) - i * .18 * (1 - s.go), lerp(0, -1.38, q), k), 0, d * lerp(.03, .06, k)); L.low.rotation.x = lerp(.55 - .30 * s.go + .10 * Math.sin(t * 1.3 + i * 2), lerp(0, 1.25 + .25 * Math.sin(t * 2.1 + i * 2.4), q), k); }
  }
  twirl() { if (this.spin <= 0) this.spin = 1; }
}
