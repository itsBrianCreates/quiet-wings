// The other fairies who live here. Each has a favourite place, and something to give to whoever finds it.
import * as THREE from 'three';
import { V, clamp, lerp, smooth } from './util.js';
import { Fairy } from './fairy.js';
import { LANDS, FALL, weigh } from './land.js';

const TAU = Math.PI * 2, turnBy = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const SKIN = { deep: [.40, .25, .18], brown: [.56, .36, .24], tan: [.74, .51, .36], fair: [.90, .69, .55], pale: [.94, .77, .66] };
// settle down from (x, y, z) onto whatever is underneath, the way she would
const perch = (W, x, y, z) => { const top = y; for (; y > -6; y -= .12) { const q = V(x, y, z), h = W.collide(q, .80, -1); if (h && h.n.y > .5 && y < top - .1) return q; } return V(x, W.y(x, z) + .72, z); };
const tallest = (W, land, ok) => W.solid.filter(s => ok(s) && weigh(s.c.x, s.c.z)[land] > .6 && Math.hypot(s.c.x, s.c.z) < 205);
export const FOLK = [
  { id: 'hazel', name: 'Hazel', land: 0, gifts: ['acorn', 'swing'], on: { head: 'acorn', dress: 'poppy' }, look: { skin: SKIN.brown, hair: [.16, .10, .08], shine: [.46, .28, .18], style: 'curls', dress: [.78, .44, .16], hem: [.96, .76, .42], leaf: [.40, .50, .22], wings: [[1, .92, .76], [.92, .66, .34], [.80, .42, .30]] },
    spot: W => { const c = W.along(0, 34, 26); return perch(W, c.x, W.y(c.x, c.z) + 9, c.z); }, sit: true }, // on the thimble
  { id: 'fern', name: 'Fern', land: 0, gifts: ['bunny', 'leaf'], on: { head: 'none', dress: 'leaf' }, look: { skin: SKIN.fair, hair: [.70, .28, .12], shine: [.96, .58, .28], style: 'braids', cut: 'petals', wings: [[.92, 1, .80], [.56, .82, .46], [.94, .92, .60]] },
    spot: W => { const c = W.along(0, 56, -3); return perch(W, c.x, W.y(c.x, c.z) + 19, c.z); }, sit: true }, // on top of the root that makes a gateway
  { id: 'wren', name: 'Wren', land: 0, gifts: ['telescope', 'moonlit'], on: { head: 'none', dress: 'poppy' }, look: { skin: SKIN.tan, hair: [.13, .09, .10], shine: [.40, .30, .34], style: 'crop', cut: 'tunic', dress: [.30, .48, .62], hem: [.66, .82, .86], leaf: [.62, .40, .24], wings: [[.92, .98, 1], [.50, .72, .92], [.70, .86, .96]] },
    spot: W => perch(W, -51, 17, 15.5) }, // on a rock by the little waterfall
  { id: 'pip', name: 'Pip', land: 1, gifts: ['fire', 'cap'], on: { head: 'cap', dress: 'poppy' }, look: { skin: SKIN.pale, hair: [.86, .62, .28], shine: [1, .88, .56], style: 'crop', cut: 'tunic', dress: [.62, .22, .20], hem: [.94, .62, .44], leaf: [.40, .30, .24], wings: [[1, .90, .82], [.92, .52, .42], [1, .80, .60]] },
    spot: W => { const l = W.solid.find(s => s.log), p = l.log.clone().addScaledVector(l.ax, 4); return perch(W, p.x, p.y + 1, p.z); }, sit: true }, // inside the hollow log
  { id: 'luna', name: 'Luna', land: 1, gifts: ['moon', 'moonlamp'], on: { head: 'none', dress: 'moon', wings: 'moonlit' }, look: { skin: SKIN.deep, hair: [.78, .76, .84], shine: [1, 1, 1], style: 'long', wings: [[.9, .96, 1], [.46, .62, .98], [.96, .84, 1]] },
    spot: W => { const s = tallest(W, 1, s => s.half && s.s[0] > 8).sort((a, b) => b.c.y - a.c.y)[0]; return perch(W, s.c.x, s.c.y + s.s[1] + 4, s.c.z); }, sit: true }, // on the very tallest toadstool
  { id: 'moss', name: 'Moss', land: 1, gifts: ['crown', 'bath'], on: { head: 'bell', dress: 'poppy' }, look: { skin: SKIN.tan, hair: [.30, .17, .12], shine: [.62, .40, .26], style: 'braids', dress: [.38, .42, .74], hem: [.80, .80, .98], leaf: [.40, .54, .28], wings: [[.96, .94, 1], [.66, .62, .92], [.84, .94, .92]] },
    spot: W => { const c = W.along(1, 38, 28); return perch(W, c.x + 2.4, W.y(c.x, c.z) + 14, c.z + 4.2); }, sit: true }, // on the old key
  { id: 'clover', name: 'Clover', land: 2, gifts: ['pinwheel', 'garland'], on: { head: 'garland', dress: 'poppy' }, look: { skin: SKIN.deep, hair: [.12, .08, .08], shine: [.38, .24, .20], style: 'puffs', dress: [.94, .56, .64], hem: [1, .90, .88], leaf: [.44, .60, .28], wings: [[1, .96, .94], [.96, .70, .78], [.98, .90, .70]] },
    spot: W => W.cup.clone().add(V(0, .72, 0)), sit: true }, // on the rim of the teacup
  { id: 'marigold', name: 'Marigold', land: 2, gifts: ['sun', 'arch'], on: { head: 'bow', dress: 'sun' }, look: { skin: SKIN.fair, hair: [.42, .22, .12], shine: [.80, .50, .26], style: 'bun', wings: [[1, .98, .84], [.98, .82, .42], [1, .72, .50]] },
    spot: W => { const c = W.along(2, 60, -30); return perch(W, c.x, W.y(c.x, c.z) + 24, c.z); }, sit: true }, // on the stacked stones
  { id: 'skye', name: 'Skye', land: 2, gifts: ['monarch', 'wand'], on: { head: 'daisy', dress: 'poppy', wings: 'monarch' }, look: { skin: SKIN.tan, hair: [.22, .13, .12], shine: [.54, .34, .26], style: 'long', dress: [.36, .68, .72], hem: [.86, .96, .90], leaf: [.90, .60, .26], wings: [[1, .8, .38], [.96, .5, .12], [.26, .12, .10]] },
    spot: W => { const w = W.along(2, 34, -42), s = tallest(W, 2, s => s.bob && s.s[0] > 3.6).sort((a, b) => Math.hypot(a.c.x - w.x, a.c.z - w.z) - Math.hypot(b.c.x - w.x, b.c.z - w.z))[0]; return perch(W, s.c.x, s.c.y + 4, s.c.z); }, sit: true }, // on a big daisy
];

class Somebody {
  constructor(W, d) { Object.assign(this, d); this.W = W; this.pos = d.spot(W); this.home = this.pos.clone(); this.yaw = Math.atan2(-this.pos.x, -this.pos.z); this.f = new Fairy(d.look, d.on); this.root = this.f.root; this.t = Math.random() * 9; this.up = 0; this.hi = 0; this.met = -99; this.round = 0; this.away = 0; this.lookAt = 0; }
  update(dt, t, fly, say, busy) { // busy: which way to face, while she is giving somebody a present
    this.t += dt; const o = V().subVectors(fly.pos, this.pos), d = o.length(), near = d < 13 && !this.W.hush, at = busy ? busy.yaw : Math.atan2(o.x, o.z), e = (a, b, r) => a + (b - a) * (1 - Math.exp(-dt * r)), off = turnBy(this.yaw, at);
    if (near && this.t - this.met > 25) { this.hi = 2.2; say('hello', this.pos.clone().add(V(0, 1.6, 0))); } if (near) this.met = this.t; this.hi -= dt;
    const by = near && d > 1.2 && this.was != null ? turnBy(this.was, at) : 0; this.was = near && d > 1.2 ? at : null; this.round = (this.round + by) * Math.exp(-dt * .05); if (Math.abs(this.round) > TAU * .9) { this.round = 0; this.f.twirl(); say('hello', this.pos.clone().add(V(0, 1.6, 0))); } // fly round her, and she spins
    this.up = e(this.up, near || busy ? 1 : 0, 2.2); // she gets up to say hello, and sits down again afterwards
    if (near || busy) this.yaw += off * (1 - Math.exp(-dt * 3)); this.pos.copy(this.home); this.pos.y += this.up * (.55 + .10 * Math.sin(this.t * 1.7));
    this.lookAt = e(this.lookAt, near ? clamp(off, -1, 1) : .5 * Math.sin(this.t * .4), 3); const still = this.up < .35;
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; this.f.pose(dt, { t: this.t, go: still ? 0 : .1, vy: 0, turn: 0, rest: still, sit: still && this.sit, look: this.lookAt, nod: near ? clamp(-o.y * .06, -.3, .3) : 0, wave: this.hi > 0 });
    if (d < 1.7 && d > .01 && !busy) fly.pos.addScaledVector(o.normalize(), (1.7 - d) * (1 - Math.exp(-dt * 8))); // nobody flies through anybody
  }
}

export class Folk {
  constructor(W, saved) { this.W = W; this.root = new THREE.Group(); this.saved = saved; this.all = []; }
  *build() { for (const d of FOLK) { const p = new Somebody(this.W, d); p.wait = 0; this.all.push(p); this.root.add(p.root); yield; } }
  // what she has to give now: her first present when they meet, her second when they meet again
  gift(p) { const n = this.saved.met[p.id] || 0; return n < p.gifts.length && !(p.wait > 0) ? p.gifts[n] : null; }
  given(p) { this.saved.met[p.id] = (this.saved.met[p.id] || 0) + 1; p.wait = 75; }
  update(dt, t, fly, eye, say, glint, busy) {
    this.near = null; let best = 8.5;
    for (const p of this.all) {
      const d = p.pos.distanceTo(eye), c = p.pos.distanceTo(fly.pos); p.root.visible = d < (this.W.lite ? 85 : 110); if (p.wait > 0 && c > 45) p.wait -= dt; if (d > 170) continue; if (p.root.visible) p.update(dt, t, fly, say, busy?.who === p && busy); const g = this.gift(p);
      if (g && c < best) { best = c; this.near = p; }
      if (g && d < 130 && busy?.who !== p && Math.random() < dt * 7) glint(p.home, 1); // a glimmer over the place, to find her by
    }
  }
}
