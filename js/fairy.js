// The fairy. About as tall as a clothes peg: petal dress, a daisy in her hair, four wings.
import * as THREE from 'three';
import { V, clamp, lerp, smooth, mixc } from './util.js';
import { Mesher, mats, standing, dir } from './mesh.js';
import { wingMat } from './shaders.js';

const TAU = Math.PI * 2;
export const LOOK = { skin: [.80, .56, .42], hair: [.30, .16, .11], dress: [.93, .42, .33], hem: [.99, .74, .56], leaf: [.42, .56, .24], wings: [[.98, .93, .84], [.60, .84, .86], [.93, .72, .86]] };
export function wing(L, W, mat, bend = .22, nx = 10, ny = 20) {
  const p = [], u = [], ix = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const t = Math.sin(j / ny * Math.PI / 2), x = i / nx * 2 - 1, w = W * Math.pow(t, .62) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 4.5))) * 1.12 + .012; p.push(L * t, L * bend * t * t + x * w * (1 - .18 * x), -.10 * L * t * t + .03 * x * x); u.push(x, t); if (i < nx && j < ny) { const a = j * (nx + 1) + i; ix.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.renderOrder = 4; m.frustumCulled = false; return m;
}
const part = (f, pos, parent) => { const m = new Mesher(); f(m); const x = new THREE.Mesh(m.geometry(), mats().fairy); x.frustumCulled = false; const g = new THREE.Group(); g.add(x); if (pos) g.position.set(...pos); parent?.add(g); return g; };

export class Fairy {
  constructor(look = LOOK) {
    const { skin, hair, dress, hem, leaf } = look, root = this.root = new THREE.Group(), tilt = this.tilt = new THREE.Group(); root.add(tilt); const dk = (c, k = .3) => mixc(c, [.30, .10, .22], k);
    // bodice and neck
    this.body = part(m => { m.lathe([[.125, 0], [.135, .10], [.165, .22], [.175, .32], [.13, .41], [.055, .45], [.052, .54]], (u, v) => v > .72 ? skin : mixc(dk(dress), dress, v * 1.4), { nu: 16, nv: 14 }); m.lathe([[.114, .420], [.080, .443], [.059, .466], [.056, .50], [.054, .54]], skin, { nu: 16, nv: 6, kind: 10 }); m.tube([V(-.17, .36, .05), V(0, .30, .16), V(.17, .36, .05)], .022, leaf, { nu: 6, nv: 10 }); m.ball(V(0, .02, 0), [.15, .045, .13], leaf, { nu: 14, nv: 5 }); }, null, tilt);
    // skirt of petals
    this.skirt = part(m => { for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) { const a = (i + k * .5) / 7 * TAU, o = dir(a), s = dir(a + Math.PI / 2), L = k ? .50 : .56; m.surf(6, 8, (u, v) => { const x = (u - .5) * 2, w = (.07 + .20 * Math.sin(Math.min(1, v * 1.15) * 1.75)) * (1 - .25 * v ** 6), r = .11 + (k ? .25 : .30) * Math.pow(v, .8) + .03 * x * x * -1; return o.clone().multiplyScalar(r + .012 * k).addScaledVector(s, x * w * Math.sqrt(Math.max(0, 1 - Math.pow(v, 9))) + .001).add(V(0, .03 - L * v + .05 * v * v, 0)); }, (u, v) => mixc(mixc(dk(dress, .35), dress, smooth(0, .4, v)), hem, smooth(.45, 1, v) * .9), {}); } }, [0, .02, 0], tilt);
    // head
    const head = this.head = part(m => {
      m.ball(V(0, .28, 0), [.285, .295, .275], (u, v, p) => p.z > .1 ? mixc(skin, [.95, .52, .44], .55 * Math.exp(-(((Math.abs(p.x) - .165) / .06) ** 2 + ((p.y - .20 + .28 - .28) / .05) ** 2))) : skin, { nu: 26, nv: 18, kind: 10 });
      for (const s of [-1, 1]) { m.ball(V(s * .285, .27, -.01), [.035, .085, .055], skin, { nu: 8, nv: 6, kind: 10 }); m.tube([V(s * .29, .30, -.01), V(s * .37, .40, -.05)], v => .040 * (1 - v) + .004, skin, { nu: 7, nv: 4, kind: 10 }); m.ball(V(s * .105, .275, .245), [.036, .058, .022], [.13, .08, .10], { nu: 10, nv: 8, kind: 6 }); m.ball(V(s * .105 + .012, .298, .266), .011, [1, 1, 1], { nu: 6, nv: 4, glow: 1 }); m.tube([V(s * .145, .365, .225), V(s * .10, .382, .245), V(s * .06, .37, .255)], .009, hair, { nu: 5, nv: 6 }); }
      m.ball(V(0, .225, .275), [.018, .014, .014], mixc(skin, [.9, .4, .34], .4), { nu: 6, nv: 4, kind: 10 }); m.tube([V(-.045, .165, .258), V(0, .150, .268), V(.045, .165, .258)], .0095, [.66, .22, .22], { nu: 5, nv: 6 });
    }, [0, .50, .01], tilt);
    const H = part(m => {
      m.surf(34, 14, (u, v) => { const a = u * TAU, f = Math.cos(a), low = lerp(2.10, 1.02, smooth(-.15, .95, f)) + .10 * Math.sin(a * 5) * smooth(-.2, .6, f), t = v * low, r = 1.09 + .035 * Math.sin(a * 11 + t * 2); return V(Math.sin(a) * Math.sin(t) * .285 * r, .285 + Math.cos(t) * .30 * r, Math.cos(a) * Math.sin(t) * .278 * r - .012); }, (u, v) => mixc(hair, [.66, .38, .22], .42 * (.5 + .5 * Math.sin(u * 60 + v * 4))), { flip: true, kind: 0 });
      for (const s of [-1, 1]) m.tube([V(s * .25, .40, .10), V(s * .305, .24, .09), V(s * .28, .08, .06), V(s * .315, .00, .05)], v => .035 * (1 - v * .85), hair, { nu: 7, nv: 10 });
    }, null, head);
    this.bun = part(m => { m.ball(V(0, .12, -.02), [.155, .145, .15], (u, v) => mixc(hair, [.66, .38, .22], .45 * (.5 + .5 * Math.sin(u * 30 + v * 9))), { nu: 16, nv: 10, rough: .10 }); for (let i = 0; i < 3; i++) m.tube([V(.04 * (i - 1), .22, -.04), V(.08 * (i - 1), .31, -.10), V(.13 * (i - 1), .33, -.17)], v => .022 * (1 - v), hair, { nu: 5, nv: 6 }); }, [0, .50, -.13], head);
    part(m => { const F = standing(V(.19, .50, .02), V(.75, .62, .30)); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; m.ball(dir(a).multiplyScalar(.062), [.030, .010, .045], [.99, .97, .92], { nu: 7, nv: 4, M: F, R: new THREE.Matrix4().makeRotationY(a), glow: .1 }); } m.ball(V(0, .012, 0), [.034, .022, .034], [.96, .72, .18], { M: F, nu: 8, nv: 5 }); }, null, head);
    // arms and legs hang from joints
    this.arm = [-1, 1].map(s => { const g = part(m => { m.tube([V(0, 0, 0), V(s * .02, -.17, .01)], v => lerp(.042, .034, v), skin, { nu: 8, nv: 4, kind: 10 }); m.ball(V(0, .01, 0), [.066, .062, .062], hem, { nu: 9, nv: 6 }); }, [s * .165, .35, 0], tilt); g.low = part(m => { m.tube([V(0, 0, 0), V(0, -.17, .01)], v => lerp(.034, .026, v), skin, { nu: 8, nv: 4, kind: 10 }); m.ball(V(0, -.195, .012), [.032, .042, .026], skin, { nu: 8, nv: 6, kind: 10 }); }, [s * .02, -.17, .01], g); return g; });
    this.leg = [-1, 1].map(s => { const g = part(m => m.tube([V(0, 0, 0), V(0, -.36, 0)], v => lerp(.062, .046, v), skin, { nu: 9, nv: 5, kind: 10 }), [s * .075, 0, 0], tilt); g.low = part(m => { m.tube([V(0, 0, 0), V(0, -.33, 0)], v => lerp(.046, .034, v), skin, { nu: 8, nv: 5, kind: 10 }); m.ball(V(0, -.35, .045), [.050, .044, .100], leaf, { nu: 10, nv: 6 }); m.tube([V(0, -.345, .13), V(0, -.315, .185)], v => .022 * (1 - v) + .004, leaf, { nu: 6, nv: 3 }); m.lathe([[.045, 0], [.062, .035], [.045, .06]], mixc(leaf, hem, .3), { nu: 9, nv: 3, M: new THREE.Matrix4().makeTranslation(0, -.32, 0) }); }, [0, -.36, 0], g); return g; });
    // wings
    const w = wingMat(...look.wings); this.wings = [];
    for (const s of [-1, 1]) for (const lo of [0, 1]) { const h = new THREE.Group(), x = lo ? wing(1.02, .30, w, -.10) : wing(1.50, .40, w, .20); x.rotation.z = lo ? -.52 : .52; h.add(x); h.position.set(s * .05, lo ? .22 : .32, -.15); h.scale.x = s; tilt.add(h); this.wings.push({ h, s, lo }); }
    Object.assign(this, { flap: 0, pitch: 0, roll: 0, lag: 0, lagV: 0, rest: 0, sit: 0, spin: 0, beat: 0, prev: 0, blink: 0 }); this.root.scale.setScalar(1.12);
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
