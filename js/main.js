// The game: choose a land, fly about in it, meet the others who live there, build a house for a fairy, stay as long as you like.
import * as THREE from 'three';
import { V, clamp, lerp, smooth, mixc, makeNoiseTexture, makeBrushTexture } from './util.js';
import { U, LN, RN, skyMat, sparkMat, lifted } from './shaders.js';
import { Painter } from './post.js';
import { World, LANDS, EDGE, TOP, FALL, weigh } from './land.js';
import { Thing, dir, mats } from './mesh.js';
import { Fairy, garment } from './fairy.js';
import { Creatures, Dragonfly } from './creatures.js';
import { House, KITS } from './house.js';
import { Sound } from './audio.js';
import { Folk } from './folk.js';
import { GIFTS, present } from './gifts.js';
import { PLACES } from './plays.js';
import { Sheet, BRUSHES, COLORS } from './paint.js';

THREE.ColorManagement.enabled = false;
const $ = id => document.getElementById(id), canvas = $('painting'), body = document.body, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches, TAU = Math.PI * 2;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setClearColor(new THREE.Color(.949, .914, .839), 1);
const painter = new Painter(renderer), sound = new Sound(), scene = new THREE.Scene(), W = new World({ lite: touch }), cam = new THREE.PerspectiveCamera(56, 1, .12, 900);

// ---------------------------------------------------------------- what is kept from one visit to the next
const KEY = 'quiet-wings', saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })(); saved.houses ||= {};
{ const list = x => Array.isArray(x) ? x : [], thing = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {}; saved.gifts = [...new Set(list(saved.gifts))].filter(k => GIFTS[k]); saved.met = thing(saved.met); saved.art = thing(saved.art); saved.tried = thing(saved.tried); saved.dust = list(saved.dust).filter(c => Array.isArray(c) && c.length === 3 && c.every(Number.isFinite)); // presents, who gave them, paintings, what she has done, and the colours of her dust
  const on = thing(saved.on), mine = (k, own, none) => GIFTS[on[k]]?.slot === k && saved.gifts.includes(on[k]) || none && on[k] === 'none' ? on[k] : own; saved.on = { dress: mine('dress', 'poppy'), head: mine('head', 'daisy', true), wings: mine('wings', 'own'), hand: mine('hand', 'none') }; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private window: it lasts as long as the page */ } };

// ---------------------------------------------------------------- the light of each land, by day and at dusk
const M = (lit, litA, dkA, dkB, skyT, skyM, skyL, sunC, farC, mote) => [lit, litA, dkA, dkB, skyT, skyM, skyL, sunC, farC, mote];
const DAY = [
  M([1.22, 1.13, .84], [.045, .040, .0], [.41, .45, .43], [.58, .66, .59], [.50, .68, .66], [.74, .84, .72], [.95, .92, .74], [1, .95, .72], [.40, .54, .46], [1, .94, .68]),
  M([1.12, 1.01, .98], [.035, .020, .04], [.36, .34, .47], [.52, .51, .68], [.42, .46, .70], [.68, .66, .82], [.95, .82, .80], [1, .87, .74], [.38, .42, .60], [.70, .95, .92]),
  M([1.27, 1.14, .91], [.050, .035, .0], [.42, .42, .49], [.57, .62, .70], [.46, .68, .84], [.76, .87, .90], [.99, .92, .77], [1, .94, .74], [.48, .62, .58], [1, .93, .66]) ];
const DUSK = [
  M([.62, .60, .66], [.0, .01, .04], [.22, .25, .34], [.30, .36, .46], [.10, .16, .31], [.22, .33, .46], [.70, .56, .52], [.98, .72, .52], [.14, .22, .31], [1, .88, .44]),
  M([.56, .56, .76], [.0, .01, .06], [.24, .23, .36], [.33, .33, .50], [.11, .12, .32], [.28, .27, .50], [.72, .52, .62], [.96, .68, .62], [.17, .18, .38], [.60, 1, .92]),
  M([.70, .60, .66], [.02, .01, .04], [.20, .21, .37], [.30, .35, .53], [.13, .19, .39], [.38, .40, .58], [.97, .70, .55], [1, .78, .54], [.22, .27, .42], [1, .90, .46]) ];
const SLOT = [U.uLitM, U.uLitA, U.uDkA, U.uDkB, U.uSkyT, U.uSkyM, U.uSkyL, U.uSunC, U.uFarC];
let dusk = saved.dusk ? 1 : 0; const air = [1, 0, 0], tmpC = [0, 0, 0];
function light(w) { // put on the light of a place that is w[0] forest, w[1] toadstools, w[2] meadow
  U.uDusk.value = dusk; const get = k => { tmpC[0] = tmpC[1] = tmpC[2] = 0; for (let l = 0; l < 3; l++) for (let c = 0; c < 3; c++) tmpC[c] += w[l] * lerp(DAY[l][k][c], DUSK[l][k][c], dusk); return tmpC; };
  SLOT.forEach((u, k) => u.value.set(...get(k))); U.uFog.value = 1 / lerp(w[0] * 132 + w[1] * 118 + w[2] * 165, 120, dusk * .6); if (W.motes) { W.motes.material.uniforms.uMote.value.set(...get(9)); W.motes.material.uniforms.uGlowy.value = Math.max(dusk, w[1] * .55); W.beam.material.uniforms.uBeam.value = 1 - .75 * dusk; }
}

// ---------------------------------------------------------------- sparkles: dust from her wings, a house part settling, dew
class Sparks {
  constructor(n = 220) { this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => ({ life: 0 })); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.a.usage = this.c.usage = THREE.DynamicDrawUsage; g.setAttribute('iP', this.a); g.setAttribute('iC', this.c); this.mesh = new THREE.Mesh(g, sparkMat()); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; }
  emit(p, v, col, size, life, g = -.5) { Object.assign(this.p[this.i++ % this.n], { x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, col, size, life, full: life, g }); }
  burst(p, n, col, r = 1, sp = 3) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, y = Math.random() * 2 - 1, q = Math.sqrt(1 - y * y), d = V(Math.cos(a) * q, y, Math.sin(a) * q); this.emit(p.clone().addScaledVector(d, r * Math.random()), d.multiplyScalar(sp * (.4 + Math.random())), col, .16 + .22 * Math.random(), .8 + Math.random() * .9, -.8); } }
  update(dt) { this.p.forEach((q, i) => { if (q.life <= 0) { this.a.array[i * 4 + 3] = 0; return; } q.life -= dt; const k = Math.exp(-dt * 1.6); q.vx *= k; q.vz *= k; q.vy = q.vy * k + q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const f = clamp(q.life / q.full); this.a.array.set([q.x, q.y, q.z, q.size * (.4 + .6 * f) * 2.4], i * 4); this.c.array.set([...q.col, Math.min(1, f * 2) * .95], i * 4); }); this.a.needsUpdate = this.c.needsUpdate = true; }
}
const sparks = new Sparks(), GOLD = [1, .84, .46], PINK = [1, .68, .56], WHITE = [1, .97, .88], dust = () => { const d = saved.dust, r = Math.random(); return d?.length ? d[Math.floor(r * d.length)] : r < .3 ? PINK : GOLD; };

// ---------------------------------------------------------------- the fairy in flight
const fly = { pos: V(0, 20, 60), vel: V(), yaw: 0, speed: 0, turn: 0, rest: false, still: 0, dustAt: 0, on: null, hi: 0 }, look = { yaw: 0, pitch: -.10, dist: 7, zoom: 1, lift: 0, held: 0, side: 1 };
const fairy = new Fairy(undefined, saved.on), guide = new Dragonfly(), folk = new Folk(W, saved); let life = null; const houses = [], places = [];
const keys = new Set(), stick = { x: 0, y: 0, up: 0 }, game = { phase: 'load', land: 0, t: 0, k: 0, build: null, mode: null }; // mode: what she has stopped to do
const THERE = new Set(['fly', 'build', 'play', 'dress', 'gift']); // the phases in which she is out in the lands
const down = (...k) => k.some(x => keys.has(x)) ? 1 : 0;
function input() {
  const on = game.phase === 'fly'; if (!on) return { go: 0, side: 0, up: 0, turn: 0, fast: 0 };
  return { go: clamp(down('Space', 'KeyW') - down('KeyS') + (stick.y || 0), -1, 1), side: down('KeyD') - down('KeyA'), up: clamp(down('ArrowUp', 'KeyE') - down('ArrowDown', 'KeyQ') + stick.up, -1, 1), turn: clamp(down('ArrowLeft') - down('ArrowRight') - (stick.x || 0), -1, 1), fast: down('ShiftLeft', 'ShiftRight') };
}
let rip = 0; const ring = (x, z, a = 1) => U.uRip.value[rip++ % RN].set(x, z, U.uTime.value, a);
const say = (what, p) => { if (what === 'ring') { if (W.water(p.x, p.z) != null) { ring(p.x, p.z, 1.2); setTimeout(() => ring(p.x, p.z, .8), 200); } return; } if (what === 'hello') { if (game.phase !== 'fly') return; sparks.burst(p, 16, Math.random() < .5 ? PINK : GOLD, 1, 2.6); if (fly.hi < -2) fly.hi = 1.5; } const d = p.distanceTo(U.uEye.value); if (d < 90 && game.phase !== 'home') sound.near(what, clamp(1 - d / 90)); };
function flight(dt) {
  const k = input(), t = U.uTime.value, ease = (a, b, r) => a + (b - a) * (1 - Math.exp(-dt * r)), moving = Math.abs(k.go) + Math.abs(k.side) > .05;
  fly.turn = ease(fly.turn, k.turn, 5); if (!(fly.rest && fly.on?.who?.carries)) look.yaw += fly.turn * dt * 1.55; /* on somebody's back, it is the animal that turns */ if (moving && t - look.held > .6) look.pitch = ease(look.pitch, -.08, .5);
  const fwd = dir(look.yaw), right = V(-fwd.z, 0, fwd.x), top = k.fast ? 25 : 14, want = fwd.clone().multiplyScalar(Math.cos(look.pitch) * k.go * top).addScaledVector(right, k.side * top * .7); want.y = Math.sin(look.pitch + .08) * k.go * top + k.up * (k.fast ? 14 : 9.5);
  if (want.length() > top) want.setLength(top);
  const low = fly.pos.y - Math.max(W.y(fly.pos.x, fly.pos.z), W.water(fly.pos.x, fly.pos.z) ?? -99), idle = !moving && !k.up, mount = idle && fly.rest && fly.on?.who || null;
  if (idle) { const probe = fly.pos.clone(); probe.y -= .55; const h = W.collide(probe, .80, -1, mount); if (h && h.n.y > .6 && !h.s.water) want.y = -1.5; else if (h?.s.water) want.y = 1.2; } else if (moving && low < 1.9 && k.up >= 0) want.y = Math.max(want.y, (1.9 - low) * 4); // she skims the ground, and settles on it when she stops
  const r = Math.hypot(fly.pos.x, fly.pos.z), rim = smooth(EDGE - 26, EDGE + 4, r); if (rim > 0) { const o = V(fly.pos.x / r, 0, fly.pos.z / r), out = Math.max(0, want.dot(o)); want.addScaledVector(o, -out * rim - rim * 7); } if (fly.pos.y > TOP) want.y = Math.min(want.y, (TOP - fly.pos.y) * 1.5);
  fly.vel.lerp(want, 1 - Math.exp(-dt * (moving || k.up ? 2.3 : 1.7))); fly.pos.addScaledVector(fly.vel, dt);
  const hit = W.collide(fly.pos, .80, fly.vel.y, mount); if (hit) { const vn = fly.vel.dot(hit.n); if (vn < 0) fly.vel.addScaledVector(hit.n, -vn); if (hit.s.water && t - fly.dustAt > .1) { fly.vel.y = Math.max(fly.vel.y, 2.5); ring(fly.pos.x, fly.pos.z, 1.2); sound.drop(); fly.dustAt = t; } }
  fly.rest = !!hit && hit.n.y > .6 && idle && !hit.s.water && fly.vel.length() < 2.4; fly.still = fly.rest ? fly.still + dt : 0; if (fly.rest) fly.vel.multiplyScalar(Math.exp(-dt * 8)); fly.on = fly.rest ? hit.s : null;
  fly.speed = fly.vel.length(); if (moving || Math.abs(k.turn) > .1) fly.yaw += Math.atan2(Math.sin(look.yaw - fly.yaw), Math.cos(look.yaw - fly.yaw)) * (1 - Math.exp(-dt * 5));
  const wy = W.water(fly.pos.x, fly.pos.z); if (wy != null && fly.pos.y - wy < 2.7 && fly.speed > 3 && t - (fly.ringAt || 0) > .28) { fly.ringAt = t; ring(fly.pos.x, fly.pos.z, .8); if (Math.random() < .3) sound.drop(); }
  look.lift = ease(look.lift, clamp(fly.vel.y / 14, -1, 1), 2.2); if (k.go || k.up || k.turn) told(k); sound.wings(fly.rest ? 0 : .35 + .65 * clamp(fly.speed / 16)); return k;
}
function chase(dt, snap) { // the eye, over her shoulder
  const p = look.pitch + look.lift * .20, d = V(Math.sin(look.yaw) * Math.cos(p), Math.sin(p), Math.cos(look.yaw) * Math.cos(p)), right = V(-Math.cos(look.yaw), 0, Math.sin(look.yaw)), o = fly.pos.clone().add(V(0, .75, 0)), thin = clamp(cam.aspect * .85, .3, 1), full = 6.7 * look.zoom * (1 + (1 - thin) * .45), back = d.clone().multiplyScalar(-1).addScaledVector(right, .17 * thin).add(V(0, .13, 0)); let far = full;
  for (let i = 1; i <= 12; i++) { const s = full * i / 12, q = o.clone().addScaledVector(back, s), c = q.clone(), h = W.collide(c, .75, -1); if (h && (h.who || !h.s.top && !h.s.ground) && c.distanceToSquared(q) > .0004) { far = Math.max(1.6, s - full / 12); break; } }
  look.dist = snap ? far : look.dist + (far - look.dist) * (1 - Math.exp(-dt * (far < look.dist ? 12 : 1.8))); const at = o.clone().addScaledVector(back, look.dist), g = Math.max(W.y(at.x, at.z), W.water(at.x, at.z) ?? -99) + .55; if (at.y < g) at.y = g;
  return { pos: at, to: o.clone().addScaledVector(d, 7).addScaledVector(right, .55 * thin), fov: 56 + 6 * clamp(fly.speed / 25) };
}
const pose = { pos: V(), to: V(), fov: 56 }; let first = true;
function see(p, k = 1) { pose.pos.lerp(p.pos, k); pose.to.lerp(p.to, k); pose.fov = lerp(pose.fov, p.fov, k); cam.position.copy(pose.pos); cam.fov = pose.fov; cam.lookAt(pose.to); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); U.uEye.value.copy(cam.position); }

// ---------------------------------------------------------------- the first page: three pictures on one sheet
const page = { near: 1, r: [0, 0, 0], box: [], views: [] };
const VIEW = [[49, 4, 6, 0, 24, 16, 58], [48, 8, 8, 0, -4, 9, 42], [54, 8.5, 7.5, 0, -5, 15, 50]], LIVED = [[43, -7, 8, 0, 1.4, 6.2, 50], [50, 9, 8.5, 0, -2, 9.5, 46], [45, -11, 9, 0, 2.6, 7.6, 48]]; // eye, what it looks at (each along, aside, up), lens
function views() { return LANDS.map((l, i) => { const [f, s, h, tf, ts, th, fov] = (houses[i].built ? LIVED : VIEW)[i], a = W.along(i, f, s), b = W.along(i, tf, ts); a.y = W.y(a.x, a.z) + h; b.y = 5.2 + th; return { pos: a, to: b, fov }; }); }
const pane = { h: innerHeight }; // the page's height: on a home screen, an iPhone says the window is shorter than the screen it fills
const inset = k => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(k)) || 0; // room for the clock and the home bar, where the game has the whole screen
function layout() {
  const w = innerWidth, h = pane.h, tall = w < h * 1.05, head = tall ? h * .15 + inset('--over') * .8 : h * .23 + inset('--over') * .5, foot = tall ? 40 + inset('--under') : h * .13; page.box = LANDS.map((_, i) => tall ? [w * .5, head + (h - head - foot) * (i + .5) / 3, w * .47, (h - head - foot) / 6 * .98] : [w * (.5 + (i - 1) * .325), head + (h - head - foot) * .47, w * .170, (h - head - foot) * .54]);
  document.querySelectorAll('#home button').forEach((b, i) => { const [x, y, a, c] = page.box[i]; Object.assign(b.style, { left: `${x - a}px`, top: `${y - c}px`, width: `${a * 2}px`, height: `${c * 2 + (tall ? 0 : 34)}px` }); });
}
// she lives on the sheet, not in one of its pictures: she flies above them to whichever you point at, and down into the one you choose
const sheet = new THREE.Scene(), lens = new THREE.PerspectiveCamera(25, 1, .1, 400), HIGH = V(0, 3000, 0), UP = V(0, 1, 0), fay = { x: 0, y: 0, vx: 0, vy: 0, yaw: -.45, near: 1, tint: [0, 1, 0], wait: 0, dust: 0 };
const upright = () => innerWidth < pane.h * 1.05, perUnit = () => { const c = page.box[1][3]; return (upright() ? Math.min(c * .98, 150) : Math.min(c * .56, 175)) / 2.05; }; // px for one unit of her
const perch = i => { const [x, y, a, c] = page.box[i]; return upright() ? [x + a * .60, y - c * .06] : [x + a * .56, y - c * .34]; };
function flit(dt) {
  const t = U.uTime.value, e = (a, b, r) => a + (b - a) * (1 - Math.exp(-dt * r)), [px, py] = perch(page.near), big = Math.max(innerWidth, pane.h);
  if (fay.near !== page.near) { fay.near = page.near; if (upright()) fay.vx -= big * .22; else fay.vy -= big * .16; } // never in a straight line
  if (touch && !calm && page.born > 3 && (fay.wait += dt) > 9) { fay.wait = 0; page.near = (page.near + 1) % 3; } // with nothing to point with, she goes and looks for herself
  const dx = px + Math.sin(t * .5) * 7 - fay.x, dy = py + Math.sin(t * .8) * 6 - fay.y, far = Math.hypot(dx, dy) + .001, want = Math.min(big * .62, far * 2.6) / far;
  fay.vx = e(fay.vx, dx * want, 4.5); fay.vy = e(fay.vy, dy * want, 4.5); fay.x += fay.vx * dt; fay.y += fay.vy * dt;
  const u = perUnit(), s = Math.hypot(fay.vx, fay.vy) / u, k = smooth(.5, 3, Math.abs(fay.vx) / u), yaw = lerp(-.45 + Math.sin(t * .3) * .25, Math.sign(fay.vx) * 1.2, k), was = fay.yaw; fay.yaw = e(fay.yaw, yaw, 5); LANDS.forEach((_, i) => { fay.tint[i] = e(fay.tint[i], +(i === page.near), 2.5); });
  fairy.pose(dt, { t, go: clamp(.12 + Math.abs(fay.vx) / u * .10), vy: clamp(-fay.vy / u / 12, -1, 1), turn: clamp((fay.yaw - was) / dt * .35, -1, 1), look: s < 1.5 ? .3 * Math.sin(t * .6) : 0, wave: s < 1 && Math.sin(t * .45) > .82 });
  if (s > 1.6 && (fay.dust += dt * (5 + s * 2.5)) > 1) { fay.dust %= 1; above(0); sparks.emit(fairy.root.position.clone().add(V((Math.random() - .5) * .7, Math.random() * .8 - .3, -.2)), V(fay.vx / u * .15, -fay.vy / u * .15, 0), dust(), .06 + Math.random() * .07, .9 + Math.random() * .9, -.7); }
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
// put her where she is on the sheet (k = 0), where the eye behind her sees her in flight (k = 1), or on her way from one to the other
function above(k, b) {
  const w = innerWidth, h = pane.h, half = a => Math.tan(a * Math.PI / 360), R = fairy.root; let x = fay.x, y = fay.y, u = perUnit(); lens.fov = 25; lens.position.copy(HIGH); lens.quaternion.identity();
  if (k > 0) { const p = fly.pos.clone().applyMatrix4(cam.matrixWorldInverse), d = Math.max(1, -p.z), q = half(cam.fov); x = lerp(x, b[0] + p.x / (d * q * cam.aspect) * b[2], k); y = lerp(y, b[1] - p.y / (d * q) * b[3], k); u *= Math.pow(1.12 / (d * q) * b[3] / u, k); lens.fov = lerp(25, cam.fov, k); lens.position.copy(cam.position); lens.quaternion.slerp(cam.quaternion, k); }
  lens.aspect = w / h; lens.updateProjectionMatrix(); lens.updateMatrixWorld(); const s = lerp(1, 1.12, k), q = half(lens.fov), d = s / (u * q) * h / 2;
  R.position.set((x / w * 2 - 1) * d * q * lens.aspect, (1 - y / h * 2) * d * q, -d).applyMatrix4(lens.matrixWorld); R.quaternion.copy(lens.quaternion).multiply(qa.setFromAxisAngle(UP, fay.yaw)).slerp(qb.setFromAxisAngle(UP, fly.yaw), k); R.scale.setScalar(s);
}
const over = (k, b) => ({ scene: sheet, cam: lens,
  wear() { above(k, b); sheet.add(fairy.root, sparks.mesh); fairy.root.visible = true; const p = fairy.root.position, land = game.land, m = game.phase === 'home' ? 0 : k; light(fay.tint.map((x, i) => lerp(x, +(i === land), m))); U.uPage.value.y = 1 - k; U.uEye.value.copy(lens.position); U.uLamp.value[0].set(p.x, p.y + .4, p.z, .75 * dusk); lifted(true, fairy.sheens, sparks.mesh.material); },
  off() { scene.add(fairy.root, sparks.mesh); lifted(false, fairy.sheens, sparks.mesh.material); U.uPage.value.y = 0; U.uEye.value.copy(cam.position); } });
const full = () => [innerWidth / 2, pane.h / 2, innerWidth / 2, pane.h / 2];

// ---------------------------------------------------------------- shadows fall once, and again when a house changes
const size = touch ? 2048 : 4096, shadowRT = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); shadowRT.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
const sunCam = new THREE.OrthographicCamera(-232, 232, 232, -232, 1, 900); sunCam.position.copy(U.uSun.value).multiplyScalar(450); sunCam.lookAt(0, 0, 0); sunCam.updateMatrixWorld(); U.uShadow.value = shadowRT.depthTexture; U.uShadowMat.value.multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse);
let stale = false; function shadows() { stale = false; const e = U.uEye.value.clone(); renderer.autoClear = true; renderer.setRenderTarget(shadowRT); renderer.render(W.shadow, sunCam); renderer.setRenderTarget(null); U.uEye.value.copy(e); }

// ---------------------------------------------------------------- lamps: the nearest few shine
const glows = []; let glowAt = -1;
function shine(t) {
  if (t > glowAt || t < glowAt - 1) { glowAt = t + .25; glows.length = 0; for (const h of houses) for (const l of h.lamps()) glows.push(l); for (const g of W.glows || []) glows.push({ p: g.p, c: g.c, k: .34, d: 1.0 }); const e = game.phase === 'fly' ? fly.pos : cam.position; for (const g of glows) g.far = g.p.distanceTo(e); glows.sort((a, b) => a.far - b.far); }
  for (let i = 0; i < LN; i++) { const l = U.uLamp.value[i], c = U.uLampC.value[i]; if (!i) { l.set(fly.pos.x, fly.pos.y + .4, fly.pos.z, .75 * dusk); c.set(1, .82, .55); continue; } const g = glows[i - 1]; if (!g) { l.w = 0; continue; } l.set(g.p.x, g.p.y, g.p.z, lerp(g.k, g.d, dusk) * smooth(95, 60, g.far) * (1 + .05 * Math.sin(t * 7 + i * 3))); c.set(...g.c); }
}

// ---------------------------------------------------------------- one frame
const dew = []; let where = -1;
function step(dt) {
  U.uTime.value += dt; const t = U.uTime.value; game.t += dt; dusk += clamp((saved.dusk ? 1 : 0) - dusk, -dt * .45, dt * .45); const ph = game.phase; if (ph === 'load') return;
  if (ph !== 'fly') { fly.rest = false; fly.on = null; } // she has got down
  if (ph === 'fly') { const k = flight(dt); see(chase(dt), first ? 1 : 1 - Math.exp(-dt * 9)); first = false; fairy.root.position.copy(fly.pos); fairy.root.rotation.y = fly.yaw; const sl = clamp(fly.vel.dot(dir(fly.yaw)) / 14, -.3, 1), pal = life?.pal; fly.hi -= dt; const to = pal ? Math.atan2(pal.pos.x - fly.pos.x, pal.pos.z - fly.pos.z) - fly.yaw : 0; fly.look = lerp(fly.look || 0, pal && fly.speed < 8 ? clamp(Math.atan2(Math.sin(to), Math.cos(to)), -1, 1) : fly.rest ? .5 * Math.sin(t * .5) : 0, 1 - Math.exp(-dt * 5)); fairy.pose(dt, { t, go: Math.max(0, sl), vy: clamp(fly.vel.y / 9.5, -1, 1), turn: fly.turn + k.side * -.7, rest: fly.rest, sit: fly.still > (fly.on?.who ? .5 : 3.2), look: fly.look, wave: fly.hi > 0 }); }
  else if (ph === 'build') { const b = game.build, h = b.house; b.az += b.vaz * dt; b.vaz *= Math.exp(-dt * 4); b.az = clamp(b.az, -h.swing, h.swing); const g = b.view, hh = (pane.h - shelfH()) / pane.h, dist = g.dist * b.zoom * Math.max(1, 1.12 * hh * pane.h / innerWidth) / Math.max(.45, hh) * .74, to = g.to; let el = b.el; for (let i = 9; i <= 24; i++) { const r = dist * i / 24 * Math.cos(el), x = to.x + Math.sin(b.az + h.land.yaw) * r, z = to.z + Math.cos(b.az + h.land.yaw) * r; el = Math.max(el, Math.min(.75, Math.atan2(W.y(x, z) + 2 - to.y, r))); } /* over a rise in the ground */ const c = V(Math.sin(b.az) * Math.cos(el), Math.sin(el), Math.cos(b.az) * Math.cos(el)).applyAxisAngle(V(0, 1, 0), h.land.yaw); let far = dist; for (let i = 13; i <= 24; i++) { const a = to.clone().addScaledVector(c, dist * i / 24), q = a.clone(), x = W.collide(q, 1.6, -1); if (x && !x.s.ground && !x.s.top && !x.s.water && Math.hypot(q.x - a.x, q.z - a.z) > .05) { far = dist * (i - 1) / 24; break; } } see({ pos: to.clone().addScaledVector(c, far), to, fov: 40 }, 1 - Math.exp(-dt * 3.2)); const ey = cam.position; ey.y = Math.max(ey.y, W.y(ey.x, ey.z) + 1.2); if (Math.abs(b.az) > .3) b.side = b.az > 0 ? -1 : 1; const s = V(b.side * g.dist * .27, 1 + Math.sin(t * .8) * .3, g.dist * .17).applyAxisAngle(V(0, 1, 0), h.land.yaw + b.az * .8).add(to); fly.vel.copy(s).sub(fly.pos).multiplyScalar(1.6).clampLength(0, 14); fly.pos.addScaledVector(fly.vel, dt); b.glad = Math.max(0, (b.glad || 0) - dt); const f = (b.glad ? cam.position : h.at).clone().sub(fly.pos), q = Math.atan2(f.x, f.z) + (b.glad ? .25 : -.8) * b.side; fly.yaw += Math.atan2(Math.sin(q - fly.yaw), Math.cos(q - fly.yaw)) * (1 - Math.exp(-dt * 4)); fairy.root.position.copy(fly.pos); fairy.root.rotation.y = fly.yaw; fairy.pose(dt, { t, go: clamp(fly.vel.length() / 16), vy: 0, turn: 0, look: b.glad ? 0 : -.4 * b.side, wave: b.glad > .3 && b.glad < 1.7 }); sound.wings(.3); fly.speed = 1; }
  else if (game.mode) stage(dt, t);
  else { // on the sheet, or on the way in or out
    if (ph === 'home') { fly.pos.copy(HIGH); fly.speed = 0; flit(dt); } else fairy.pose(dt, { t, go: .12 + .5 * Math.sin(Math.PI * game.k), vy: 0, turn: 0, look: 0 }); }
  if (THERE.has(ph)) { fairy.root.rotation.set(0, fly.yaw, 0); fairy.root.scale.setScalar(1.12); } foot += ((ph === 'build' || ph === 'play' || ph === 'dress' ? shelfH() : ph === 'gift' && $('gift').classList.contains('on') ? $('gift').offsetHeight + 30 : 0) - foot) * (1 - Math.exp(-dt * 7));
  U.uFly.value.copy(fly.pos); { const b = ph === 'build' ? game.build.view : game.mode?.view, q = U.uPart.value; if (b) q.set(b.to.x, b.to.y, b.to.z, lerp(q.w, 7 + b.dist * .1, 1 - Math.exp(-dt * 2))); else q.set(fly.pos.x, fly.pos.y, fly.pos.z, 2.5); U.uClear.value += ((b ? 1 : 0) - U.uClear.value) * (1 - Math.exp(-dt * 3)); } W.hush = ph === 'build' ? game.build.house.at : game.mode ? game.mode.view?.to || fly.pos : null; if (life) { life.update(dt, t, fly, U.uEye.value, say); look.yaw += life.swung; } guide.update(dt, t, fly, goal(), game.mode?.view?.to || game.build?.view.to); folk.update(dt, t, fly, U.uEye.value, say, (p, r) => sparks.emit(p.clone().add(V((Math.random() - .5) * 2.4 * r, Math.random() * 2.2, (Math.random() - .5) * 2.4 * r)), V((Math.random() - .5) * .3, 1.1 + Math.random() * 1.6, (Math.random() - .5) * .3), Math.random() < .5 ? GOLD : WHITE, .22 + Math.random() * .24, 1.6 + Math.random() * 1.6, .1), game.mode?.busy); for (const p of places) p.update(dt, t, fly, app, game.mode === p);
  if (fly.speed > 1.5 && ph === 'fly' && Math.random() < dt * (6 + fly.speed * 1.6)) sparks.emit(fly.pos.clone().add(V((Math.random() - .5) * .7, Math.random() * .8, (Math.random() - .5) * .7)), fly.vel.clone().multiplyScalar(.18), dust(), .07 + Math.random() * .10, 1 + Math.random() * 1.2, -.7); sparks.update(dt);
  for (const h of houses) h.update(dt, t);
  if (ph === 'fly') {
    for (const c of W.clocks) if (t - c.t > 9 && c.p.distanceTo(fly.pos) < c.R + 1.6) { c.t = t; sound.near('puff', 1); for (let i = 0; i < 26; i++) { const a = Math.random() * TAU, y = Math.random() * 1.6 - .6, d = V(Math.cos(a), y, Math.sin(a)).normalize(); sparks.emit(c.p.clone().addScaledVector(d, c.R), d.multiplyScalar(1.4).add(fly.vel.clone().multiplyScalar(.25)).add(V(0, 1, 0)), WHITE, .22 + Math.random() * .2, 2.4 + Math.random() * 2.4, .35); } }
    for (const d of dew) { if (d.gone) { if (t > d.gone) { d.gone = 0; d.m.visible = true; } continue; } if (d.m.position.distanceTo(fly.pos) < 1.75) { d.gone = t + 50; d.m.visible = false; sound.dew(); sparks.burst(d.m.position, 14, [.80, .96, 1], .3, 2.2); } }
    const w = weigh(fly.pos.x, fly.pos.z), l = w.indexOf(Math.max(...w)); if (w[l] > .8 && l !== where) { where = l; $('where').textContent = LANDS[l].name; $('where').classList.remove('on'); void $('where').offsetWidth; $('where').classList.add('on'); } sound.place(w, fly.pos.distanceTo(FALL), Math.hypot(fly.pos.x, fly.pos.z), dusk);
    const h = houses.find(h => Math.hypot(h.at.x - fly.pos.x, h.at.z - fly.pos.z) < h.wide + 19 && fly.pos.y < 34), p = folk.near, q = places.find(q => Math.hypot(q.at.x - fly.pos.x, q.at.z - fly.pos.z) < q.reach && fly.pos.y - q.at.y < 13); offer(p ? { id: p.id, label: saved.met[p.id] ? `See ${p.name} again` : `Meet ${p.name}`, go: () => meet(p) } : q ? { id: q.id, label: q.name, go: () => play(q) } : h ? { id: h.land.id + h.built, label: h.built ? 'Change the house' : 'Build a house', go: () => enter(h) } : null);
  }
}
const vp = new THREE.Vector4();
function draw() {
  if (stale) shadows(); const ph = game.phase, f = painter.final.u, { W: w, H: h } = painter, sx = w / innerWidth, sy = h / pane.h; if (ph === 'load') { f.uVeil.value = 1; return; }
  const t = U.uTime.value;
  if (THERE.has(ph)) { const g = weigh(U.uEye.value.x, U.uEye.value.z); for (let i = 0; i < 3; i++) air[i] = lerp(g[i], air[i], .94); light(air); shine(t); W.cull(cam.position); cam.aspect = innerWidth / pane.h; if (foot > .5) cam.setViewOffset(innerWidth, pane.h, 0, foot * .5, innerWidth, pane.h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); f.uHome.value = 0; painter.render([{ scene, cam }]); return; }
  // several pictures on the sheet
  const shots = [], k = smooth(0, 1, game.k), spots = f.uSpot.value; cam.clearViewOffset();
  LANDS.forEach((l, i) => { const mine = ph !== 'home' && i === game.land, r = page.r[i]; const b = mine ? page.box[i].map((x, j) => lerp(x, full()[j] * (j > 1 ? 1 : 1), k)) : page.box[i]; spots[i].set(b[0] / innerWidth, 1 - b[1] / pane.h, b[2] / innerWidth, b[3] / pane.h); f.uOpen.value[i] = mine ? 1 + k * k * 1.6 : r; if (r > .01 || mine) shots.push({ i, b, mine }); });
  f.uHome.value = 1; shots.sort((a, b) => a.mine - b.mine); fairy.root.visible = guide.root.visible = false;
  painter.render(shots.map(({ i, b, mine }) => ({ scene, cam, box: [(b[0] - b[2]) * sx, h - (b[1] + b[3]) * sy, b[2] * 2 * sx, b[3] * 2 * sy], wear() {
    const v = page.views[i], c = mine ? chase(0, true) : null, a = Math.sin(t * .13 + i * 2) * .045, q = v.pos.clone().sub(v.to).applyAxisAngle(V(0, 1, 0), a).add(v.to), asp = b[2] / b[3]; cam.aspect = asp; const vf = v.fov * (asp > 1.4 ? .68 : 1); cam.fov = lerp(vf, c ? c.fov : vf, c ? k : 0); cam.position.copy(q); const to = v.to.clone(); if (c) { cam.position.lerp(c.pos, k); to.lerp(c.to, k); } cam.lookAt(to); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); U.uEye.value.copy(cam.position); U.uClear.value = 1 - (c ? k : 0); if (c) U.uPart.value.set(to.x, to.y, to.z, lerp(6, 2.5, k)); else U.uPart.value.set(v.to.x, v.to.y, v.to.z, 6); pose.pos.copy(cam.position); pose.to.copy(to); pose.fov = cam.fov;
    light(LANDS.map((_, j) => +(i === j))); shine(t); W.cull(cam.position); guide.root.visible = ph !== 'home'; } })), over(ph === 'home' ? 0 : k, shots.find(s => s.mine)?.b));
  fairy.root.visible = guide.root.visible = true;
}

// ---------------------------------------------------------------- from the sheet into a picture, and back
function choose(i) { if (game.phase !== 'home') return; sound.start(); sound.open(); game.land = page.near = i; game.phase = 'open'; game.k = 0; const l = LANDS[i], s = W.along(i, 42, i === 1 ? 5 : -5); fly.from = fly.pos.clone(); s.y = W.y(s.x, s.z) + 7; fly.pos.copy(s); fly.vel.set(0, 0, 0); fly.yaw = look.yaw = l.yaw + Math.PI; look.pitch = -.08; look.zoom = 1; look.lift = 0; guide.pos.copy(s).add(V(3, 6, 3)); air.fill(0); air[i] = 1; where = i; $('home').classList.remove('on'); canvas.focus({ preventScroll: true }); }
function home() { if (game.phase === 'build') leave(); if (game.mode) unstage(); if (game.phase !== 'fly') return; const w = weigh(fly.pos.x, fly.pos.z); game.land = w.indexOf(Math.max(...w)); page.views = views(); page.near = fay.near = game.land; [fay.x, fay.y] = perch(game.land); fay.vx = fay.vy = fay.wait = 0; fay.yaw = -.45; fay.tint = LANDS.map((_, i) => +(i === game.land)); game.phase = 'close'; game.k = 1; offer(null); body.classList.remove('flying'); sound.wings(0); sound.settle(); keys.clear(); }
function turn(dt) {
  const ph = game.phase; if (ph === 'home') { for (let i = 0; i < 3; i++) page.r[i] = Math.min(1, page.r[i] + dt * .8 * (page.born > i * .35 ? 1 : 0)); page.born += dt; }
  if (ph === 'open') { game.k = Math.min(1, game.k + dt / (calm ? .5 : 2.5)); for (let i = 0; i < 3; i++) if (i !== game.land) page.r[i] = Math.max(0, page.r[i] - dt * 2.2); if (game.k >= 1) { game.phase = 'fly'; first = true; body.classList.add('flying'); hints(); } }
  if (ph === 'close') { game.k = Math.max(0, game.k - dt / (calm ? .4 : 1.9)); if (game.k <= 0) { game.phase = 'home'; page.r = page.r.map((_, i) => +(i === game.land)); page.born = 0; $('home').classList.add('on'); stamps(); sound.place([.34, .33, .33], 999, 99, dusk, true); } }
}
const stamps = () => document.querySelectorAll('#home button').forEach((b, i) => { b.classList.toggle('done', houses[i].built); });

// ---------------------------------------------------------------- building
let offered = null; function offer(o) { const was = offered; offered = o; if (o?.id === was?.id && o?.label === was?.label) return; const b = $('build'); b.classList.toggle('on', !!o); b.tabIndex = o ? 0 : -1; if (o) $('buildw').textContent = o.label; }
const shelfH = () => $('shelf').offsetHeight + 8; let foot = 0; // how much of the page, from the bottom, is covered
// where the red dragonfly would like to take her: a house to build, then somebody to meet, then something to try
function goal() { const near = a => a.sort((a, b) => a.distanceTo(fly.pos) - b.distanceTo(fly.pos))[0]; return near(LANDS.map((l, i) => houses[i].built ? null : houses[i].at.clone().add(V(0, 1, 0)).addScaledVector(l.front, 20)).filter(Boolean)) || near(folk.all.filter(p => !saved.met[p.id]).map(p => p.home)) || near(places.filter(p => !saved.tried[p.id + p.land]).map(p => p.at)) || near(folk.all.filter(p => folk.gift(p)).map(p => p.home)); }
function enter(h) {
  if (game.phase !== 'fly' || !h) return; offer(null); keys.clear(); const fresh = !h.built; game.phase = 'build'; body.classList.add('building'); game.build = { house: h, az: .30, el: .13, vaz: 0, zoom: 1, view: h.view(), side: Math.sin(Math.atan2(fly.pos.x - h.at.x, fly.pos.z - h.at.z) - h.land.yaw) < 0 ? -1 : 1 };
  if (fresh) { h.begin(); sparks.burst(h.mid(), 70, GOLD, h.wide, 7); sound.grow(); keep(h); } tab = 0; game.build.view = h.view(); shelf(h); stale = true;
}
function leave() { const h = game.build?.house; if (!h) return; game.phase = 'fly'; game.build = null; body.classList.remove('building'); look.yaw = Math.atan2(h.at.x - fly.pos.x, h.at.z - fly.pos.z); look.pitch = 0; look.zoom = 1.25; fairy.twirl(); sound.settle(); stamps(); canvas.focus({ preventScroll: true }); if (houses.every(h => h.built) && !saved.all) { saved.all = 1; save(); sound.finale(); } }
const keep = h => { saved.houses[h.land.id] = h.state; save(); };
let tab = 0;
function shelf(h) {
  trayed = null; fit({ tabs: true, any: 'Surprise me', row: '' }); const kit = KITS[h.land.id], tabs = $('tabs'), row = $('row'); tab = Math.min(tab, kit.length - 1); tabs.textContent = '';
  kit.forEach((p, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.textContent = p.name; b.setAttribute('aria-selected', i === tab); b.onclick = () => { tab = i; game.build.view = h.view(p.key); game.build.zoom = 1; shelf(h); tabs.children[i].focus({ preventScroll: true }); sound.tick(); }; tabs.append(b); }); tabs.children[tab].scrollIntoView({ block: 'nearest', inline: 'center' });
  const p = kit[tab], chosen = v => p.many ? (h.state[p.key] || []).includes(v) : h.state[p.key] === v; row.textContent = ''; row.scrollLeft = 0; row.setAttribute('aria-label', p.name);
  const have = p.options.filter(o => House.own(h.i, p.key, o.id));
  for (const o of have) {
    const b = choice(o, chosen(o.id), c => picture(h, p.key, o.id, c));
    b.onclick = () => { if (p.many) { const a = new Set(h.state[p.key] || []); a.has(o.id) ? a.delete(o.id) : a.add(o.id); h.set(p.key, [...a], o.id); } else h.set(p.key, o.id); have.forEach((o, i) => row.children[i].setAttribute('aria-pressed', chosen(o.id))); keep(h); stale = true; const at = h.last || h.mid(); sparks.burst(at, 26, GOLD, 1.4, 4); sound.place1(); game.build.glad = 2.4; if (Math.random() < .3) fairy.twirl(); }; row.append(b);
  }
  if (p.key === 'gift' && have.length < p.options.length) more(have.length ? 'The other fairies have more to give.' : 'The other fairies have presents for your house. Look for a glimmer.');
}
// a colour or a small picture, with its name
function choice(o, on, paint) {
  const b = document.createElement('button'); b.type = 'button'; b.className = o.col ? 'dab' : 'pic'; if (on != null) b.setAttribute('aria-pressed', on); b.title = o.name;
  if (o.col) { b.innerHTML = '<svg viewBox="0 0 60 60" aria-hidden="true"><path filter="url(#worn)" d="M9 17C18 6 42 5 51 15c6 11 5 24-3 32-11 8-28 7-37-1C3 38 3 26 9 17z"/></svg>'; b.firstChild.style.color = `rgb(${o.col.map(x => Math.round(x * 255))})`; }
  else { const c = document.createElement('canvas'); c.width = c.height = 168; if (o.id === 'none') { const x = c.getContext('2d'); x.strokeStyle = 'rgba(70,60,50,.35)'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(58, 110); x.quadraticCurveTo(86, 80, 110, 58); x.stroke(); } else paint(c); b.append(c); }
  const n = document.createElement('span'); n.textContent = o.name; b.append(n); return b;
}
const more = text => { const p = document.createElement('p'); p.textContent = text; $('row').append(p); };
function fit(d) { $('what').hidden = !d.title; $('what').textContent = d.title || ''; $('tabs').hidden = !d.tabs; $('tools').hidden = !d.paint; $('undo').hidden = !d.undo; $('any').hidden = !d.any; if (d.any) $('any').textContent = d.any; $('row').hidden = d.row == null; $('row').className = d.row || ''; }

// ---------------------------------------------------------------- the same shelf, for whatever else she has stopped to do
let trayed = null; const samples = new Map();
function tray(d) {
  const row = $('row'), at = trayed?.title === d.title ? row.scrollLeft : 0; trayed = d; fit({ ...d, any: d.any?.[0] }); $('shelf').setAttribute('aria-label', d.title || 'Clothes');
  if (d.tabs) { const tabs = $('tabs'); tabs.textContent = ''; for (const q of d.tabs) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.textContent = q.name; b.setAttribute('aria-selected', q.on); b.onclick = () => { q.go(); $('tabs').querySelector('[aria-selected="true"]').focus({ preventScroll: true }); }; tabs.append(b); } }
  if (d.paint) tools(d.paint); row.textContent = ''; if (!d.options) return; row.setAttribute('aria-label', d.title || 'Clothes');
  const mark = () => d.options.forEach((o, i) => row.children[i].setAttribute('aria-pressed', d.chosen(o)));
  for (const o of d.options) { const b = choice(o, d.act ? null : d.chosen(o), c => { const k = (d.title || '') + d.tab + o.id; let s = samples.get(k); if (!s) { s = document.createElement('canvas'); s.width = s.height = 168; portrait(d.sample(o), s); samples.set(k, s); } c.getContext('2d').drawImage(s, 0, 0); }); b.onclick = () => { d.pick(o); if (!d.act) mark(); }; row.append(b); }
  if (d.more) more(d.more); row.scrollLeft = at;
}
let strokes = null; // each brush is shown by a stroke of itself
function tools(s) {
  if (!strokes) { const p = new Sheet(), way = [[.055, .19], [.10, .12], [.15, .13], [.20, .17], [.25, .10]]; strokes = BRUSHES.map(({ id }, i) => { p.plain(); p.x.clearRect(0, 0, p.c.width, p.c.height); const go = (kind, size, c) => { Object.assign(p, { kind, size, col: c }); p.down(...way[0]); for (let k = 1; k < way.length; k++) for (let j = 1; j <= 5; j++) p.move(lerp(way[k - 1][0], way[k][0], j / 5), lerp(way[k - 1][1], way[k][1], j / 5)); p.up(); }; if (id === 'water') { go('soft', 1, COLORS[5].col); go('soft', 1, COLORS[5].col); } for (let k = id === 'sparkle' ? 5 : 1; k--;) go(id, { soft: 1, water: 0, thick: 1, pencil: 2 }[id] ?? 0, COLORS[[6, 0, 10, 8, 1, 5][i]].col); const c = document.createElement('canvas'); c.width = 138; c.height = 120; c.getContext('2d').drawImage(p.c, 0, 0, 290, 252, 0, 0, 138, 120); return c; }); p.tex.dispose(); }
  const box = $('tools'); box.textContent = ''; const mark = () => { for (const b of box.children) b.setAttribute('aria-pressed', b.on()); }, add = (name, cls, on, go, inner) => { const b = document.createElement('button'); b.type = 'button'; b.title = name; b.setAttribute('aria-label', name); b.className = cls; b.on = on; b.append(inner); b.onclick = () => { go(); mark(); sound.tick(); }; box.append(b); };
  BRUSHES.forEach((q, i) => { const c = document.createElement('canvas'); c.width = 138; c.height = 120; c.getContext('2d').drawImage(strokes[i], 0, 0); add(q.name, '', () => s.kind === q.id, () => { s.kind = q.id; }, c); }); ['Small', 'Middling', 'Big'].forEach((n, i) => { const d = document.createElement('i'); d.style.width = d.style.height = `${[8, 14, 22][i]}px`; add(n, i ? 'big' : 'big gap', () => s.size === i, () => { s.size = i; }, d); }); mark();
}

// ---------------------------------------------------------------- stopping to do something: the eye stands back from it, and she hovers beside it
const app = { sound, sparks, saved, save, fly, dust: s => s ? s.mote() : dust(), stale: () => { stale = true; }, hand(id, dip) { fairy.on.dip = dip; fairy.wear({ hand: id }); }, tray: () => game.mode?.tray && tray(game.mode.tray()) };
const toward = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
function stage(dt, t) {
  const m = game.mode, free = pane.h - foot, tall = innerWidth < free * 1.15, f = m.frame(tall), s = m.stand(tall, t), asp = innerWidth / pane.h; let tan = Math.tan((f.fov || 40) * Math.PI / 360), d = Math.max(f.h * pane.h / free, f.w / asp) / (2 * tan); if (d > f.room) { tan *= d / f.room; d = f.room; } m.view = { to: f.to, dist: d }; f.to.yaw = Math.atan2(f.dir.x, f.dir.z);
  see({ pos: f.to.clone().addScaledVector(f.dir, d), to: f.to, fov: Math.min(84, Math.atan(tan) * 360 / Math.PI) }, 1 - Math.exp(-dt * 3.6)); const g = cam.position, low = Math.max(W.y(g.x, g.z), W.water(g.x, g.z) ?? -99) + .5; if (g.y < low) { g.y = low; cam.lookAt(pose.to); cam.updateMatrixWorld(); U.uEye.value.copy(g); }
  fly.vel.copy(s.p).sub(fly.pos).multiplyScalar(2).clampLength(0, 14); fly.pos.addScaledVector(fly.vel, dt); fly.yaw = toward(fly.yaw, s.yaw, 1 - Math.exp(-dt * 4)); fairy.root.position.copy(fly.pos); fly.speed = 1; sound.wings(.3); fairy.pose(dt, { t, go: clamp(fly.vel.length() / 16), vy: 0, turn: 0, look: s.look || 0, nod: s.nod || 0, wave: !!s.wave }); m.go?.(dt, t); if (m.sheet && $('undo').disabled !== !m.sheet.back.length) $('undo').disabled = !m.sheet.back.length;
}
function stop(phase, m) { offer(null); keys.clear(); stick.x = stick.y = stick.up = 0; thumb = grab = null; $('stick').classList.remove('on'); $('hint').classList.remove('on'); game.phase = phase; game.mode = m; }
function unstage() { const m = game.mode; if (!m) return; m.leave?.(); game.mode = null; game.phase = 'fly'; body.classList.remove('building', 'painting', 'gifting'); W.motes.visible = true; $('gift').classList.remove('on'); if (fairy.on.hand !== saved.on.hand) app.hand(saved.on.hand); const a = m.home || m.at; look.yaw = m.back ?? (m.reach ? m.yaw + Math.PI : Math.atan2(a.x - fly.pos.x, a.z - fly.pos.z)); /* what she made is in view as she goes */ look.pitch = m.rise > .5 ? -.42 : -.05; look.zoom = 1.1; look.lift = 0; fairy.twirl(); sound.settle(); canvas.focus({ preventScroll: true }); }
function play(p) { if (game.phase !== 'fly') return; stop('play', p); body.classList.add('building'); body.classList.toggle('painting', !!p.sheet); W.motes.visible = !p.sheet; if (!saved.tried[p.id + p.land]) { saved.tried[p.id + p.land] = 1; save(); } p.enter(app); tray(p.tray()); sound.settle(); }
// how far the eye can stand back from something, in a direction, before there is anything in the way
function room(to, d, far) { let r = 0; for (let q = 1.4; q <= far; q += .6) { const p = to.clone().addScaledVector(d, q), c = p.clone(), h = W.collide(c, .7, -1); if (h && c.distanceToSquared(p) > .0004 || W.clocks.some(k => k.p.distanceTo(p) < k.R + 1.2)) break; r = q; } return r; }
const glare = d => .5 * Math.max(0, -d.dot(U.uSun.value) - .1); // it would rather not look into the sun
const turns = (from, n = 24) => Array.from({ length: n }, (_, i) => from + (i % 2 ? 1 : -1) * Math.ceil(i / 2) / n * TAU);

// ---------------------------------------------------------------- the others: she is given something
function meet(p) {
  const id = folk.gift(p); if (game.phase !== 'fly' || !id) return; const g = GIFTS[id], c = p.home.clone().add(V(0, .85, 0)); let best = null;
  turns(Math.atan2(fly.pos.x - c.x, fly.pos.z - c.z) + .9).forEach((a, i) => { for (const el of [.05, .30]) { const d = V(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)), right = V(Math.cos(a), 0, -Math.sin(a)), s = fly.pos.clone().sub(c).dot(right) < 0 ? -1 : 1, hers = c.clone().addScaledVector(right, s * 2.6), q = hers.clone(), to = c.clone().addScaledVector(right, s * 1.3).add(V(0, .12, 0)); W.collide(q, .9, -1); const r = room(to, d, 9.5), v = r / 9.5 - (q.distanceTo(hers) > .05 ? 1 : 0) - i * .008 - el * .3 - glare(d); if (!best || v > best.v) best = { v, d, a, s, right, hers, to, r }; } });
  const { d, a, s, right, hers, to } = best, face = k => { const q = right.clone().multiplyScalar(k * .85).add(V(d.x, 0, d.z).multiplyScalar(.62)); return Math.atan2(q.x, q.z); }, box = new THREE.Group(), it = present(id, fairy.look); { it.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(it, true), z = b.getSize(V()), k = 1.22 / Math.max(z.x * .92, z.y * .86, z.z * .8); it.position.copy(b.getCenter(V())).multiplyScalar(-k); it.scale.setScalar(k); box.add(it); box.scale.setScalar(.001); scene.add(box); }
  body.classList.add('gifting'); stop('gift', { at: p.home, home: p.home, who: p, id, t: 0, shown: 0, taken: false, busy: { who: p, yaw: face(s) }, frame: tall => ({ to, dir: d, w: tall ? 4.9 : 6.6, h: tall ? 4.4 : 3.5, fov: tall ? 50 : 36, room: Math.max(3.4, best.r) }), stand: (_, t) => ({ p: hers.clone().add(V(0, .10 * Math.sin(t * 1.5), 0)), yaw: face(-s), look: 0, nod: .05 }),
    go(dt, t) { this.t += dt; const m = this; if (m.t > .7 && !m.shown) { m.shown = 1; sound.gift(); sparks.burst(box.position, 26, GOLD, .6, 2.6); $('says').textContent = `${p.name} gives you ${g.a}.`; $('small').textContent = g.slot ? '' : houses.some(h => h.built) ? 'It is on the Gifts shelf, at any of your houses.' : 'When you build a house, it will be on the Gifts shelf.'; $('small').hidden = !!g.slot; $('no').hidden = !g.slot; $('yesw').textContent = g.slot ? 'Put it on' : 'Thank you'; $('gift').classList.add('on'); $('yes').focus({ preventScroll: true }); }
      const k = m.t < .7 ? 0 : 1 - Math.exp(-(m.t - .7) * 4) * Math.cos((m.t - .7) * 7), out = m.taken ? clamp(1 - (m.t - m.at1) * 3.2) : 1, to1 = to.clone().addScaledVector(d, .85).add(V(0, -.16 + .06 * Math.sin(t * 1.7), 0)); box.position.copy(m.taken ? to1.lerp(fly.pos, 1 - out) : to1); box.scale.setScalar(Math.max(.001, k * out)); box.rotation.y = a + .5 * Math.sin(m.t * .9) + (g.slot === 'wings' ? .2 : -.3); if (m.shown && !m.taken && Math.random() < dt * 5) sparks.emit(box.position.clone().add(V((Math.random() - .5) * 1.6, (Math.random() - .5) * 1.4, (Math.random() - .5) * 1.6)), V(0, .5, 0), GOLD, .10 + Math.random() * .1, 1.2, .1); if (m.taken && m.t - m.at1 > m.linger) unstage(); },
    take(wear) { if (this.taken) return; this.taken = true; this.at1 = this.t; this.linger = wear ? 2.4 : 1.1; $('gift').classList.remove('on'); if (!saved.gifts.includes(id)) saved.gifts.push(id); folk.given(p); if (wear) { saved.on[g.slot] = id; setTimeout(() => { fairy.wear({ [g.slot]: id }); sparks.burst(fly.pos, 34, GOLD, 1, 4); fairy.twirl(); }, 260); sound.grow(); } else sound.place1(); save(); },
    leave() { this.take(false); scene.remove(box); it.traverse(x => x.isMesh && x.geometry.dispose()); } });
}

// ---------------------------------------------------------------- her clothes
const SLOTS = [['dress', 'Dresses', 'poppy', 'Poppy dress'], ['head', 'Hats', 'daisy', 'Daisy'], ['wings', 'Wings', 'own', 'Her own wings'], ['hand', 'To hold', 'none', 'Nothing']]; let slot = 0;
function wardrobe() {
  if (game.phase !== 'fly') return; const at = fly.pos.clone(); at.y = Math.max(at.y, Math.max(W.y(at.x, at.z), W.water(at.x, at.z) ?? -99) + 1.9); let best = null; turns(fly.yaw).forEach((a, i) => { for (const el of [.06, .32]) { const d = V(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)), r = room(at, d, 8), v = r / 8 - i * .012 - el * .3 - glare(d); if (!best || v > best.v) best = { v, d, a, r }; } });
  const { d, a, r } = best, m = { at, back: look.yaw, turn: 0, spin: 0, glad: 0, frame: tall => ({ to: at.clone().add(V(0, .30, 0)), dir: d, w: tall ? 4.1 : 6, h: tall ? 4.4 : 3.9, fov: tall ? 46 : 36, room: Math.max(3, r) }), stand: (_, t) => ({ p: at.clone().add(V(0, .08 * Math.sin(t * 1.5), 0)), yaw: a + .28 + m.turn + (SLOTS[slot][0] === 'wings' ? 2.5 : 0), look: 0, nod: -.02, wave: m.glad > 0 && m.glad < .9 }), go(dt) { m.glad -= dt; m.turn += m.spin * dt; m.spin *= Math.exp(-dt * 4); }, drag(dx) { m.turn += dx * .011; },
    tray() { const [k, , own, name] = SLOTS[slot], mine = Object.keys(GIFTS).filter(id => GIFTS[id].slot === k), have = mine.filter(id => saved.gifts.includes(id)), put = o => { saved.on[k] = o.id; save(); fairy.wear({ [k]: o.id }); sparks.burst(fly.pos, 26, GOLD, 1, 3.4); sound.place1(); fairy.twirl(); m.glad = 2; }; return { tab: k, tabs: SLOTS.map(([key, n], i) => ({ name: n, on: i === slot, go: () => { slot = i; m.turn = 0; tray(m.tray()); sound.tick(); } })), any: have.length ? ['Surprise me', () => { for (const [key, , own] of SLOTS) { const l = [own, ...Object.keys(GIFTS).filter(id => GIFTS[id].slot === key && saved.gifts.includes(id))]; saved.on[key] = l[Math.floor(Math.random() * l.length)]; } save(); fairy.wear(saved.on); sparks.burst(fly.pos, 40, GOLD, 1, 4); sound.grow(); fairy.twirl(); tray(m.tray()); }] : null, row: 'pics', options: [{ id: own, name }, ...(k === 'head' ? [{ id: 'none', name: 'Nothing' }] : []), ...have.map(id => ({ id, name: GIFTS[id].name }))], chosen: o => saved.on[k] === o.id, pick: put, sample: o => garment(k, o.id, fairy.look), more: have.length < mine.length ? have.length ? 'The other fairies have more to give.' : 'The other fairies have some to give. Look for a glimmer.' : '' }; } };
  stop('dress', m); body.classList.add('building'); tray(m.tray()); sound.settle();
}
// each choice on the shelf is a small painting of the thing itself
const thumbRT = new THREE.WebGLRenderTarget(168, 168, { samples: 4 }), thumbCam = new THREE.PerspectiveCamera(26, 1, .5, 300), thumbScene = new THREE.Scene(), px = new Uint8Array(168 * 168 * 4);
function picture(h, key, id, c) { if (key === 'gift' && id === 'picture') { const x = c.getContext('2d'); x.fillStyle = '#c89a4c'; x.fillRect(12, 22, 144, 124); x.drawImage(places.find(p => p.sheet && p.land === h.i).sheet.c, 20, 30, 128, 108); return; } portrait(h.sample(key, id), c); }
function portrait(g, c) {
  thumbScene.add(g); g.updateMatrixWorld(true); const b = new THREE.Box3(), q = new THREE.Box3(); g.traverse(m => { if (m.isMesh) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); b.union(q.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); } }); const s = b.getSize(V()), m = b.getCenter(V()), R = Math.max(s.x, s.y, s.z * .8) * .5 + .05;
  thumbCam.position.copy(m).add(V(.42, .30, 1).normalize().multiplyScalar(R / Math.tan(.2269) * 1.22)); thumbCam.near = .1; thumbCam.lookAt(m); thumbCam.updateProjectionMatrix(); thumbCam.updateMatrixWorld(); const eye = U.uEye.value.clone(), fp = U.uFly.value.clone(), sun = U.uSun.value.clone(), dk = dusk; U.uEye.value.copy(thumbCam.position); U.uFly.value.set(0, -999, 0); U.uSun.value.set(-.45, .62, .64).normalize(); U.uPlain.value = 1; dusk = .12; light([0, 0, 1]); const cc = renderer.getClearColor(new THREE.Color()).clone(); renderer.setClearColor(0xffffff, 0); renderer.autoClear = true; renderer.setRenderTarget(thumbRT); renderer.render(thumbScene, thumbCam); renderer.readRenderTargetPixels(thumbRT, 0, 0, 168, 168, px); renderer.setRenderTarget(null); renderer.setClearColor(cc, 1); dusk = dk; U.uPlain.value = 0; U.uEye.value.copy(eye); U.uFly.value.copy(fp); U.uSun.value.copy(sun); thumbScene.remove(g); g.traverse(m => m.isMesh && m.geometry.dispose());
  const x = c.getContext('2d'), im = x.createImageData(168, 168); for (let y = 0; y < 168; y++) for (let i = 0; i < 168; i++) { const a = (y * 168 + i) * 4, d = ((167 - y) * 168 + i) * 4, l = px[a] + px[a + 1] + px[a + 2] ? 255 : 0; im.data[d] = px[a]; im.data[d + 1] = px[a + 1]; im.data[d + 2] = px[a + 2]; im.data[d + 3] = l; } x.putImageData(im, 0, 0);
}

// ---------------------------------------------------------------- hands
const FLYKEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'ShiftLeft', 'ShiftRight']);
addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ' && game.mode?.sheet) { trayed.undo(); e.preventDefault(); return; } if (e.metaKey || e.ctrlKey || e.altKey) return; const m = game.mode, b = game.phase === 'build' || !!m, f = game.phase === 'fly', inUI = e.target.closest?.('button');
  if (e.code === 'Escape') { if (m) unstage(); else if (b) leave(); else if (f) home(); return; } if (e.code === 'KeyM') return hush(); if (e.code === 'KeyT') return evening(); if (m?.key?.(e.code)) return e.preventDefault();
  if (b && /^Arrow/.test(e.code)) { const list = inUI?.parentElement; if (list && (list.id === 'tabs' || list.id === 'row' || list.id === 'tools') && /Left|Right/.test(e.code)) { const n = e.code === 'ArrowRight' ? inUI.nextElementSibling : inUI.previousElementSibling; n?.focus(); n?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); e.preventDefault(); return; } if (!inUI) { const k = e.code === 'ArrowRight' ? .9 : e.code === 'ArrowLeft' ? -.9 : 0; if (game.build) game.build.vaz += k; else if (m.drag) m.spin -= k * 2.4; e.preventDefault(); } return; }
  if (f) { if (e.code === 'KeyB' || e.code === 'Enter' && !inUI) { if (offered) { offered.go(); e.preventDefault(); } return; } if (e.code === 'KeyC') return wardrobe(); if (FLYKEYS.has(e.code)) { if (inUI) inUI.blur(); keys.add(e.code); sound.start(); e.preventDefault(); } }
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
let grab = null, thumb = null, hold = null; const caster = new THREE.Raycaster(), aim = e => { caster.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / pane.h * 2), cam); return caster.ray; };
canvas.addEventListener('pointerdown', e => { sound.start(); canvas.focus({ preventScroll: true }); if (game.phase === 'play') { if (hold == null && e.button === 0 && game.mode.down(aim(e))) { hold = e.pointerId; try { canvas.setPointerCapture(hold); } catch { /* gone */ } } return; } if (!THERE.has(game.phase) || game.phase === 'gift') return; if (e.pointerType === 'touch' && game.phase === 'fly' && e.clientX < innerWidth * .46 && !thumb) { thumb = { id: e.pointerId, x: e.clientX, y: e.clientY }; const s = $('stick'); s.style.left = `${e.clientX}px`; s.style.top = `${e.clientY}px`; s.classList.add('on'); } else if (!grab) grab = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer has already gone */ } });
canvas.addEventListener('pointermove', e => {
  if (hold != null) { if (e.pointerId === hold && game.phase === 'play') { const list = e.getCoalescedEvents?.() || []; for (const q of list.length ? list : [e]) game.mode.move(aim(q)); } return; }
  if (thumb?.id === e.pointerId) { const x = clamp((e.clientX - thumb.x) / 56, -1, 1), y = clamp((thumb.y - e.clientY) / 56, -1, 1); stick.x = Math.sign(x) * Math.max(0, Math.abs(x) - .12) * 1.1; stick.y = Math.sign(y) * Math.max(0, Math.abs(y) - .10) * 1.1; $('nub').style.transform = `translate(${x * 34}px,${-y * 34}px)`; return; }
  if (grab?.id !== e.pointerId) return; const dx = e.clientX - grab.x, dy = e.clientY - grab.y; grab.x = e.clientX; grab.y = e.clientY; if (game.mode) game.mode.drag?.(dx); else if (game.phase === 'build') { const b = game.build; b.az -= dx * .006; b.vaz = 0; b.el = clamp(b.el + dy * .004, .0, .9); } else { look.yaw -= dx * .0052; look.pitch = clamp(look.pitch - dy * .0042, -1.05, .95); look.held = U.uTime.value; }
});
const drop = e => { if (e.pointerId === hold) { hold = null; if (game.phase === 'play') game.mode.up(); } if (thumb?.id === e.pointerId) { thumb = null; stick.x = stick.y = 0; $('nub').style.transform = ''; $('stick').classList.remove('on'); } if (grab?.id === e.pointerId) grab = null; }; canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
canvas.addEventListener('wheel', e => { e.preventDefault(); if (game.mode) return; if (game.phase === 'build') game.build.zoom = clamp(game.build.zoom * Math.exp(e.deltaY * .0012), .5, 1.5); else look.zoom = clamp(look.zoom * Math.exp(e.deltaY * .0012), .55, 2.6); }, { passive: false }); canvas.addEventListener('contextmenu', e => e.preventDefault());
for (const [id, v] of [['rise', 1], ['sink', -1]]) { const b = $(id), on = e => { e.preventDefault(); stick.up = v; b.classList.add('held'); try { b.setPointerCapture(e.pointerId); } catch { /* gone */ } }, off = () => { stick.up = 0; b.classList.remove('held'); }; b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); }
document.querySelectorAll('#home button').forEach((b, i) => { b.onclick = () => choose(i); const n = () => { if (game.phase === 'home' && page.near !== i) { page.near = i; fay.wait = 0; sound.point(i); } }; b.onpointerenter = n; b.onfocus = n; });
$('build').onclick = () => offered?.go(); $('done').onclick = () => game.mode ? unstage() : leave(); $('back').onclick = home; $('dress').onclick = wardrobe; $('undo').onclick = () => trayed?.undo?.(); $('yes').onclick = () => game.mode?.take?.(!!GIFTS[game.mode.id].slot); $('no').onclick = () => game.mode?.take?.(false); $('any').onclick = () => { if (game.mode) return trayed?.any?.[1](); const h = game.build?.house; if (!h) return; h.shuffle(); keep(h); stale = true; shelf(h); sparks.burst(h.mid(), 80, GOLD, h.wide, 7); sound.grow(); fairy.twirl(); };
function hush() { saved.muted = !saved.muted; save(); sound.hush(saved.muted); const b = $('mute'); b.setAttribute('aria-pressed', !!saved.muted); b.title = saved.muted ? 'Sound on' : 'Mute'; } $('mute').onclick = hush; $('mute').setAttribute('aria-pressed', !!saved.muted); sound.muted = !!saved.muted;
function evening() { saved.dusk = !saved.dusk; save(); $('dusk').setAttribute('aria-pressed', !!saved.dusk); sound.start(); sound.tick(); } $('dusk').onclick = evening; $('dusk').setAttribute('aria-pressed', !!saved.dusk);
document.addEventListener('visibilitychange', () => { sound.hidden(document.hidden); keys.clear(); if (document.hidden) game.mode?.keep?.(); });
// two short lines to begin with, gone as soon as she has done it
const learnt = { go: 0, up: 0, turn: 0 }; let hinted = false;
function news() { if (saved.news || folk.all.some(p => saved.met[p.id])) return; saved.news = 1; save(); $('hint').innerHTML = 'Other fairies live in these lands.<br>Look for a glimmer, and say hello.'; setTimeout(() => $('hint').classList.toggle('on', game.phase === 'fly'), 1600); setTimeout(() => $('hint').classList.remove('on'), 11000); }
function hints() { if (saved.flown) return news(); if (hinted) return; hinted = true; $('hint').innerHTML = touch ? 'Your left thumb flies.<br>Your right thumb looks around.' : 'Hold <b>Space</b> to fly.<br><b>Arrow keys</b> turn her, and take her up and down.'; setTimeout(() => $('hint').classList.add('on'), 700); }
function told(k) { if (!hinted || saved.flown) return; if (k.go > 0) learnt.go += .016; if (k.up) learnt.up += .016; if (k.turn) learnt.turn += .016; if (learnt.go > 1.6 && learnt.up > .5 && learnt.turn > .5 || touch && learnt.go > 2.5) { saved.flown = 1; save(); $('hint').classList.remove('on'); setTimeout(news, 6000); } }

// ---------------------------------------------------------------- how finely to paint: as finely as this machine can keep up with
const TOPPX = touch ? 1.1e6 : 2.4e6; let budget = touch ? .8e6 : 1.7e6; const tune = { s: 0, n: 0, bad: 0, good: 0, last: 0 };
function resize() { pane.h = document.body.clientHeight || innerHeight; painter.resize(Math.max(1, innerWidth), Math.max(1, pane.h), Math.min(devicePixelRatio || 1, 2), budget); layout(); } addEventListener('resize', resize);
function pace(dt, now) { if (game.phase === 'load' || dt > .2) return; tune.s += dt; if (++tune.n < 40) return; const a = tune.s / tune.n; tune.s = tune.n = 0; tune.bad = a > .0245 ? tune.bad + 1 : 0; tune.good = a < .0178 ? tune.good + 1 : 0; if (tune.bad >= 2 && budget > 3.2e5) { budget = Math.max(3.2e5, budget * .74); tune.bad = 0; tune.last = now; resize(); } else if (tune.good >= 12 && budget < TOPPX && now - tune.last > 25000) { budget = Math.min(TOPPX, budget * 1.2); tune.good = 0; tune.last = now; resize(); } }

// ---------------------------------------------------------------- begin
const nap = () => new Promise(r => setTimeout(r, 0));
async function begin() {
  resize(); const bar = $('bar'); await nap(); U.uNoise.value = makeNoiseTexture(); U.uBrush.value = makeBrushTexture(); U.uWind.value = calm ? .3 : 1; await nap(); let at = performance.now();
  for (const p of W.build()) if (performance.now() - at > 24) { bar.style.transform = `scaleX(${p})`; await nap(); at = performance.now(); }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), skyMat()); sky.frustumCulled = false; sky.renderOrder = 1; scene.add(sky, W.scene, fairy.root, guide.root, sparks.mesh); guide.W = W;
  for (const _ of folk.build()) if (performance.now() - at > 24) { await nap(); at = performance.now(); } scene.add(folk.root); await nap(); places.push(...PLACES(W, saved)); for (const p of places) { scene.add(p.group); W.shadow.add(p.shadow); } await nap();
  House.own = (i, key, id) => key !== 'gift' || (id === 'picture' ? !!places.find(p => p.sheet && p.land === i)?.sheet.used : saved.gifts.includes(id)); House.sheet = i => new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.417), places.find(p => p.sheet && p.land === i).sheet.mat);
  life = new Creatures(W, touch); scene.add(life.root); await nap();
  LANDS.forEach((l, i) => { const h = new House(W, l, i, saved.houses[l.id]); houses.push(h); scene.add(h.group); W.shadow.add(h.shadow); });
  { const drop = new Thing(); drop.m.ball(V(), [.42, .36, .42], [.72, .90, .92], { kind: 6, nu: 18, nv: 12, glow: .35 }); drop.m.ball(V(-.14, .16, .16), .07, [1, 1, 1], { nu: 6, nv: 5, glow: 1 }); const g = drop.build().children[0]; const spots = W.solid.filter(s => s.top || s.R && s.s && s.s[1] > 1.2 && s.s[0] < 7); for (let i = 0; i < 34 && spots.length; i++) { const s = spots.splice(Math.floor(Math.random() * spots.length), 1)[0], m = new THREE.Mesh(g.geometry, g.material); m.position.copy(s.c).add(V((Math.random() - .5) * s.s[0] * .5, s.s[1] + .30, (Math.random() - .5) * s.s[2] * .5)); if (Math.hypot(m.position.x, m.position.z) > 220) continue; m.scale.setScalar(.8 + Math.random() * .8); scene.add(m); dew.push({ m, gone: 0 }); } }
  page.views = views(); page.near = 1; page.born = 0; fay.x = innerWidth + 160; fay.y = pane.h * .2; W.hashExtra?.(); shadows(); bar.style.transform = 'scaleX(1)'; await nap(); stamps(); game.phase = 'home'; body.classList.add('ready'); $('home').classList.add('on'); painter.final.u.uVeil.value = 0;
}
let last = 0, skip = false;
function loop(now) { requestAnimationFrame(loop); if (window.wings.paused) return; const dt = Math.min(.05, (now - last) / 1000 || .016); pace((now - last) / 1000, now); last = now; if (game.phase === 'home' && (skip = !skip)) { step(dt); turn(dt); return; } step(dt); turn(dt); draw(); }
window.wings = { game, fly, look, W, U, page, houses, painter, renderer, cam, saved, sound, fairy, guide, keys, tune, scene, step, turn, draw, choose, home, enter, leave, shelf, resize, sparks, LANDS, folk, places, meet, play, wardrobe, unstage, app, get foot() { return foot; }, get life() { return life; }, get budget() { return budget; }, set budget(b) { budget = b; resize(); }, set dusk(x) { dusk = x; saved.dusk = x > .5; } };
// a phone can take the painting away while another app is open: paint it again, and go back to where she was
canvas.addEventListener('webglcontextlost', () => { const again = () => { if (document.hidden) { document.addEventListener('visibilitychange', again, { once: true }); return; } let was = 0; try { was = +sessionStorage.getItem('wings-lost') || 0; sessionStorage.setItem('wings-lost', Date.now()); sessionStorage.setItem('wings-back', JSON.stringify(place())); } catch { /* she starts from the first page */ } if (Date.now() - was > 20000) location.reload(); else { $('note').hidden = false; $('note').textContent = 'The painting was lost. Close the game and open it again.'; } }; again(); });
const place = () => THERE.has(game.phase) ? { land: game.land, pos: fly.pos.toArray(), yaw: fly.yaw } : {};
const back = () => { try { const d = JSON.parse(sessionStorage.getItem('wings-back')); sessionStorage.removeItem('wings-back'); return d; } catch { return null; } };
const boot = d => begin().then(() => { if (d?.land != null && d.pos) { page.r.fill(1); choose(d.land); game.k = 1; fly.pos.fromArray(d.pos); fly.yaw = look.yaw = d.yaw || 0; } requestAnimationFrame(loop); }, e => { console.error(e); const n = $('note'); n.hidden = false; n.textContent = 'The painting did not finish loading. Reload the page to try again.'; });
window.claude?.hot?.snapshot?.(place);
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data || back());
