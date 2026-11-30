'use strict';
/* ===== audio: all synthesized. Each place has its own generative track that builds one layer at a time as the place wakes.
   Wake level 0: drone and a few lonely notes. 1: chords. 2: bass and drums. 3: arpeggio or counter-line. 4: lead, filter fully open.
   Effects are tuned to the track's key and share its reverb. ===== */
var SND = (function () {
  var ac = null, comp, master, mus, tone, pump, sfx, amb, rev, dly, wow, nbuf, rainG, roomG, L = {};
  var muted = false, power = 0, level = 0, timer = null, step = 0, bar = 0, nextT = 0, track = null, want = { id: 'road', seed: 7 }, lastBank = 0, combo = 0, comboT = 0;
  var MINOR = [0, 2, 3, 5, 7, 8, 10], PENT = [0, 3, 5, 7, 10];
  /* one style per place. filt: low-pass on each layer. send: reverb amount per layer */
  var STYLES = {
    road: { kind: 'lofi', bpm: 74, swing: 0.3, roots: [50, 48, 53, 45], progs: [[0, 5, 2, 6], [0, 3, 6, 2], [5, 6, 0, 0], [3, 6, 2, 5]], toneLo: 1100, toneHi: 5600, pump: 0,
      filt: { drone: 900, chords: 2600, bass: 420, drums: 5200, arp: 2400, lead: 2600 } },
    bowl: { kind: 'synth', bpm: 98, swing: 0, roots: [45, 52, 47, 50], progs: [[0, 5, 2, 6], [0, 6, 5, 6], [0, 2, 6, 5], [5, 6, 0, 2]], toneLo: 1000, toneHi: 9000, pump: 1,
      filt: { drone: 900, chords: 2600, bass: 700, drums: 9000, arp: 3400, lead: 3000 } },
    arcade: { kind: 'chip', bpm: 112, swing: 0, roots: [48, 53, 46, 51], progs: [[0, 3, 5, 4], [0, 5, 6, 0], [0, 6, 5, 4], [3, 5, 0, 6]], toneLo: 1100, toneHi: 8000, pump: 1,
      filt: { drone: 900, chords: 2600, bass: 900, drums: 8000, arp: 3600, lead: 3400 } }
  };
  var SEND = { drone: 0.5, chords: 0.35, bass: 0, drums: 0.14, arp: 0.3, lead: 0.4 };
  var ARPS = [[0, 1, 2, 3, 4, 3, 2, 1], [0, 2, 1, 3, 2, 4, 3, 5], [0, 1, 2, 4, 2, 1, 0, 3], [4, 2, 1, 0, 2, 1, 3, 2]];
  var RHY = [[0, 3, 6, 8, 12], [0, 2, 4, 8, 11, 14], [2, 6, 8, 10, 14], [0, 4, 6, 10, 12]];
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function H(f) { return { f: f }; }
  function deg(d, oct) { return track.root + MINOR[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7) + 12 * (oct || 0); }
  function fold(m) { return m > track.root + 18 ? m - 12 : m; }   // keep chord voicings in one register
  function pent(i, oct) { return (track ? track.root : 50) + PENT[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5) + 12 * (oct === undefined ? 1 : oct); }

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; return; }
    comp = ac.createDynamicsCompressor(); comp.threshold.value = -20; comp.knee.value = 14; comp.ratio.value = 3.5; comp.attack.value = 0.008; comp.release.value = 0.28;
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.85; comp.connect(master); master.connect(ac.destination);
    // reverb: a generated hall, darker toward the tail. delay: a filtered echo for leads and arpeggios
    var len = Math.floor(ac.sampleRate * 2.6), ir = ac.createBuffer(2, len, ac.sampleRate), c, i;
    for (c = 0; c < 2; c++) { var d = ir.getChannelData(c), lp = 0; for (i = 0; i < len; i++) { var k = i / len, a = 0.6 - 0.5 * k; lp += a * ((Math.random() * 2 - 1) - lp); d[i] = lp * Math.pow(1 - k, 2.6) * (i < 400 ? i / 400 : 1); } }
    rev = ac.createConvolver(); rev.buffer = ir; var rg = ac.createGain(); rg.gain.value = 0.9; rev.connect(rg); rg.connect(comp);
    dly = ac.createDelay(1.5); var fb = ac.createGain(), df = ac.createBiquadFilter(), dg = ac.createGain(); fb.gain.value = 0.34; df.type = 'lowpass'; df.frequency.value = 2200; dg.gain.value = 0.5;
    dly.connect(df); df.connect(fb); fb.connect(dly); df.connect(dg); dg.connect(comp);
    // music: layers -> (pump) -> tone filter -> music level
    mus = ac.createGain(); mus.gain.value = 0; mus.connect(comp);
    tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 700; tone.Q.value = 0.4; tone.connect(mus);
    pump = ac.createGain(); pump.connect(tone);
    ['drone', 'chords', 'bass', 'drums', 'arp', 'lead'].forEach(function (n) {
      var g = ac.createGain(), f = ac.createBiquadFilter(), s = ac.createGain(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 2000; f.Q.value = 0.5; s.gain.value = SEND[n];
      g.connect(f); f.connect(n === 'drums' || n === 'lead' ? tone : pump); f.connect(s); s.connect(rev);
      if (n === 'lead' || n === 'arp') { var e = ac.createGain(); e.gain.value = n === 'lead' ? 0.3 : 0.22; f.connect(e); e.connect(dly); }
      L[n] = { g: g, f: f, on: false };
    });
    sfx = ac.createGain(); sfx.gain.value = 0.8; sfx.connect(comp); var ss = ac.createGain(); ss.gain.value = 0.22; sfx.connect(ss); ss.connect(rev);
    amb = ac.createGain(); amb.gain.value = 1; amb.connect(comp);
    nbuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); var nd = nbuf.getChannelData(0); for (i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    // rain is only a faint low rumble, and indoor places get a fainter one. No hiss, no vinyl dust: nothing in the bed sits above 400 Hz
    function bed(type, f, q, vol) { var s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nbuf; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = vol; s.connect(fl); fl.connect(g); g.connect(amb); s.start(0, Math.random()); return g; }
    rainG = ac.createGain(); rainG.gain.value = 0; rainG.connect(amb);
    var r2 = bed('lowpass', 300, 0.5, 0.045); r2.disconnect(); r2.connect(rainG);
    roomG = bed('lowpass', 140, 0.5, 0);
    wow = ac.createOscillator(); wow.frequency.value = 0.37; var wg = ac.createGain(); wg.gain.value = 7; wow.connect(wg); wow.start(); wow = wg;
    nextT = ac.currentTime + 0.15; timer = setInterval(sched, 50);
    applyTrack(); setPower(power); setRain(rainV);
  }

  /* ---------- voices ---------- */
  /* one enveloped oscillator. m is a MIDI note number, or H(hertz) for a raw frequency */
  function osc(type, m, t, dur, dest, vol, att, rel, det, slide) {
    var o = ac.createOscillator(), g = ac.createGain(), f = typeof m === 'object' ? m.f : hz(m); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    if (det) o.detune.value = det;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.setTargetAtTime(0, t + Math.max(att, dur - rel), rel / 3 + 0.004);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + rel * 2 + 0.05); return o;
  }
  function noise(t, dur, dest, vol, type, f0, f1, q, att) {
    var s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nbuf; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f0, t); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur); fl.Q.value = q || 0.7;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + (att || 0.003)); g.gain.setTargetAtTime(0, t + (att || 0.003), dur / 3.5);
    s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, Math.random() * 1.5); s.stop(t + dur * 2 + 0.1);
  }
  /* electric piano: soft sine with a bell partial and a little tape wobble */
  function keys(m, t, dur, vel, dest) { var o = osc('sine', m, t, dur, dest, 0.085 * vel, 0.008, Math.min(1.2, dur * 0.6)); wow.connect(o.detune); osc('sine', m + 12, t, dur * 0.5, dest, 0.02 * vel, 0.004, 0.3); osc('triangle', m, t, dur, dest, 0.026 * vel, 0.01, Math.min(1, dur * 0.5), 5); }
  function pad(m, t, dur, vel, dest) { osc('sawtooth', m, t, dur, dest, 0.065 * vel, 0.35, 0.9, -8); osc('sawtooth', m, t, dur, dest, 0.065 * vel, 0.35, 0.9, 8); }
  function kick(t, vol) { osc('sine', H(150), t, 0.2, L.drums.g, vol, 0.002, 0.12, 0, 46); osc('triangle', H(240), t, 0.05, L.drums.g, vol * 0.25, 0.001, 0.03, 0, 110); if (track.pump && level >= 2) { pump.gain.cancelScheduledValues(t); pump.gain.setValueAtTime(0.5, t); pump.gain.linearRampToValueAtTime(1, t + 0.24); } }
  function snare(t, vol, long) { noise(t, long ? 0.26 : 0.13, L.drums.g, vol, 'bandpass', 1700, null, 0.7); osc('sine', H(188), t, 0.09, L.drums.g, vol * 0.5, 0.002, 0.06, 0, 150); }
  function hat(t, vol) { noise(t, 0.035, L.drums.g, vol, 'highpass', 7200); }

  /* ---------- the composer: runs once per sixteenth note ---------- */
  function motif(id) {
    if (track.mot[id]) return track.mot[id];
    var r = mulberry32((track.seed + id * 977) | 0), out = [], idx = 2 + Math.floor(r() * 4), b, i;
    for (b = 0; b < 2; b++) { var rh = RHY[Math.floor(r() * RHY.length)]; for (i = 0; i < rh.length; i++) if (r() < 0.8) { idx = Math.max(0, Math.min(9, idx + [-2, -1, -1, 0, 1, 1, 2][Math.floor(r() * 7)])); out.push({ s: b * 16 + rh[i], i: idx, len: 2 + Math.floor(r() * 3) }); } }
    if (out.length) out[out.length - 1].i = [0, 2, 5, 7][Math.floor(r() * 4)];   // land the phrase on the root or the fifth
    return (track.mot[id] = out);
  }
  function note(s, b, t, sd) {
    var k = track.kind, d = track.progs[Math.floor(b / 8) % 2][b % 4], lv = level, barLen = sd * 16, i, r = Math.random;
    // 0: drone, and a few lonely notes while the place is asleep
    if (s === 0 && b % 2 === 0) { osc('sine', deg(0, -1), t, barLen * 2, L.drone.g, 0.04, 1.4, 1.6); osc('triangle', deg(0, 0), t, barLen * 2, L.drone.g, 0.035, 1.6, 1.6); osc('sine', deg(4, 0), t, barLen * 2, L.drone.g, 0.03, 1.8, 1.6); }
    if (lv === 0 && ((s === 0 && b % 2 === 0) || (s === 10 && b % 4 === 1) || (s === 6 && b % 4 === 3))) keys(deg(d + [2, 4, 6, 8][Math.floor(r() * 4)], 1), t, barLen, 1.1, L.drone.g);
    // 1: chords, rootless, strummed a little
    if (L.chords.on && s === 0) for (i = 0; i < 4; i++) (k === 'lofi' ? keys : pad)(fold(deg(d + 2 + i * 2, 0)), t + i * 0.022 + r() * 0.006, barLen * (k === 'lofi' ? 0.95 : 1.02), k === 'lofi' ? 0.9 : 0.8, L.chords.g);
    if (L.chords.on && k === 'lofi' && lv >= 3 && s === 10) for (i = 0; i < 3; i++) keys(deg(d + 4 + i * 2, 0), t + i * 0.02, barLen * 0.35, 0.5, L.chords.g);
    // 2: bass
    if (L.bass.on) {
      if (k === 'lofi') { if (s === 0) { osc('sine', deg(d, -1), t, sd * 7, L.bass.g, 0.16, 0.012, 0.25); osc('triangle', deg(d, -1), t, sd * 6, L.bass.g, 0.09, 0.012, 0.2); } if (s === 10) osc('sine', deg(d + 4, -2) + (deg(d + 4, -2) < 36 ? 12 : 0), t, sd * 3.5, L.bass.g, 0.18, 0.012, 0.15); if (s === 14 && b % 2) osc('sine', deg(d + 6, -2) + (deg(d + 6, -2) < 36 ? 12 : 0), t, sd * 1.8, L.bass.g, 0.14, 0.01, 0.1); }
      else if (k === 'synth') { if (s % 2 === 0) { var bo = (s === 6 || s === 14) ? 0 : -1; osc('sawtooth', deg(d, bo), t, sd * 1.7, L.bass.g, 0.13, 0.004, 0.1); osc('sine', deg(d, -1), t, sd * 1.7, L.bass.g, 0.03, 0.004, 0.1); } }
      else if ([0, 3, 6, 8, 11, 14].indexOf(s) >= 0) { osc('square', deg(s === 6 || s === 14 ? d + 4 : d, s === 11 ? 0 : -1), t, sd * 1.6, L.bass.g, 0.07, 0.004, 0.08); osc('sine', deg(d, -1), t, sd * 1.6, L.bass.g, 0.03, 0.004, 0.08); }
    }
    // 1-2: drums. A soft pulse first, then the full kit
    if (L.drums.on) {
      var full = lv >= 2, fill = full && lv >= 4 && b % 8 === 7 && s >= 12;
      if (k === 'lofi') { if (s === 0 || (full && (s === 7 || s === 10))) kick(t, s === 0 ? 0.34 : 0.24); if (full && (s === 4 || s === 12)) snare(t, 0.16); if (full && s % 2 === 0) hat(t, s % 4 === 2 ? 0.07 : 0.04); if (full && s === 15 && r() < 0.35) hat(t, 0.02); }
      else { if (s % 4 === 0 && (full || s % 8 === 0)) kick(t, 0.2); if (full && (s === 4 || s === 12)) snare(t, 0.2, k === 'synth'); if (full) hat(t, s % 4 === 2 ? 0.075 : 0.03); if (k === 'chip' && full && s === 10) kick(t, 0.14); }
      if (fill) osc('sine', H(190 - (s - 12) * 26), t, 0.16, L.drums.g, 0.22, 0.002, 0.1, 0, 70);
    }
    // 3: arpeggio (a counter-line on the lo-fi track)
    if (L.arp.on) {
      if (k === 'lofi') { var cm = motif(40 + (Math.floor(b / 2) % 2)); for (i = 0; i < cm.length; i++) if (cm[i].s === (b % 2) * 16 + s && i % 2 === 0) osc('triangle', pent(cm[i].i, 1), t, sd * 3, L.arp.g, 0.05, 0.006, 0.3); }
      else if (k === 'synth' || s % 2 === 0 || lv >= 4) { var ai = track.arp[s % 8], an = deg(d + 2 * (ai % 4), 1 + Math.floor(ai / 4)); osc(k === 'chip' ? 'square' : 'sawtooth', an, t, sd * 0.9, L.arp.g, k === 'chip' ? 0.05 : 0.065, 0.003, 0.07); }
    }
    // 4: the lead. It rests every fourth phrase
    if (L.lead.on) {
      var p = Math.floor(b / 2), ph = motif([0, 0, 1, 0][p % 4] + 3 * (Math.floor(p / 8) % 3)), at = (b % 2) * 16 + s;
      if (p % 4 !== 3 || k !== 'lofi') for (i = 0; i < ph.length; i++) if (ph[i].s === at) {
        var m = pent(ph[i].i, k === 'lofi' ? 1 : 2) - (k === 'lofi' ? 0 : 12), du = sd * ph[i].len * 1.1;
        if (k === 'lofi') { osc('sine', H(hz(m) * 0.985), t, du, L.lead.g, 0.1, 0.02, 0.25, 0, hz(m)); osc('triangle', m, t, du, L.lead.g, 0.025, 0.02, 0.2); }
        else if (k === 'synth') { osc('sawtooth', m, t, du, L.lead.g, 0.07, 0.015, 0.2, -9); osc('sawtooth', m, t, du, L.lead.g, 0.07, 0.015, 0.2, 9); }
        else { osc('square', m, t, du, L.lead.g, 0.06, 0.006, 0.15); osc('square', m + 12, t, du * 0.5, L.lead.g, 0.012, 0.006, 0.1); }
      }
    }
  }
  function sched() {
    if (!ac || ac.state !== 'running' || !track) return;
    if (nextT < ac.currentTime) nextT = ac.currentTime + 0.05;   // the tab was asleep: pick the beat back up instead of rushing to catch up
    var sd = 60 / track.bpm / 4;
    while (nextT < ac.currentTime + 0.22) { note(step, bar, nextT + (step % 2 ? track.swing * sd : 0), sd); step++; if (step >= 16) { step = 0; bar++; } nextT += sd; }
  }

  /* ---------- track and level ---------- */
  function applyTrack() {
    var st = STYLES[want.id] || STYLES.road, r = mulberry32((want.seed ^ 0x7ac3) | 0), a = Math.floor(r() * st.progs.length), b = (a + 1 + Math.floor(r() * (st.progs.length - 1))) % st.progs.length;
    track = { id: want.id, seed: want.seed | 0, kind: st.kind, bpm: st.bpm, swing: st.swing, root: st.roots[Math.floor(r() * st.roots.length)], progs: [st.progs[a], st.progs[b]], arp: ARPS[Math.floor(r() * ARPS.length)], pump: st.pump, st: st, mot: {} };
    if (!ac) return;
    var t = ac.currentTime; step = 0; bar = 0; nextT = t + 0.3;
    for (var n in L) L[n].f.frequency.setTargetAtTime(st.filt[n], t, 0.2);
    dly.delayTime.setTargetAtTime(60 / st.bpm * 0.75, t, 0.05); pump.gain.cancelScheduledValues(t); pump.gain.setTargetAtTime(1, t, 0.05);
    mus.gain.cancelScheduledValues(t); mus.gain.setValueAtTime(0, t); setPower(power);
  }
  function setTrack(id, seed) { if (track && want.id === id && want.seed === seed) return; want = { id: id, seed: seed }; applyTrack(); }
  function setPower(p) {
    power = p; level = Math.floor(p * 4 + 0.001); if (!ac || !track) return;
    var t = ac.currentTime, on = { drone: 1, chords: level >= 1, bass: level >= 2, drums: level >= 1, arp: level >= 3, lead: level >= 4 }, st = track.st;
    for (var n in L) { L[n].on = !!on[n]; L[n].g.gain.setTargetAtTime(on[n] ? (n === 'drone' && level >= 2 ? 0.5 : 1) : 0, t, on[n] ? 0.5 : 0.25); }
    tone.frequency.setTargetAtTime(st.toneLo * Math.pow(st.toneHi / st.toneLo, Math.min(1, p)), t, 0.6);
    mus.gain.setTargetAtTime(0.62 + 0.2 * Math.min(1, p), t, 0.8);
  }
  var rainV = 1;
  function setRain(v) { rainV = v; if (!ac) return; rainG.gain.setTargetAtTime(0.55 * v, ac.currentTime, 1.2); roomG.gain.setTargetAtTime(v < 0.5 ? 0.03 : 0, ac.currentTime, 1.2); }

  /* ---------- effects ---------- */
  var FX = {
    click: function (t) { osc('sine', H(660), t, 0.05, sfx, 0.06, 0.002, 0.03); osc('triangle', H(990), t, 0.03, sfx, 0.02, 0.002, 0.02); },
    putt: function (t, p) { osc('sine', H(150), t, 0.13, sfx, 0.22 + 0.2 * p, 0.003, 0.08, 0, 68); noise(t, 0.04, sfx, 0.06 + 0.06 * p, 'lowpass', 900); },
    bank: function (t, s) { if (t - lastBank < 0.04) return; lastBank = t; osc('sine', H(230 + Math.random() * 40), t, 0.07, sfx, Math.min(0.14, 0.04 + s * 0.015), 0.002, 0.04, 0, 150); },
    bumper: function (t) { var m = pent(2 + Math.floor(Math.random() * 5), 1); osc('sine', m, t, 0.5, sfx, 0.13, 0.003, 0.35); osc('sine', m + 12, t, 0.2, sfx, 0.04, 0.003, 0.15); },
    bar: function (t) { osc('sine', H(130), t, 0.1, sfx, 0.16, 0.003, 0.06, 0, 78); },
    pin: function (t) { noise(t, 0.05, sfx, 0.12, 'bandpass', 1050 + Math.random() * 200, null, 4); noise(t + 0.03, 0.05, sfx, 0.07, 'bandpass', 1700, null, 5); osc('sine', H(520), t, 0.06, sfx, 0.05, 0.002, 0.04, 0, 300); },
    strike: function (t) { for (var i = 0; i < 5; i++) noise(t + i * 0.045 + Math.random() * 0.02, 0.06, sfx, 0.1, 'bandpass', 900 + Math.random() * 900, null, 4); [0, 2, 4, 5].forEach(function (n, i) { osc('sine', pent(n, 1), t + 0.12 + i * 0.06, 0.9, sfx, 0.09, 0.004, 0.6); }); },
    pipe: function (t) { osc('sine', H(520), t, 0.24, sfx, 0.13, 0.01, 0.1, 0, 140); osc('sine', H(140), t + 0.24, 0.2, sfx, 0.12, 0.01, 0.1, 0, 520); },
    splash: function (t) { noise(t, 0.5, sfx, 0.2, 'lowpass', 1800, 300, 0.7, 0.02); },
    skip: function (t) { noise(t, 0.07, sfx, 0.08, 'bandpass', 1400, null, 1.5); },
    ticket: function (t) { if (t - comboT > 1.3) combo = 0; comboT = t; var m = pent(combo++ % 10, 1); osc('sine', m, t, 0.3, sfx, 0.12, 0.003, 0.22); osc('sine', m + 12, t, 0.15, sfx, 0.03, 0.003, 0.1); },
    split: function (t) { osc('sine', pent(3, 1), t, 0.12, sfx, 0.1, 0.003, 0.08); osc('sine', pent(5, 1), t + 0.05, 0.16, sfx, 0.1, 0.003, 0.1); },
    boost: function (t) { noise(t, 0.3, sfx, 0.1, 'bandpass', 400, 3000, 1.2, 0.03); osc('sine', H(110), t, 0.3, sfx, 0.1, 0.02, 0.1, 0, 440); },
    hop: function (t) { osc('sine', H(260), t, 0.17, sfx, 0.15, 0.004, 0.08, 0, 620); },
    brake: function (t) { noise(t, 0.16, sfx, 0.13, 'lowpass', 2400, 500); },
    sink: function (t) { osc('sine', H(130), t, 0.2, sfx, 0.28, 0.003, 0.12, 0, 64); [0, 2, 4, 5].forEach(function (n, i) { osc('sine', pent(n, 1), t + 0.08 + i * 0.075, 1.1, sfx, 0.1, 0.004, 0.8); }); },
    ace: function (t) { noise(t, 0.9, sfx, 0.05, 'bandpass', 500, 5000, 1, 0.5); [0, 2, 4, 5, 7, 9].forEach(function (n, i) { osc('sine', pent(n, 1), t + 0.3 + i * 0.08, 1.4, sfx, 0.09, 0.004, 1); }); },
    buy: function (t) { osc('sine', pent(2, 1), t, 0.25, sfx, 0.11, 0.003, 0.18); osc('sine', pent(4, 1), t + 0.08, 0.4, sfx, 0.11, 0.003, 0.3); },
    deny: function (t) { osc('sine', H(180), t, 0.1, sfx, 0.11, 0.004, 0.06, 0, 150); osc('sine', H(170), t + 0.13, 0.12, sfx, 0.11, 0.004, 0.08, 0, 130); },
    wake: function (t) { noise(t, 1.3, sfx, 0.06, 'bandpass', 500, 4500, 1, 0.9); [0, 2, 4].forEach(function (n) { osc('sawtooth', pent(n, 0), t + 0.2, 1.8, L.chords.g, 0.03, 0.9, 0.8); }); },
    thunder: function (t) { noise(t, 3, sfx, 0.2, 'lowpass', 170, 50, 0.5, 0.18); noise(t, 0.8, sfx, 0.05, 'lowpass', 420, 120, 0.5, 0.05); },
    over: function (t) { [4, 2, 1, -5].forEach(function (n, i) { osc('sine', pent(n, 1), t + i * 0.32, 1.4, sfx, 0.12, 0.01, 1); }); },
    win: function (t) { [-5, 0, 2, 4, 5].forEach(function (n) { osc('sawtooth', pent(n, 0), t, 3.2, L.chords.g, 0.03, 0.5, 1.6); }); [0, 2, 4, 5, 7, 9, 10].forEach(function (n, i) { osc('sine', pent(n, 1), t + i * 0.12, 1.6, sfx, 0.1, 0.004, 1.2); }); }
  };
  function play(name, a) { if (!ac || muted || ac.state !== 'running' || !track) return; try { FX[name](ac.currentTime, a || 0); } catch (e) { /* audio is optional */ } }
  function setMuted(m) { muted = m; if (ac) master.gain.setTargetAtTime(m ? 0 : 0.85, ac.currentTime, 0.05); }
  function pause(p) { if (!ac) return; if (p) ac.suspend(); else ac.resume(); }
  return { init: init, play: play, setPower: setPower, setTrack: setTrack, setMuted: setMuted, isMuted: function () { return muted; }, pause: pause, setRain: setRain, _dbg: function () { return { ac: ac, out: comp, level: level, track: track }; } };
})();
