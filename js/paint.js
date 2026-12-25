// A sheet of paper, and six ways to put paint on it.
import * as THREE from 'three';
import { lerp, clamp, mixc, fbm2 } from './util.js';
import { sheetMat } from './shaders.js';

export const PW = 960, PH = 800, TAU = Math.PI * 2;
export const BRUSHES = [['soft', 'Soft brush'], ['thick', 'Thick brush'], ['pencil', 'Pencil'], ['flower', 'Flowers'], ['sparkle', 'Sparkles'], ['water', 'Water']].map(([id, name]) => ({ id, name }));
export const COLORS = [['poppy', 'Poppy', [.84, .24, .17]], ['marigold', 'Marigold', [.95, .55, .16]], ['buttercup', 'Buttercup', [.98, .80, .25]], ['leaf', 'Leaf', [.50, .68, .24]], ['fern', 'Fern', [.18, .42, .28]], ['egg', 'Robin egg', [.40, .74, .78]], ['pond', 'Pond', [.13, .37, .62]], ['violet', 'Violet', [.48, .34, .66]], ['rose', 'Rose', [.95, .55, .64]], ['bark', 'Bark', [.46, .29, .19]], ['ink', 'Ink', [.15, .14, .17]], ['cloud', 'Cloud', [1, .99, .96]]].map(([id, name, col]) => ({ id, name, col }));
const SIZE = { soft: [22, 46, 92], thick: [13, 28, 54], pencil: [1.6, 3.4, 7], flower: [20, 38, 66], sparkle: [24, 48, 92], water: [22, 46, 92] };
const css = (c, a = 1) => `rgba(${c.map(x => Math.round(clamp(x) * 255)).join()},${a})`, R = Math.random, tint = (c, k) => mixc(c, k > 0 ? [1, 1, .97] : [.16, .08, .14], Math.abs(k)), blank = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
let PAPER = null; const paper = () => { if (PAPER) return PAPER; const c = PAPER = blank(PW, PH), x = c.getContext('2d'); x.fillStyle = '#f7f0e1'; x.fillRect(0, 0, PW, PH); for (let i = 0; i < 9000; i++) { x.fillStyle = R() < .5 ? 'rgba(120,100,70,.045)' : 'rgba(255,255,255,.10)'; x.fillRect(R() * PW, R() * PH, 1 + R() * 3, 1 + R() * 1.5); } return c; };
// one touch of a wet brush: thin in the middle, a little darker where it dries at the edge
const blots = new Map(); function blot(r, col, k) {
  const key = `${r}|${col}|${k}`; let c = blots.get(key); if (c) return c; if (blots.size > 60) blots.clear(); const n = Math.ceil(r * 2) + 4; c = blank(n, n); const x = c.getContext('2d'), im = x.createImageData(n, n), s = k * 13.7; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = (i - n / 2) / r, v = (j - n / 2) / r, a = Math.atan2(v, u), q = Math.hypot(u, v), e = .82 + .30 * (fbm2(Math.cos(a) * 1.7 + 9 + s, Math.sin(a) * 1.7 + 9, 3) - .5), d = clamp((e - q) / .10), o = (j * n + i) * 4; im.data[o] = col[0] * 255; im.data[o + 1] = col[1] * 255; im.data[o + 2] = col[2] * 255; im.data[o + 3] = 255 * d * (.050 + .050 * Math.exp(-(((e - q - .10) / .10) ** 2))) * (.65 + .7 * fbm2(u * 5 + 20 + s, v * 5 + 20, 2)); } x.putImageData(im, 0, 0); blots.set(key, c); return c;
}
const wetTip = new Map(); function wet(r) { let c = wetTip.get(r); if (!c) { const n = Math.ceil(r * 2); c = blank(n, n); const x = c.getContext('2d'), g = x.createRadialGradient(r, r, r * .3, r, r, r); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); wetTip.set(r, c); } return c; }

export class Sheet {
  constructor(url, few) {
    this.c = blank(PW, PH); this.x = this.c.getContext('2d'); this.x.drawImage(paper(), 0, 0); this.x.lineCap = this.x.lineJoin = 'round'; this.tex = new THREE.CanvasTexture(this.c); this.tex.anisotropy = 4; this.mat = sheetMat(this.tex); this.used = false; this.back = []; this.keep = few ? 6 : 12; this.kind = 'soft'; this.col = COLORS[0].col; this.size = 1; this.stroke = null;
    if (url) { const im = new Image(); im.onload = () => { this.x.globalCompositeOperation = 'source-over'; this.x.globalAlpha = 1; this.x.drawImage(im, 0, 0, PW, PH); this.used = true; this.tex.needsUpdate = true; this.onload?.(); }; im.src = url; }
  }
  url() { const c = blank(720, 600); c.getContext('2d').drawImage(this.c, 0, 0, 720, 600); return c.toDataURL('image/jpeg', .86); }
  remember() { const c = this.back.length >= this.keep ? this.back.shift().c : blank(PW, PH); c.getContext('2d').drawImage(this.c, 0, 0); this.back.push({ c, used: this.used }); }
  undo() { const b = this.back.pop(); if (!b) return false; this.plain(); this.x.drawImage(b.c, 0, 0); this.used = b.used; this.tex.needsUpdate = true; return true; }
  clear() { if (!this.used) return false; this.remember(); this.plain(); this.x.drawImage(paper(), 0, 0); this.used = false; this.tex.needsUpdate = true; return true; }
  plain() { this.x.globalCompositeOperation = 'source-over'; this.x.globalAlpha = 1; }
  // x, y in 0..1 across and down the sheet
  down(u, v) { this.remember(); const x = u * PW, y = v * PH, r = SIZE[this.kind][this.size], hairs = Math.round(8 + r * .7); this.used = true; this.stroke = { x, y, mx: x, my: y, left: 0, len: 0, a: -.6, r, hairs: Array.from({ length: hairs }, (_, i) => ({ o: (i + R() * .8) / hairs * 2 - 1, k: (R() - .5) * .34, dry: R() })) }; this.dab(x, y); if (this.kind === 'thick') this.sweep(x - r * .4, y + r * .2, x + r * .5, y - r * .1); this.tex.needsUpdate = true; }
  move(u, v) { const s = this.stroke; if (!s) return; const x = u * PW, y = v * PH, d = Math.hypot(x - s.x, y - s.y); if (d < 1) return; const n = Math.max(1, Math.ceil(d / 14)), mx = (s.x + x) / 2, my = (s.y + y) / 2; let ax = s.mx, ay = s.my; for (let i = 1; i <= n; i++) { const t = i / n, q = 1 - t, bx = q * q * s.mx + 2 * q * t * s.x + t * t * mx, by = q * q * s.my + 2 * q * t * s.y + t * t * my; this.go(ax, ay, bx, by); ax = bx; ay = by; } s.mx = mx; s.my = my; s.x = x; s.y = y; this.tex.needsUpdate = true; }
  up() { const s = this.stroke; if (s && s.len) this.go(s.mx, s.my, s.x, s.y); this.stroke = null; this.plain(); this.tex.needsUpdate = true; }
  go(ax, ay, bx, by) {
    const s = this.stroke, d = Math.hypot(bx - ax, by - ay); if (d < .01) return; s.len += d; const k = this.kind, { x, col } = this;
    if (k === 'thick') return this.sweep(ax, ay, bx, by); if (k === 'pencil') { this.plain(); for (const [o, a] of [[0, 1], [.35, .16], [-.35, .16]]) { x.strokeStyle = css(tint(col, o ? o * .5 : .06 + .05 * R()), a); x.lineWidth = s.r * 2 * (o ? .4 : .92 + .16 * R()); x.beginPath(); x.moveTo(ax + o * s.r, ay - o * s.r); x.lineTo(bx + o * s.r, by - o * s.r); x.stroke(); } return; }
    const gap = { soft: s.r * .14, water: s.r * .2, flower: s.r * 1.75, sparkle: s.r * .22 }[k]; s.left += d; while (s.left >= gap) { s.left -= gap; const t = 1 - s.left / d; this.dab(lerp(ax, bx, t), lerp(ay, by, t)); }
  }
  sweep(ax, ay, bx, by) { // many hairs, each with its own load of paint
    const s = this.stroke, { x, col } = this, a = Math.atan2(by - ay, bx - ax), was = s.a; s.a += Math.atan2(Math.sin(a - s.a), Math.cos(a - s.a)) * (s.len < 20 ? 1 : .35); this.plain(); const p = s.len < 20 ? s.a : was; for (const h of s.hairs) { const o = h.o * s.r, e = Math.sqrt(1 - h.o * h.o * .9); x.strokeStyle = css(tint(col, h.k), lerp(.92, .12, clamp(s.len * h.dry * h.dry / 1500))); x.lineWidth = s.r * 2 / s.hairs.length * 1.7; x.beginPath(); x.moveTo(ax - Math.sin(p) * o - Math.cos(p) * e * 2, ay + Math.cos(p) * o - Math.sin(p) * e * 2); x.lineTo(bx - Math.sin(s.a) * o + Math.cos(s.a) * e * 2, by + Math.cos(s.a) * o + Math.sin(s.a) * e * 2); x.stroke(); }
  }
  dab(X, Y) {
    const { x, col, kind } = this, r = this.stroke.r; this.plain();
    if (kind === 'soft') { const light = Math.min(...col) > .9; x.globalCompositeOperation = light ? 'source-over' : 'multiply'; const first = this.stroke.len < 1 ? 4 : 1; for (let i = 0; i < first; i++) { const b = blot(r, col, Math.floor(R() * 3)); x.save(); x.translate(X, Y); x.rotate(R() * TAU); x.globalAlpha = light ? 1 : .92; x.drawImage(b, -b.width / 2, -b.height / 2); x.restore(); } this.plain(); }
    else if (kind === 'water') { const m = wet(r), n = m.width, t = this.t ||= blank(200, 200), q = t.getContext('2d'); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, 200, 200); q.drawImage(m, 0, 0); q.globalCompositeOperation = 'source-in'; q.drawImage(paper(), X - r, Y - r, n, n, 0, 0, n, n); x.drawImage(t, 0, 0, n, n, X - r, Y - r, n, n); }
    else if (kind === 'pencil') { x.fillStyle = css(tint(col, .06)); x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fill(); }
    else if (kind === 'flower') this.bloom(X + (R() - .5) * r * .5, Y + (R() - .5) * r * .5, r * lerp(.62, 1.05, R()));
    else if (kind === 'sparkle') for (let i = 0; i < 2; i++) { const a = R() * TAU, q = Math.sqrt(R()) * r, px = X + Math.cos(a) * q, py = Y + Math.sin(a) * q, c = R() < .3 ? [1, .84, .36] : tint(col, (R() - .3) * .6), k = lerp(2.2, r * .20, R() ** 2.2); x.fillStyle = css(c, .16); x.beginPath(); x.arc(px, py, k * 1.5, 0, TAU); x.fill(); x.fillStyle = css(c, .95); if (R() < .55) { x.beginPath(); for (let j = 0; j < 8; j++) { const e = j / 8 * TAU, l = j % 2 ? k * .30 : k * 1.35; x.lineTo(px + Math.cos(e) * l, py + Math.sin(e) * l); } x.fill(); x.fillStyle = 'rgba(255,255,250,.9)'; x.beginPath(); x.arc(px, py, k * .24, 0, TAU); x.fill(); } else { x.beginPath(); x.arc(px, py, k * .42, 0, TAU); x.fill(); } }
  }
  bloom(X, Y, r) { // a flower and a leaf or two, never quite the same
    const { x, col } = this, turn = R() * TAU, n = [5, 6, 9, 12][Math.floor(R() * 4)], green = R() < .5 ? [.36, .54, .22] : [.26, .46, .30]; x.save(); x.translate(X, Y);
    for (let i = 0, m = 1 + Math.floor(R() * 2); i < m; i++) { x.save(); x.rotate(turn + 2.1 * i + R()); x.fillStyle = css(tint(green, (R() - .4) * .3), .88); x.beginPath(); x.moveTo(r * .3, 0); x.quadraticCurveTo(r * .8, -r * .36, r * 1.32, 0); x.quadraticCurveTo(r * .8, r * .30, r * .3, 0); x.fill(); x.strokeStyle = css(tint(green, .5), .5); x.lineWidth = Math.max(1, r * .04); x.beginPath(); x.moveTo(r * .4, 0); x.lineTo(r * 1.15, 0); x.stroke(); x.restore(); }
    for (let i = 0; i < n; i++) { x.save(); x.rotate(turn + i / n * TAU + (R() - .5) * .12); x.fillStyle = css(tint(col, (R() - .42) * .34), .90); x.beginPath(); x.ellipse(r * .56, 0, r * .46, r * lerp(.36, .15, clamp((n - 5) / 7)), 0, 0, TAU); x.fill(); x.strokeStyle = css(tint(col, -.24), .30); x.lineWidth = Math.max(1, r * .035); x.beginPath(); x.moveTo(r * .24, 0); x.lineTo(r * .74, 0); x.stroke(); x.restore(); }
    x.fillStyle = css(col[0] > .9 && col[1] > .7 && col[2] < .5 ? [.62, .36, .16] : [.97, .77, .24]); x.beginPath(); x.arc(0, 0, r * .23, 0, TAU); x.fill(); x.fillStyle = 'rgba(120,60,20,.35)'; for (let i = 0; i < 7; i++) { x.beginPath(); x.arc((R() - .5) * r * .26, (R() - .5) * r * .26, Math.max(.8, r * .03), 0, TAU); x.fill(); } x.restore();
  }
}
