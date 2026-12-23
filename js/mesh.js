// The hand that makes things: surfaces, tubes and turned shapes, brush strokes laid over them, leaves and grass.
import * as THREE from 'three';
import { V, clamp, lerp, rng, jitter, noise3 } from './util.js';
import * as S from './shaders.js';

const f32 = (a, n) => new THREE.InstancedBufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), n);
export const dir = a => V(Math.sin(a), 0, Math.cos(a)); // angle 0 looks along +z
export const at = (x, y, z, ry = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(s, s, s));
// a frame standing at p with its z axis along n (and y as near to up as it can be)
export function facing(p, n, s = 1, roll = 0) {
  const z = n.clone().normalize(), x = V().crossVectors(Math.abs(z.y) > .98 ? V(0, 0, z.y > 0 ? -1 : 1) : V(0, 1, 0), z).normalize(), y = V().crossVectors(z, x);
  const m = new THREE.Matrix4().makeBasis(x, y, z); if (roll) m.multiply(new THREE.Matrix4().makeRotationZ(roll)); m.scale(V(s, s, s)); return m.setPosition(p);
}
// the same, but with its y axis along n: for things that stand on a surface
export const standing = (p, n, s = 1, spin = 0) => facing(p, n, 1).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationY(spin)).scale(V(s, s, s));

export class Mesher {
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.i = []; this.M = null; }
  get mark() { return this.i.length; }
  // f(u, v) gives a point; the outside is on the side of du x dv
  surf(nu, nv, f, col, o = {}) {
    const base = this.p.length / 3, W = nu + 1, P = [], N = [], uv = [], cols = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, q = f(u, v); cols.push(typeof col === 'function' ? col(u, v, q) : col); uv.push(o.uv ? o.uv(u, v, q) : [v, u]); if (o.M) q.applyMatrix4(o.M); if (this.M) q.applyMatrix4(this.M); P.push(q); N.push(V()); }
    const a = V(), b = V(), c = V(), tri = (x, y, z) => { if (o.flip) [y, z] = [z, y]; a.subVectors(P[y], P[x]); b.subVectors(P[z], P[x]); c.crossVectors(a, b); N[x].add(c); N[y].add(c); N[z].add(c); if (c.lengthSq() > 1e-14) this.i.push(base + x, base + y, base + z); };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * W + i; tri(k, k + 1, k + W); tri(k + 1, k + W + 1, k + W); }
    for (let j = 0; j <= nv; j++) { const k = j * W;
      if (P[k].distanceToSquared(P[k + (nu >> 1)]) < 1e-9 && P[k].distanceToSquared(P[k + (nu >> 2)]) < 1e-9) { const s = V(); for (let i = 0; i <= nu; i++) s.add(N[k + i]); for (let i = 0; i <= nu; i++) N[k + i].copy(s); }
      else if (P[k].distanceToSquared(P[k + nu]) < 1e-8) { N[k].add(N[k + nu]); N[k + nu].copy(N[k]); } }
    P.forEach((q, x) => { const n = N[x]; n.lengthSq() > 1e-16 ? n.normalize() : n.set(0, 1, 0); this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); this.c.push(...cols[x].slice(0, 3)); const g = o.glow; this.k.push(uv[x][0], uv[x][1], o.kind || 0, typeof g === 'function' ? g(uv[x], q, n) : g || 0); });
    return this;
  }
  // turned on a wheel: pts are [radius, height]
  lathe(pts, col, o = {}) {
    const n = pts.length - 1, get = v => { const x = clamp(v) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i, g = k => pts[clamp(i + k, 0, n)], s = k => .5 * (2 * g(0)[k] + (g(1)[k] - g(-1)[k]) * t + (2 * g(-1)[k] - 5 * g(0)[k] + 4 * g(1)[k] - g(2)[k]) * t * t + (3 * g(0)[k] - g(-1)[k] - 3 * g(1)[k] + g(2)[k]) * t * t * t); return o.sharp ? [lerp(pts[i][0], pts[i + 1][0], t), lerp(pts[i][1], pts[i + 1][1], t)] : [Math.max(0, s(0)), s(1)]; };
    return this.surf(o.nu || 20, o.nv || Math.max(4, n * 2), (u, v) => { const a = u * Math.PI * 2, [r, y] = get(v), w = o.wob ? o.wob(a, v, r, y) : 0, R = r + (Array.isArray(w) ? w[0] : w); return V(Math.sin(a) * R, y + (Array.isArray(w) ? w[1] : 0), Math.cos(a) * R); }, col, { uv: (u, v, q) => [q.y, u * (o.turns || 4)], ...o });
  }
  ball(p, s, col, o = {}) {
    const [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s, M = new THREE.Matrix4().makeTranslation(p.x, p.y, p.z); if (o.R) M.multiply(o.R);
    const g = o.rough || 0, sd = o.seed || 0;
    return this.surf(o.nu || 14, o.nv || 9, (u, v) => { const a = u * Math.PI * 2, h = Math.PI * v, r = Math.sin(h), d = V(Math.sin(a) * r, -Math.cos(h), Math.cos(a) * r), k = g ? 1 + g * (noise3(d.x * 1.7 + 9 + sd, d.y * 1.7 + 9, d.z * 1.7 + 9, 3) - .5) * 2 : 1; return V(d.x * sx * k, d.y * sy * k, d.z * sz * k); }, col, { ...o, M: o.M ? o.M.clone().multiply(M) : M });
  }
  // a tube along points; r is a radius or a function of how far along
  tube(pts, r, col, o = {}) {
    const curve = pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal') : new THREE.LineCurve3(pts[0], pts[1]), nv = o.nv || Math.max(2, (pts.length - 1) * 4), nu = o.nu || 8, F = []; let A = null, len = 0, last = null;
    for (let j = 0; j <= nv; j++) { const p = curve.getPoint(j / nv), T = curve.getTangent(j / nv).normalize(); if (!A) A = V().crossVectors(T, Math.abs(T.y) < .9 ? V(0, 1, 0) : V(1, 0, 0)).cross(T).normalize().negate(); A = A.clone().addScaledVector(T, -A.dot(T)).normalize(); if (last) len += p.distanceTo(last); last = p; F.push({ p, A, B: V().crossVectors(T, A), s: len }); }
    return this.surf(nu, nv, (u, v) => { const q = F[Math.round(v * nv)], a = u * Math.PI * 2, R = typeof r === 'function' ? r(v, a) : r; return q.p.clone().addScaledVector(q.A, Math.cos(a) * R).addScaledVector(q.B, Math.sin(a) * R); }, col, { uv: (u, v) => [F[Math.round(v * nv)].s, u * (o.turns || 2)], ...o });
  }
  // a box with its corners rubbed soft; stands on y = 0
  box(w, h, d, col, M, o = {}) {
    const e = o.soft ?? .22, sg = (x, k) => Math.sign(x) * Math.pow(Math.abs(x), k);
    return this.surf(16, 8, (u, v) => { const a = u * Math.PI * 2 + Math.PI / 4, b = (v - .5) * Math.PI, c = sg(Math.cos(b), e); return V(sg(Math.sin(a), e) * c * w * .5, sg(Math.sin(b), e) * h * .5 + h * .5, sg(Math.cos(a), e) * c * d * .5); }, col, { kind: 3, uv: (u, v, q) => o.up ? [q.y, q.x + q.z] : [q.x, q.y + q.z], ...o, M });
  }
  // brush strokes scattered over triangles made since `from`
  strokes(st, from, o = {}) {
    const { p, n, c, i: I } = this, r = o.r || rng(from + 7), dens = o.dens || .2, A = V(), B = V(), C = V(), pos = V(), nn = V(), t = V();
    for (let q = from; q < I.length; q += 3) {
      const [a, b, d] = [I[q] * 3, I[q + 1] * 3, I[q + 2] * 3]; A.fromArray(p, a); B.fromArray(p, b); C.fromArray(p, d);
      let m = V().crossVectors(B.clone().sub(A), C.clone().sub(A)).length() * .5 * dens; m = Math.floor(m) + (r() < m % 1 ? 1 : 0);
      for (; m > 0; m--) {
        let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v;
        pos.copy(A).multiplyScalar(w).addScaledVector(B, u).addScaledVector(C, v); if (o.when && !o.when(pos)) continue;
        nn.set(n[a] * w + n[b] * u + n[d] * v, n[a + 1] * w + n[b + 1] * u + n[d + 1] * v, n[a + 2] * w + n[b + 2] * u + n[d + 2] * v).normalize();
        if (o.along === 'up') t.set(0, 1, 0).addScaledVector(nn, -nn.y); else t.crossVectors(nn, V(0, 1, 0)); if (t.lengthSq() < .02) t.set(1, 0, .3).addScaledVector(nn, -(nn.x + .3 * nn.z)); t.normalize().applyAxisAngle(nn, (r() - .5) * (o.loose ?? .9));
        const k = lerp(...(o.size || [1, 2.4]), r() ** 1.5), hue = [0, 1, 2].map(x => c[a + x] * w + c[b + x] * u + c[d + x] * v), tint = o.tints && r() < (o.tint || .3) ? o.tints[Math.floor(r() * o.tints.length)] : null;
        st.add(pos, nn, t, k, k * lerp(.24, .46, r()), jitter(r, tint ? hue.map((x, y) => lerp(x, tint[y], .5)) : hue, o.jit ?? .16, .04), { brush: o.brush ?? (r() < .93 ? 0 : 1), seed: r(), h: o.sway ? pos.y - o.sway : 0 });
      }
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(); [['position', this.p, 3], ['normal', this.n, 3], ['aCol', this.c, 3], ['aK', this.k, 4]].forEach(([k, a, n]) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n))); g.setIndex(this.i); return g;
  }
}

const bounds = (g, p, step, pad) => { const b = new THREE.Box3(), q = V(); for (let i = 0; i < p.length; i += step) b.expandByPoint(q.set(p[i], p[i + 1], p[i + 2])); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += pad; return g; };
const instanced = (geo, d, step, layout, pad) => {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', geo.attributes.position); g.setIndex(geo.index); const n = d.length / step;
  for (const [k, o, c] of layout) { const a = new Float32Array(n * c); for (let i = 0; i < n; i++) for (let j = 0; j < c; j++) a[i * c + j] = d[i * step + o + j]; g.setAttribute(k, f32(a, c)); }
  g.instanceCount = n; return bounds(g, d, step, pad);
};
const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
const strip = (rows, cols) => { const p = [], ix = [], W = cols.length; rows.forEach((t, j) => cols.forEach((x, i) => { p.push(x, t, 0); if (j < rows.length - 1 && i < W - 1) { const k = j * W + i; ix.push(k, k + 1, k + W, k + 1, k + W + 1, k + W); } })); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; };
const BLADE = strip([0, .16, .34, .52, .7, .86, 1], [-1, 0, 1]), SHORT = strip([0, .4, .75, 1], [-1, 1]), LEAF = strip([0, .14, .34, .54, .74, .90, 1], [-1, 0, 1]), LOBED = strip(Array.from({ length: 23 }, (_, i) => i / 22), [-1, 0, 1]);

export class Strokes {
  constructor() { this.d = []; }
  add(p, n, t, w, h, c, o = {}) { this.d.push(p.x, p.y, p.z, n.x, n.y, n.z, t.x, t.y, t.z, c[0], c[1], c[2], w, h, o.brush || 0, o.seed ?? Math.random(), o.bill ? 1 : 0, o.h || 0, o.glow || 0, 0); }
  geometry() { return instanced(quad, this.d, 20, [['iP', 0, 3], ['iN', 3, 3], ['iT', 6, 3], ['iC', 9, 3], ['iS', 12, 4], ['iM', 16, 4]], 3); }
}
// shapes: 0 leaf, 1 petal, 2 blade, 3 lobed
export class Leaves {
  constructor(lobed) { this.d = []; this.geo = lobed ? LOBED : LEAF; }
  add(p, d, n, len, half, c, tip, o = {}) { this.d.push(p.x, p.y, p.z, d.x, d.y, d.z, n.x, n.y, n.z, c[0], c[1], c[2], tip[0], tip[1], tip[2], len, half, o.curl || 0, o.shape || 0, o.h || 0, o.seed ?? Math.random(), o.cup ?? .15, o.thru ?? 1); }
  geometry() { return instanced(this.geo, this.d, 23, [['iP', 0, 3], ['iD', 3, 3], ['iN', 6, 3], ['iC', 9, 3], ['iE', 12, 3], ['iS', 15, 4], ['iM', 19, 4]], 12); }
}
export class Blades {
  constructor(short) { this.d = []; this.geo = short ? SHORT : BLADE; }
  add(x, y, z, c, yaw, h, bend, w, seed) { this.d.push(x, y, z, c[0], c[1], c[2], yaw, h, bend, seed, w); }
  geometry() { return instanced(this.geo, this.d, 11, [['iP', 0, 3], ['iC', 3, 3], ['iA', 6, 4], ['iW', 10, 1]], 18); }
}

// something that moves on its own: a little bundle of surfaces, strokes and leaves
export class Thing {
  constructor() { this.m = new Mesher(); this.st = new Strokes(); this.lv = new Leaves(); }
  build(o = {}) {
    const g = new THREE.Group(), put = (geo, mat, sh) => { const x = new THREE.Mesh(geo, mat); if (sh) x.userData.shadow = sh; g.add(x); return x; };
    if (this.m.i.length) put(this.m.geometry(), o.solid || mats().thing, mats().solidS); if (this.st.d.length) put(this.st.geometry(), o.stroke || mats().stroke); if (this.lv.d.length) put(this.lv.geometry(), o.leaf || mats().leaf, mats().leafS);
    if (o.still) g.children.forEach(c => { c.frustumCulled = true; }); return g;
  }
}
let M = null;
export const mats = () => M || (M = { thing: S.solidMat({ tex: .16, fine: .5 }), house: S.solidMat({ tex: .12, fine: .55 }), fairy: S.solidMat({ tex: .5, fine: .1, fairy: true }), stroke: S.strokeMat(400, .6), leaf: S.leafMat(400, .6, true), solidS: S.solidShadowMat(), leafS: S.leafShadowMat(), grassS: S.grassShadowMat() });
