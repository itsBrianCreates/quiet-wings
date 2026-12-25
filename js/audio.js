// Every sound is made here as it is needed: the stream, leaves, birds and crickets, her wings, and a few plucked strings.
// The strings come from Quiet Pines. Each land has its own small scale, so the music changes as she flies from one to the next.
const NOTES = [146.83, 164.81, 196.0, 220.0, 246.94, 293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.26, 783.99, 880.0, 987.77, 1174.66];
const TUNES = [[1, 2, 4, 5, 6, 7, 9, 10], [0, 1, 3, 5, 6, 8, 10, 11], [2, 3, 5, 7, 8, 9, 10, 12]];

export class Sound {
  constructor() { this.ready = false; this.muted = false; this.strings = new Map(); this.w = [.34, .33, .33]; this.fall = 999; this.mid = 99; this.dusk = 0; this.home = true; this.last = {}; }

  start() {
    if (this.ready) { if (this.ac.state !== 'running') this.ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ac = this.ac = new AC(); ac.resume(); this.ready = true;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.connect(ac.destination);
    this.master = ac.createGain(); this.master.gain.value = 0; this.master.connect(comp); this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 1.35, ac.currentTime + 3);
    // a soft open-air room
    const len = Math.floor(ac.sampleRate * 3.2), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len, k = .55 - .45 * t; lp += k * ((Math.random() * 2 - 1) - lp); d[i] = lp * Math.pow(1 - t, 3.2) * (i < 900 ? i / 900 : 1); } }
    const rev = ac.createConvolver(); rev.buffer = ir; const rg = ac.createGain(); rg.gain.value = .85; rev.connect(rg); rg.connect(this.master); this.wet = ac.createGain(); this.wet.connect(rev); this.dry = ac.createGain(); this.dry.connect(this.master);
    const n = ac.sampleRate * 5, nb = this.noise = ac.createBuffer(1, n, ac.sampleRate), nd = nb.getChannelData(0); let p0 = 0, p1 = 0, p2 = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; p0 = .997 * p0 + w * .029; p1 = .985 * p1 + w * .032; p2 = .95 * p2 + w * .048; nd[i] = (p0 + p1 + p2 + w * .05) * 1.5; }
    const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; }, noise = (rate, type, f, q, to) => { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; s.playbackRate.value = rate; const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(to); s.start(0, Math.random() * 4); return b; }, sway = (f, depth, param) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.value = depth; o.connect(g); g.connect(param); o.start(); return o; };
    const bed = (f, q, g, rate, lfo, to) => { const a = gain(g, to); sway(lfo, g * .35, a.gain); noise(rate, 'bandpass', f, q, a); };
    // the stream, and the little fall at the top of it
    this.stream = gain(.0, this.master); bed(420, .7, .55, 1, .13, this.stream); bed(1150, .9, .5, 1.13, .21, this.stream); bed(2900, .7, .28, .91, .34, this.stream);
    this.falls = gain(0, this.master); bed(260, .5, .7, .8, .09, this.falls); bed(860, .6, .6, 1.07, .17, this.falls); bed(2300, .5, .36, 1.2, .26, this.falls);
    // air in the leaves, and in the grass
    this.leaves = gain(.03, this.master); noise(.6, 'lowpass', 340, .5, this.leaves); sway(.07, .015, this.leaves.gain); this.grass = gain(.012, this.master); noise(1.3, 'bandpass', 3600, .5, this.grass); sway(.11, .008, this.grass.gain);
    // her wings: air, beaten softly
    this.wing = gain(0, this.master); const beat = gain(.5, this.wing); noise(1, 'bandpass', 620, .8, beat); this.beat = sway(17, .5, beat.gain);
    // crickets, for the evening
    this.night = gain(0, this.master); for (const [f, r, p] of [[4350, 23, .41], [4790, 27, .29], [3980, 19, .53]]) { const o = ac.createOscillator(), a = gain(.0, this.night), b = gain(0, a); o.frequency.value = f; o.connect(b); o.start(); sway(r, .010, b.gain); a.gain.value = .5; sway(p, .5, a.gain); }
    // a very quiet chord underneath
    this.drone = gain(.05, this.wet); const df = ac.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = 480; df.connect(this.drone); [73.42, 110, 146.83, 220.3].forEach((f, i) => { const o = ac.createOscillator(); o.type = i % 2 ? 'sine' : 'triangle'; o.frequency.value = f; o.detune.value = (i - 1.5) * 3; const g = gain(.2 / (i + 1), df); o.connect(g); o.start(); });
    this.loop = () => { const t = ac.currentTime; if (ac.state === 'running') { const near = this.home ? .3 : Math.max(0, 1 - this.fall / 90, 1 - this.mid / 80); for (let k = 0; k < 2; k++) if (Math.random() < near) this.bubble(t + Math.random() * .4); if (t > (this.nextPluck || (this.nextPluck = t + 4))) { this.phrase(t); this.nextPluck = t + 4.5 + Math.random() * 6; } if (t > (this.nextBird || (this.nextBird = t + 7))) { if (this.dusk > .5) this.owl(t); else this.bird(t); this.nextBird = t + 8 + Math.random() * 14 * (1 + this.dusk); } } this.timer = setTimeout(this.loop, 400); }; this.loop(); this.mix(.5);
  }
  hush(on) { this.muted = on; if (this.ready) { const g = this.master.gain, t = this.ac.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(on ? 0 : 1.35, t, .15); } }
  hidden(on) { if (this.ready) on ? this.ac.suspend() : this.ac.resume(); }
  // where she is: how much of each land, how far from the fall and from the pond, how late it is
  place(w, fall, mid, dusk, home = false) { this.w = [...w]; this.fall = fall; this.mid = mid; this.dusk = dusk; this.home = home; if (this.ready && this.ac.currentTime - (this.mixed || 0) > .2) this.mix(.5); }
  mix(s) { const t = this.mixed = this.ac.currentTime, near = (d, r) => Math.max(0, 1 - d / r) ** 1.6, set = (g, v) => g.gain.setTargetAtTime(v, t, s); set(this.stream, this.home ? .10 : .035 + .26 * near(this.mid, 95) + .05 * near(this.fall, 80)); set(this.falls, this.home ? 0 : .34 * near(this.fall, 75)); set(this.leaves, .035 + .05 * this.w[0]); set(this.grass, .006 + .022 * this.w[2]); set(this.night, this.dusk * (this.home ? .35 : .4 + .5 * this.w[2])); set(this.drone, .045 + .07 * this.w[1] + .03 * this.dusk); if (this.home) set(this.wing, 0); }
  wings(v) { if (!this.ready) return; const t = this.ac.currentTime; if (t - (this.last.wings || 0) < .08) return; this.last.wings = t; this.wing.gain.setTargetAtTime(.055 * v, t, .15); this.beat.frequency.setTargetAtTime(13 + 9 * v, t, .2); }
  every(k, s) { if (!this.ready) return true; const t = this.ac.currentTime; if (t - (this.last[k] ?? -9) < s) return true; this.last[k] = t; return false; }

  env(g, t, a, peak, d) { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); }
  burst(t, f, q, peak, dur, wet = .25, att = .002) { const ac = this.ac, s = ac.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 1.6; const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const g = ac.createGain(); this.env(g, t, att, peak, dur); s.connect(b); b.connect(g); g.connect(this.dry); if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w); w.connect(this.wet); } s.start(t, Math.random() * 4); s.stop(t + dur + att + .1); }
  tone(t, f0, f1, peak, dur, wet = .3, att = .004) { const ac = this.ac, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * .8); this.env(g, t, att, peak, dur); o.connect(g); g.connect(this.dry); const w = ac.createGain(); w.gain.value = wet; g.connect(w); w.connect(this.wet); o.start(t); o.stop(t + dur + att + .1); }
  bubble(t) { const f = 340 + Math.random() * 900; this.tone(t, f, f * (1.2 + Math.random() * .5), .005 + .014 * Math.random(), .04 + .07 * Math.random(), .15); }
  bird(t) { const f = 2300 + Math.random() * 1300, n = 2 + Math.floor(Math.random() * 3); for (let k = 0; k < n; k++) this.tone(t + k * (.13 + Math.random() * .05), f * (1 + .08 * k), f * (.86 + .3 * Math.random()), .009, .09, 1.6); }
  owl(t) { for (const [d, l] of [[0, .3], [.55, .16], [.80, .5]]) this.tone(t + d, 340, 318, .016, l, 2.4, .07); }

  pluck(i, t, vel = .3, wet = .8) {
    if (!this.ready) return; const ac = this.ac, f = NOTES[i]; let b = this.strings.get(i);
    if (!b) { // a string, made once: a burst of noise going round and round, losing a little each time
      const sr = ac.sampleRate, n = Math.floor(sr * 3.4), P = sr / f, N = Math.floor(P - .5), fr = P - .5 - N; b = ac.createBuffer(1, n, sr); const d = b.getChannelData(0); let lp = 0; const seed = new Float32Array(N + 2); for (let k = 0; k < N; k++) { lp += .42 * ((Math.random() * 2 - 1) - lp); seed[k] = lp; } const at = Math.floor(N * .18);
      for (let k = 0; k < n; k++) { if (k < N) d[k] = seed[k] - .8 * seed[(k + N - at) % N]; else { const a = d[k - N], c = k > N ? d[k - N - 1] : 0, e = k > N + 1 ? d[k - N - 2] : 0; d[k] = .9985 * .5 * ((1 - fr) * a + c + fr * e); } } let m = 0; for (let k = 0; k < n; k++) m = Math.max(m, Math.abs(d[k])); for (let k = 0; k < n; k++) d[k] = d[k] / m * Math.min(1, (n - k) / 6000); this.strings.set(i, b);
    }
    const s = ac.createBufferSource(); s.buffer = b; const lpf = ac.createBiquadFilter(); lpf.type = 'lowpass'; lpf.frequency.value = 1500 + 3200 * vel; const g = ac.createGain(); g.gain.value = vel; s.connect(lpf); lpf.connect(g); g.connect(this.dry); const w = ac.createGain(); w.gain.value = wet; g.connect(w); w.connect(this.wet); s.start(t);
  }
  bell(i, t, v = .05) { const f = NOTES[i] * 2; this.tone(t, f, f * .999, v, 1.3, 1.1); this.tone(t, f * 2.76, f * 2.75, v * .22, .5, .8); }
  tune() { return TUNES[this.w.indexOf(Math.max(...this.w))]; }
  phrase(t) { const s = this.tune(), n = 2 + Math.floor(Math.random() * 3); let i = Math.floor(Math.random() * s.length), at = t + .05; for (let k = 0; k < n; k++) { this.pluck(s[i], at, .09 + .07 * Math.random()); if (this.w[1] > .5 && k === n - 1) this.bell(s[i], at + .5, .018); at += [.38, .55, .76, 1.1][Math.floor(Math.random() * 4)]; i = Math.max(0, Math.min(s.length - 1, i + [-2, -1, 1, 1, 2][Math.floor(Math.random() * 5)])); } }

  near(what, k) { // something stirs close by
    if (this.every(what, { rustle: .22, hop: .16, plop: .3, bird: .8, puff: .3, hello: .7, chirp: 1.5, croak: .9, snuffle: .6 }[what] || .2)) return; const t = this.ac.currentTime + .01, v = k * k;
    if (what === 'rustle') for (let i = 0; i < 5; i++) this.burst(t + i * .04 + Math.random() * .03, 2400 + Math.random() * 2400, .8, .07 * v * (1 - i * .15), .07, .2, .012);
    else if (what === 'hop') { this.tone(t, 130, 64, .16 * v, .12, .2); this.burst(t, 1900, .8, .05 * v, .08); }
    else if (what === 'plop') { this.tone(t, 420, 130, .24 * v, .16, .5); this.tone(t + .09, 260, 720, .10 * v, .11, .6); this.burst(t, 1500, .7, .2 * v, .28, .4, .006); }
    else if (what === 'bird') { for (let i = 0; i < 7; i++) this.burst(t + i * .07, 900, .7, .09 * v * (1 - i * .1), .05, .2, .015); this.bird(t + .1); }
    else if (what === 'hello') { const s = this.tune(), i = 3 + Math.floor(Math.random() * 3); this.pluck(s[i], t, .10 + .06 * v, 1); this.pluck(s[Math.min(s.length - 1, i + 2)], t + .13, .10 + .06 * v, 1); this.bell(s[Math.min(s.length - 1, i + 2)], t + .16, .018); }
    else if (what === 'chirp') this.bird(t);
    else if (what === 'croak') { this.tone(t, 205, 168, .075 * v, .10, .5, .012); this.tone(t + .15, 236, 186, .085 * v, .14, .5, .012); }
    else if (what === 'snuffle') for (let i = 0; i < 4; i++) this.burst(t + i * .11, 700 + 260 * (i % 2), 1.6, .05 * v, .06, .15, .02);
    else if (what === 'puff') { this.burst(t, 1800, .4, .10, .7, .6, .10); this.bell(9, t + .1, .02); this.bell(11, t + .3, .02); this.bell(13, t + .55, .016); }
  }
  drop() { if (this.every('drop', .12)) return; const t = this.ac.currentTime, f = 480 + Math.random() * 380; this.tone(t, f, f * 1.9, .05, .09, .8); }
  dew() { if (!this.ready) return; const t = this.ac.currentTime, s = this.tune(), i = Math.floor(Math.random() * 3) + 4; this.bell(s[i], t, .06); this.bell(s[Math.min(s.length - 1, i + 1)], t + .11, .05); }
  settle() { if (!this.ready) return; const t = this.ac.currentTime; this.pluck(8, t + .02, .13, 1.2); this.pluck(5, t + .30, .11, 1.2); }
  point(i) { if (this.ready) this.pluck([5, 7, 9][i], this.ac.currentTime + .01, .11, 1.2); }
  open() { if (!this.ready) return; const t = this.ac.currentTime; [3, 5, 8, 10].forEach((n, i) => this.pluck(n, t + .05 + i * .24, .22 - i * .03, 1.1)); this.home = false; }
  // one of eight notes, low to high, from the land she is in; soft adds the sound of a finger pressing earth
  chime(i, v = 1, soft) { if (!this.ready) return; const t = this.ac.currentTime + .005, n = this.tune()[i]; if (soft) { this.tone(t, 150, 80, .12, .09, .2); this.burst(t, 900, .9, .06, .07); this.pluck(n, t + .03, .16 * v, 1); } else { this.pluck(n, t, .15 * v, 1.1); this.bell(n, t, .045 * v); } this.nextPluck = Math.max(this.nextPluck || 0, t + 6); }
  brush() { if (this.every('brush', .075)) return; this.burst(this.ac.currentTime, 2200 + Math.random() * 1400, .7, .011 + .008 * Math.random(), .09, .1, .025); }
  stir(v) { if (v < .04 || this.every('stir', .11)) return; const t = this.ac.currentTime; this.burst(t, 520 + 380 * v, .8, .035 * v, .16, .3, .05); if (Math.random() < .16 * v) { const s = this.tune(); this.bell(s[2 + Math.floor(Math.random() * 6)], t, .014); } }
  pour() { if (!this.ready) return; const t = this.ac.currentTime, s = this.tune(); for (let i = 0; i < 6; i++) this.burst(t + i * .07, 3800 - i * 260, .8, .018, .10, .5, .03); [6, 4, 3].forEach((k, i) => this.bell(s[k], t + .35 + i * .12, .022)); }
  gift() { if (!this.ready) return; const t = this.ac.currentTime + .02, s = this.tune(); [0, 2, 4, 6, 7].forEach((k, i) => { this.pluck(s[k], t + i * .16, .20 - i * .015, 1.1); if (i > 1) this.bell(s[k], t + .06 + i * .16, .030); }); this.nextPluck = t + 6; }
  tick() { if (this.ready) this.pluck(7, this.ac.currentTime, .06, .5); }
  place1() { if (!this.ready) return; const t = this.ac.currentTime, s = this.tune(), i = Math.floor(Math.random() * 4) + 2; this.tone(t, 190, 95, .14, .09, .25); this.burst(t, 1200, .9, .08, .06); this.pluck(s[i], t + .05, .20); this.bell(s[i], t + .12, .025); }
  grow() { if (!this.ready) return; const t = this.ac.currentTime, s = this.tune(); s.forEach((n, i) => { this.tone(t + i * .15, 180 + i * 12, 100, .08, .08, .2); this.pluck(n, t + .05 + i * .15, .19 - i * .008, 1); }); this.bell(s.at(-1), t + 1.3, .05); this.nextPluck = t + 6; }
  finale() { if (!this.ready) return; const t = this.ac.currentTime + .05; [0, 3, 5, 7, 8, 10, 11, 13].forEach((n, i) => this.pluck(n, t + i * .27, .30 - i * .015)); [5, 9, 12].forEach((n, i) => this.bell(n, t + 2.4 + i * .1, .05)); this.nextPluck = t + 7; }
}
