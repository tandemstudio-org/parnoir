'use strict';
/* ===== audio: all synthesized. Each place has its own generative track that builds one layer at a time as the place wakes.
   Wake level 0: drone and a few lonely notes. 1: chords. 2: bass and drums. 3: arpeggio or counter-line. 4: lead, filter fully open.
   Effects are tuned to the track's key and share its reverb.
   The game plays along: wall hits walk a drum kit, obstacles ring in key, the floor under the ball colours the mix, and pulling back to aim
   leans on the drone. The track is re-seeded for every hole and re-deals its patterns every sixteen bars, so it never plays the same way twice.
   Every played hit snaps to the next thirty-second note and echoes for two bars at most. ===== */
var SND = (function () {
  var swayS = null, ac = null, comp, master, mus, tone, pump, sfx, amb, rev, dly, wow, nbuf, rainG, roomG, perc, shim, bend, fbG, gritDry, gritWet, ebbG, L = {};
  var muted = false, power = 0, level = 0, timer = null, step = 0, bar = 0, nextT = 0, track = null, want = { id: 'road', seed: 7 }, lastBank = 0, combo = 0, comboT = 0;
  var ghost = [], slot = {}, slotN = 0, bankN = 0, pinN = 0, curD = 0, surf = 'none', surfT = 0, tens = null, aimT = 0, aimBend = 0, baseTone = 700, halo = null, moodMul = 1, pending = false, extra = 0, pace = 0, flowN = 0, flowDir = 1, fb0 = 0.34;
  var MINOR = [0, 2, 3, 5, 7, 8, 10], PENT = [0, 3, 5, 7, 10];
  /* one style per place, all slow lo-fi hip hop: Roadside on electric piano, the Bowling Alley with vibes on top, the Arcade over a tape-worn pad.
     filt: low-pass on each layer. The synthwave and chip voices further down are kept for later places but nothing uses them now */
  var MAJOR = [0, 2, 4, 5, 7, 9, 11], PENT_MAJ = [0, 2, 4, 7, 9], DORIAN = [0, 2, 3, 5, 7, 9, 10], MIXO = [0, 2, 4, 5, 7, 9, 10];
  var STYLES = {
    /* the title and course screens: slower, in a major key, with warm major-seventh chords on vibes, so the front door does not sound like the courses */
    title: { kind: 'lofi', flavor: 'vibes', bpm: 66, swing: 0.3, drunk: 0.8, scale: MAJOR, pent: PENT_MAJ, roots: [53, 51, 55], progs: [[3, 2, 1, 0], [0, 5, 3, 4], [3, 4, 2, 5], [0, 3, 5, 4]], toneLo: 900, toneHi: 4200, pump: 0,
      filt: { drone: 800, chords: 2200, bass: 400, drums: 4200, arp: 2000, lead: 2200 } },
    road: { kind: 'lofi', flavor: 'rhodes', bpm: 72, swing: 0.3, drunk: 1, roots: [50, 48, 53, 45], progs: [[0, 5, 2, 6], [0, 3, 6, 2], [5, 6, 0, 0], [3, 6, 2, 5]], toneLo: 1100, toneHi: 5600, pump: 0,
      filt: { drone: 900, chords: 2600, bass: 420, drums: 5200, arp: 2400, lead: 2600 } },
    bowl: { kind: 'lofi', flavor: 'vibes', bpm: 80, swing: 0.28, drunk: 0.9, roots: [45, 52, 47, 50], progs: [[0, 5, 2, 6], [0, 6, 5, 6], [0, 2, 6, 5], [5, 6, 0, 2]], toneLo: 1000, toneHi: 6000, pump: 0,
      filt: { drone: 900, chords: 2800, bass: 460, drums: 5600, arp: 2600, lead: 2800 } },
    roof: { kind: 'lofi', flavor: 'rhodes', bpm: 76, swing: 0.3, drunk: 0.9, scale: [0, 2, 3, 5, 7, 9, 10], roots: [52, 50, 55], progs: [[0, 3, 0, 4], [0, 5, 3, 4], [3, 2, 0, 0], [0, 6, 5, 3]], toneLo: 1000, toneHi: 5200, pump: 0,
      filt: { drone: 850, chords: 2500, bass: 430, drums: 5000, arp: 2300, lead: 2400 } },
    /* the Sun Deck: first light at sea. Lydian for the lift of a sunrise, vibes on top, and the keys sway in pitch with the deck's roll */
    deck: { kind: 'lofi', flavor: 'vibes', bpm: 80, swing: 0.32, drunk: 0.8, scale: [0, 2, 4, 6, 7, 9, 11], pent: [0, 2, 4, 7, 9], roots: [48, 50, 53], progs: [[0, 1, 0, 4], [0, 5, 3, 4], [3, 4, 0, 0], [0, 2, 1, 4]], toneLo: 1000, toneHi: 5000, pump: 0,
      filt: { drone: 850, chords: 2500, bass: 430, drums: 4800, arp: 2300, lead: 2400 } },
    glass: { kind: 'lofi', flavor: 'kalimba', bpm: 84, swing: 0.3, drunk: 0.85, scale: [0, 2, 4, 5, 7, 9, 10], pent: [0, 2, 4, 7, 9], roots: [50, 53, 48], progs: [[0, 3, 4, 0], [0, 6, 3, 4], [3, 0, 6, 4], [0, 4, 3, 3]], toneLo: 1000, toneHi: 5000, pump: 0,
      filt: { drone: 850, chords: 2400, bass: 430, drums: 4800, arp: 2300, lead: 2400 } },
    /* the Summit: sunrise above the clouds. The slowest track, Lydian and wide open, low roots and long keys */
    summit: { kind: 'lofi', flavor: 'rhodes', bpm: 70, swing: 0.3, drunk: 0.9, scale: [0, 2, 4, 6, 7, 9, 11], pent: [0, 2, 4, 7, 9], roots: [45, 50, 47], progs: [[0, 4, 3, 0], [0, 1, 4, 3], [3, 0, 4, 4], [0, 5, 3, 1]], toneLo: 1000, toneHi: 5000, pump: 0,
      filt: { drone: 800, chords: 2400, bass: 420, drums: 4600, arp: 2200, lead: 2300 } },
    /* Dry Gulch, the western street on the Back Lot: a slow minor vamp with a low plucked guitar on top of the keys and a hollow knock like hooves */
    /* The Launch Pad, scene one of Planet Nine: Lydian and weightless. A radio beep like a satellite going over, a countdown that steps down the scale
       once a bar and never reaches one, and a wavering theremin on the lead */
    pad: { kind: 'lofi', flavor: 'radio', bpm: 76, swing: 0.28, drunk: 0.8, scale: [0, 2, 4, 6, 7, 9, 11], pent: [0, 2, 4, 7, 9], roots: [48, 53, 50], progs: [[0, 1, 0, 4], [0, 4, 1, 3], [3, 1, 0, 0], [0, 5, 1, 4]], toneLo: 1000, toneHi: 5000, pump: 0,
      filt: { drone: 800, chords: 2300, bass: 420, drums: 4800, arp: 2200, lead: 2400 } },
    /* The Capsule, scene two of Planet Nine: slower and hollow. A low engine hum that beats against itself, a soft ping that answers late like a tape echo,
       and the set's theremin on the lead */
    cap: { kind: 'lofi', flavor: 'hum', bpm: 72, swing: 0.3, drunk: 0.9, scale: [0, 2, 3, 5, 7, 9, 10], pent: [0, 3, 5, 7, 10], roots: [46, 49, 51], progs: [[0, 3, 0, 4], [0, 6, 3, 4], [3, 4, 0, 0], [0, 5, 3, 6]], toneLo: 1000, toneHi: 5000, pump: 0,
      filt: { drone: 800, chords: 2300, bass: 420, drums: 4800, arp: 2200, lead: 2400 } },
    west: { kind: 'lofi', flavor: 'twang', bpm: 74, swing: 0.34, drunk: 1, scale: [0, 2, 3, 5, 7, 8, 10], pent: [0, 3, 5, 7, 10], roots: [45, 47, 50], progs: [[0, 5, 6, 0], [0, 3, 6, 4], [5, 6, 0, 0], [0, 6, 5, 4]], toneLo: 1000, toneHi: 5000, pump: 0,
      filt: { drone: 800, chords: 2300, bass: 420, drums: 4800, arp: 2200, lead: 2400 } },
    arcade: { kind: 'lofi', flavor: 'tape', bpm: 86, swing: 0.26, drunk: 0.85, roots: [48, 53, 46, 51], progs: [[0, 3, 5, 4], [0, 5, 6, 0], [0, 6, 5, 4], [3, 5, 0, 6]], toneLo: 1100, toneHi: 6400, pump: 0,
      filt: { drone: 900, chords: 2400, bass: 480, drums: 6000, arp: 2200, lead: 2000 } }
  };
  /* the Underside (`deep`, 0 for the places above, then 1 to 7): every step down the same band plays lower, slower and further away. The key drops and
     turns minor, then Phrygian; the echo and the hall grow; the top comes off the mix; and from the third world players leave one at a time, until
     the last is only the drone, the bass and whatever the ball rings. BAND[deep] is who is still playing */
  var PHRYG = [0, 1, 3, 5, 7, 8, 10], DROP = [0, 2, 3, 4, 5, 5, 5, 5], BAND = [null, null, null, { lead: 0 }, { lead: 0, arp: 0 }, { lead: 0, arp: 0, chords: 0 }, { lead: 0, arp: 0, drums: 0 }, { lead: 0, arp: 0, drums: 0, chords: 0 }];
  var TRIM = { drone: 0.7, chords: 0.58, bass: 0.9, drums: 1.4, arp: 0.78, lead: 0.85 };   // where each layer sits in the mix: drums forward, pads back
  var SEND = { drone: 0.5, chords: 0.35, bass: 0, drums: 0.14, arp: 0.3, lead: 0.4 };
  var ARPS = [[0, 1, 2, 3, 4, 3, 2, 1], [0, 2, 1, 3, 2, 4, 3, 5], [0, 1, 2, 4, 2, 1, 0, 3], [4, 2, 1, 0, 2, 1, 3, 2]];
  var KP = [[0, 4, 8, 12], [0, 7, 10], [0, 6, 10], [0, 3, 10], [0, 10, 11], [0, 7, 9, 14]];   // kick patterns: four on the floor, then five broken ones
  var RHY = [[0, 3, 6, 8, 12], [0, 2, 4, 8, 11, 14], [2, 6, 8, 10, 14], [0, 4, 6, 10, 12]];
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function H(f) { return { f: f }; }
  function deg(d, oct) { var sc = track.scale || track.st.scale || MINOR; return track.root + sc[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7) + 12 * (oct || 0); }
  function fold(m) { return m > track.root + 18 ? m - 12 : m; }   // keep chord voicings in one register
  function pent(i, oct) { var ps = (track && (track.pent || track.st.pent)) || PENT; return (track ? track.root : 50) + ps[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5) + 12 * (oct === undefined ? 1 : oct); }

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; return; }
    comp = ac.createDynamicsCompressor(); comp.threshold.value = -20; comp.knee.value = 14; comp.ratio.value = 3.5; comp.attack.value = 0.008; comp.release.value = 0.28;
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.85; var soft = ac.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 3400; soft.Q.value = 0.5; comp.connect(soft); soft.connect(master); master.connect(ac.destination);   // nothing bright gets out
    // reverb: a generated hall, darker toward the tail. delay: a filtered echo for leads and arpeggios
    var len = Math.floor(ac.sampleRate * 2.6), ir = ac.createBuffer(2, len, ac.sampleRate), c, i;
    for (c = 0; c < 2; c++) { var d = ir.getChannelData(c), lp = 0; for (i = 0; i < len; i++) { var k = i / len, a = 0.6 - 0.5 * k; lp += a * ((Math.random() * 2 - 1) - lp); d[i] = lp * Math.pow(1 - k, 2.6) * (i < 400 ? i / 400 : 1); } }
    rev = ac.createConvolver(); rev.buffer = ir; var rg = ac.createGain(); rg.gain.value = 0.9; rev.connect(rg); rg.connect(comp);
    dly = ac.createDelay(1.5); var fb = ac.createGain(), df = ac.createBiquadFilter(), dg = ac.createGain(); fb.gain.value = 0.34; df.type = 'lowpass'; df.frequency.value = 2200; dg.gain.value = 0.5;
    dly.connect(df); df.connect(fb); fb.connect(dly); df.connect(dg); dg.connect(comp); fbG = fb;
    // music: layers -> (pump) -> tone filter -> music level
    mus = ac.createGain(); mus.gain.value = 0; mus.connect(comp);
    tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 700; tone.Q.value = 0.4; tone.connect(mus);
    pump = ac.createGain(); pump.connect(tone);
    ['drone', 'chords', 'bass', 'drums', 'arp', 'lead'].forEach(function (n) {
      var g = ac.createGain(), f = ac.createBiquadFilter(), s = ac.createGain(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 2000; f.Q.value = 0.5; s.gain.value = SEND[n];
      if (n === 'drums') {   // a second, overdriven path for the kit. How much of it you hear changes every sixteen bars
        gritDry = ac.createGain(); gritWet = ac.createGain(); gritWet.gain.value = 0; var pre = ac.createGain(), sh = ac.createWaveShaper(), gl = ac.createBiquadFilter(), cv = new Float32Array(513), ci;
        for (ci = 0; ci < 513; ci++) cv[ci] = Math.tanh((ci / 256 - 1) * 3); pre.gain.value = 3.5; sh.curve = cv; gl.type = 'bandpass'; gl.frequency.value = 1400; gl.Q.value = 0.5;   // the crunch lives in the mids, so it adds bite without adding boom or fizz
        g.connect(gritDry); gritDry.connect(f); g.connect(pre); pre.connect(sh); sh.connect(gl); gl.connect(gritWet); gritWet.connect(f);
      } else g.connect(f);
      if (n === 'chords') { ebbG = ac.createGain(); f.connect(ebbG); ebbG.connect(pump); } else f.connect(n === 'drums' || n === 'lead' ? tone : pump);   // the pads swell and recede on their own slow cycle
      f.connect(s); s.connect(rev);
      if (n === 'lead' || n === 'arp') { var e = ac.createGain(); e.gain.value = n === 'lead' ? 0.3 : 0.22; f.connect(e); e.connect(dly); }
      L[n] = { g: g, f: f, s: s, on: false };
    });
    // the played kit (hits the ball makes), a shimmer send for oil, and one pitch-bend source the drone listens to
    perc = ac.createGain(); perc.gain.value = 0.85; perc.connect(tone); var pv = ac.createGain(); pv.gain.value = 0.12; perc.connect(pv); pv.connect(rev);
    shim = ac.createGain(); shim.gain.value = 0; L.chords.f.connect(shim); shim.connect(dly);
    bend = ac.createConstantSource(); bend.offset.value = 0; bend.start();
    sfx = ac.createGain(); sfx.gain.value = 0.5; sfx.connect(comp); var ss = ac.createGain(); ss.gain.value = 0.22; sfx.connect(ss); ss.connect(rev);
    amb = ac.createGain(); amb.gain.value = 1; amb.connect(comp);
    nbuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); var nd = nbuf.getChannelData(0); for (i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    // rain is only a faint low rumble, and indoor places get a fainter one. No hiss, no vinyl dust: nothing in the bed sits above 400 Hz
    function bed(type, f, q, vol) { var s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nbuf; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = vol; s.connect(fl); fl.connect(g); g.connect(amb); s.start(0, Math.random()); return g; }
    rainG = ac.createGain(); rainG.gain.value = 0; rainG.connect(amb);
    var r2 = bed('lowpass', 300, 0.5, 0.045); r2.disconnect(); r2.connect(rainG);
    roomG = bed('lowpass', 140, 0.5, 0);
    wow = ac.createOscillator(); wow.frequency.value = 0.37; var wg = ac.createGain(); wg.gain.value = 7; wow.connect(wg); wow.start(); wow = wg;
    swayS = ac.createConstantSource(); swayS.offset.value = 0; swayS.connect(wg); swayS.start();   // the deck's roll leans every key note a few cents sharp, then flat
    nextT = ac.currentTime + 0.15; timer = setInterval(sched, 50);
    applyTrack(); setPower(power); setRain(rainV);
  }

  /* ---------- voices ---------- */
  /* one enveloped oscillator. m is a MIDI note number, or H(hertz) for a raw frequency */
  function osc(type, m, t, dur, dest, vol, att, rel, det, slide) {
    var o = ac.createOscillator(), g = ac.createGain(), f = typeof m === 'object' ? m.f : hz(m);
    // calm rule: any note that would land above about 1 kHz is dropped an octave until it does not
    if (typeof m !== 'object') while (f > 1050) f /= 2;
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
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
  function keys(m, t, dur, vel, dest) { var o = osc('sine', m, t, dur, dest, 0.085 * vel, 0.008, Math.min(1.2, dur * 0.6)); wow.connect(o.detune); if (m <= 67) osc('sine', m + 12, t, dur * 0.5, dest, 0.018 * vel, 0.006, 0.3); osc('triangle', m, t, dur, dest, 0.026 * vel, 0.01, Math.min(1, dur * 0.5), 5); }
  function pad(m, t, dur, vel, dest) { osc('sawtooth', m, t, dur, dest, 0.055 * vel, 0.35, 0.9, -8); osc('sawtooth', m, t, dur, dest, 0.055 * vel, 0.35, 0.9, 8); }
  function kick(t, vol) { osc('sine', H(150), t, 0.2, L.drums.g, vol * 0.5, 0.002, 0.12, 0, 46); osc('triangle', H(260), t, 0.06, L.drums.g, vol * 0.5, 0.001, 0.035, 0, 120); if (track.pump && level >= 2) { pump.gain.cancelScheduledValues(t); pump.gain.setValueAtTime(0.5, t); pump.gain.linearRampToValueAtTime(1, t + 0.24); } }
  function snare(t, vol, long) { noise(t, long ? 0.26 : 0.13, L.drums.g, vol, 'bandpass', 1700, null, 0.7); osc('sine', H(188), t, 0.09, L.drums.g, vol * 0.5, 0.002, 0.06, 0, 150); }
  function hat(t, vol) { noise(t, 0.035, L.drums.g, vol * 1.5, 'highpass', 7200); }

  /* ---------- the composer: runs once per sixteenth note ---------- */
  function motif(id) {
    if (track.mot[id]) return track.mot[id];
    var r = mulberry32((track.seed + id * 977) | 0), out = [], idx = 2 + Math.floor(r() * 4), b, i;
    for (b = 0; b < 2; b++) { var rh = RHY[Math.floor(r() * RHY.length)]; for (i = 0; i < rh.length; i++) if (r() < 0.8) { idx = Math.max(0, Math.min(9, idx + [-2, -1, -1, 0, 1, 1, 2][Math.floor(r() * 7)])); out.push({ s: b * 16 + rh[i], i: idx, len: 2 + Math.floor(r() * 3) }); } }
    if (out.length) out[out.length - 1].i = [0, 2, 5, 7][Math.floor(r() * 4)];   // land the phrase on the root or the fifth
    return (track.mot[id] = out);
  }
  function note(s, b, t, sd) {
    var k = track.kind, fl = track.st.flavor, d = track.progs[Math.floor(b / 8) % 2][b % 4], lv = level, barLen = sd * 16, i, r = Math.random;
    // 0: drone, and a few lonely notes while the place is asleep
    if (s === 0 && b % 16 === 0) track.v = roll();   // every sixteen bars the track re-deals its kick pattern, arpeggio, voicing, bass and melodies
    var v = track.v; curD = d;
    if (s === 0 && ebbG) { ebbG.gain.setTargetAtTime(v.pad * (0.82 + 0.18 * Math.sin(b * Math.PI / 4)), t, 0.6); gritWet.gain.setTargetAtTime(v.grit * 0.4, t, 0.4); gritDry.gain.setTargetAtTime(1 - v.grit * 0.5, t, 0.4); }
    if (s === 0 && b % 2 === 0) [osc('sine', deg(0, -1), t, barLen * 2, L.drone.g, 0.04, 1.4, 1.6), osc('triangle', deg(0, 0), t, barLen * 2, L.drone.g, 0.035, 1.6, 1.6), osc('sine', deg(4, 0), t, barLen * 2, L.drone.g, 0.03, 1.8, 1.6)].forEach(function (o) { bend.connect(o.detune); });
    // echoes of what the ball just hit: each one comes back twice, quieter each time, then it is gone
    for (i = ghost.length - 1; i >= 0; i--) { var gh = ghost[i]; if (gh.s === s && b > gh.bar) { hit(gh.v, t + (k === 'lofi' && gh.v !== 'k' ? 0.012 : 0), gh.vel * (gh.life === 2 ? 0.5 : 0.28), gh.m); if (--gh.life <= 0) ghost.splice(i, 1); } }
    if (lv === 0 && ((s === 0 && b % 2 === 0) || (s === 10 && b % 4 === 1) || (s === 6 && b % 4 === 3))) keys(deg(d + [2, 4, 6][Math.floor(r() * 3)], 0), t, barLen, 0.6, L.drone.g);
    // 1: chords, rootless, strummed a little
    if (L.chords.on && s === 0) for (i = 0; i < 4; i++) (k === 'lofi' ? keys : pad)(fold(deg(d + 2 + i * 2, 0)) - (v.inv && i === 3 ? 12 : 0), t + i * 0.022 + r() * 0.006, barLen * (k === 'lofi' ? 0.95 : 1.02), k === 'lofi' ? 0.9 : 0.8, L.chords.g);
    if (L.chords.on && fl === 'tape' && s === 0) for (i = 0; i < 2; i++) pad(deg(d + 2 + i * 4, 0), t, barLen, 0.3, L.chords.g);   // the arcade keeps a faint tape-worn pad under its keys
    if (L.chords.on && fl === 'vibes' && s === 0) osc('sine', deg(d + 4, 0), t + 0.05, barLen * 0.5, L.chords.g, 0.03, 0.006, 0.6);   // the alley rings a vibraphone note on top
    if (L.chords.on && k === 'lofi' && lv >= 3 && s === 10) for (i = 0; i < 3; i++) keys(deg(d + 4 + i * 2, 0), t + i * 0.02, barLen * 0.35, 0.5, L.chords.g);
    // 2: bass
    if (L.bass.on) {
      if (k === 'lofi') { if (s === 0) { osc('sine', deg(d, -1), t, sd * 7, L.bass.g, 0.065, 0.012, 0.25); osc('triangle', deg(d, 0), t, sd * 6, L.bass.g, 0.06, 0.012, 0.2); osc('triangle', deg(d, -1), t, sd * 6, L.bass.g, 0.09, 0.012, 0.2); } if (s === 10) osc('triangle', deg(d + 4, -1), t, sd * 3.5, L.bass.g, 0.1, 0.012, 0.15); if (v.bp === 1 && s === 7) osc('sine', deg(d, -1), t + 0.02, sd * 2, L.bass.g, 0.12, 0.01, 0.1); if (s === 14 && (b % 2 || v.bp === 2)) osc('sine', deg(d + 6, -2) + (deg(d + 6, -2) < 36 ? 12 : 0), t, sd * 1.8, L.bass.g, 0.14, 0.01, 0.1); }
      else if (k === 'synth') { if (s % 2 === 0) { var bo = (s === 6 || s === 14) ? 0 : -1; osc('sawtooth', deg(d, bo), t, sd * 1.7, L.bass.g, 0.13, 0.004, 0.1); osc('sine', deg(d, -1), t, sd * 1.7, L.bass.g, 0.03, 0.004, 0.1); } }
      else if ([0, 3, 6, 8, 11, 14].indexOf(s) >= 0) { osc('square', deg(s === 6 || s === 14 ? d + 4 : d, s === 11 ? 0 : -1), t, sd * 1.6, L.bass.g, 0.07, 0.004, 0.08); osc('sine', deg(d, -1), t, sd * 1.6, L.bass.g, 0.03, 0.004, 0.08); }
    }
    // 1-2: drums. A soft pulse first, then the full kit
    if (L.drums.on) {
      // loose, behind-the-beat drums: the kick drags late, the snare sits a touch early under a sloppy clap, the hats barely swing, and ghost notes come and go
      var full = lv >= 2, brk = full && b % 16 >= 14, D = track.drunk, kp = KP[k === 'synth' ? 0 : v.kp], fill = full && (b % 8 === 7 || b % 16 === 15) && s >= 12;
      var lateK = t + 0.03 * D * (0.5 + 0.5 * r()), hatT = t - (s % 2 ? track.swing * sd * 0.55 : 0);
      if (!brk) {
        if (s === 0 || (full ? kp.indexOf(s) >= 0 : (k !== 'lofi' && s === 8))) kick(lateK, (s === 0 ? 0.32 : 0.23) * (k === 'lofi' ? 0.8 : 0.7));
        if (full && D > 0.3 && (s === 15 || s === 6) && r() < 0.2 * D) kick(lateK, 0.11);
        if (full && (s === 4 || s === 12)) { var sn = t - 0.012 * D + r() * 0.006; snare(sn, k === 'lofi' ? 0.15 : 0.19, k === 'synth'); if (D > 0.3) { noise(sn + 0.011, 0.05, L.drums.g, 0.05, 'bandpass', 2100, null, 1); noise(sn + 0.024, 0.06, L.drums.g, 0.04, 'bandpass', 1300, null, 1); } }
        if (full && (s === 7 || s === 9 || s === 15) && r() < 0.16 * D) snare(t + 0.01, 0.045);
      }
      if (full && (k !== 'lofi' || s % 2 === 0 || r() < 0.22 + 0.2 * Math.max(0, pace)) && r() > 0.07 - 0.25 * Math.min(0, pace)) hat(hatT, (s % 4 === 2 ? 0.07 : 0.035) * (0.6 + 0.6 * r()));
      if (fill) osc('sine', H(190 - (s - 12) * 26), t + 0.012 * D * (s % 2), 0.16, L.drums.g, 0.2, 0.002, 0.1, 0, 70);
      // bars 15 and 16 of every sixteen are a break: kick and snare drop out and the hats carry it
    }
    // layers the player earns on this hole, one per ticket picked up, in this order: shaker, offbeat keys, a bass answer, a counter-melody, a second ghost kit
    if (extra > 0 && L.drums.on && s % 2 === 1 && r() > 0.15) noise(t + 0.006 * r(), 0.03, L.drums.g, 0.022 * (s % 4 === 3 ? 1.3 : 0.8), 'bandpass', 1100 + 300 * r(), null, 1.4);
    if (extra > 1 && (s === 6 || s === 14)) for (i = 0; i < 3; i++) keys(fold(deg(d + 2 + i * 2, 0)), t + i * 0.015, sd * 1.5, 0.42, L.chords.g);
    if (extra > 2 && (s === 7 || s === 13) && b % 2 === 1) osc('triangle', deg(d + (s === 7 ? 2 : 4), -1), t, sd * 2, L.bass.g, 0.07, 0.01, 0.12);
    if (extra > 3) { var xm = motif(v.mo + 5); for (i = 0; i < xm.length; i++) if (xm[i].s === ((b + 1) % 2) * 16 + s && i % 3 !== 1) osc('sine', pent(xm[i].i % 6, 0), t + 0.01, sd * xm[i].len, L.arp.g, 0.055, 0.02, 0.3); }
    if (extra > 4 && (s === 3 || s === 11) && r() < 0.5) kick(t + 0.02, 0.08);
    // riding a current: a run of plucked notes that climbs or falls the way the water flows
    if (flowN > 0 && s % 2 === 0) { var fi = 12 - flowN; osc('sine', pent(flowDir > 0 ? fi % 6 : 5 - fi % 6, 1), t, sd * 1.6, L.chords.g, 0.05, 0.004, 0.25); flowN--; }
    if (L.chords.on && fl === 'kalimba' && (s === 0 || s === 10)) osc('sine', deg(d + 4, 0), t + 0.03, sd * 2, L.chords.g, 0.05, 0.002, 0.4);
    if (L.chords.on && fl === 'twang' && (s === 0 || s === 6 || s === 10)) {
      osc('sawtooth', deg(d + (s === 6 ? 4 : s === 10 ? 2 : 0), -1), t + 0.02, sd * 3, L.chords.g, 0.03, 0.003, 0.5);
      osc('triangle', deg(d + (s === 6 ? 4 : s === 10 ? 2 : 0), -1), t + 0.02, sd * 3, L.chords.g, 0.04, 0.003, 0.5, 6);
    }
    if (L.chords.on && fl === 'radio' && s % 4 === 0) {
      osc('triangle', deg(d + 3 - s / 4, 0), t + 0.01, 0.1, L.chords.g, 0.045, 0.003, 0.09);
    }
    if (L.drums.on && fl === 'radio' && (s === 2 || s === 3 || s === 10)) {
      osc('sine', { f: 740 }, t, 0.055, L.drums.g, 0.035, 0.004, 0.03);
    }
    if (L.chords.on && fl === 'hum' && s === 0) {
      osc('sine', deg(d, -1), t, sd * 15, L.chords.g, 0.035, 0.5, 0.8, 4);
      osc('sine', deg(d, -1), t, sd * 15, L.chords.g, 0.03, 0.5, 0.8, -5);
    }
    if (L.drums.on && fl === 'hum' && b % 2 === 0 && (s === 4 || s === 7 || s === 10)) {
      osc('sine', { f: 587 }, t, 0.09, L.drums.g, s === 4 ? 0.04 : s === 7 ? 0.022 : 0.012, 0.004, 0.08);
    }
    if (L.drums.on && fl === 'twang' && (s === 4 || s === 7 || s === 12 || s === 15)) {
      osc('sine', { f: s === 7 || s === 15 ? 330 : 420 }, t, 0.06, L.drums.g, 0.05, 0.001, 0.05, 0, 180);
    }
    // 3: arpeggio (a counter-line on the lo-fi track)
    if (L.arp.on) {
      if (k === 'lofi') { var cm = motif(v.mo + 2 + (Math.floor(b / 2) % 2)); for (i = 0; i < cm.length; i++) if (cm[i].s === (b % 2) * 16 + s && i % 2 === 0) osc('triangle', pent(cm[i].i, 1), t, sd * 3, L.arp.g, 0.05, 0.006, 0.3); }
      else if (k === 'synth' || s % 2 === 0 || lv >= 4) { var ai = v.arp[s % 8], an = deg(d + 2 * (ai % 4), 1 + Math.floor(ai / 4)); osc(k === 'chip' ? 'square' : 'sawtooth', an, t, sd * 0.9, L.arp.g, k === 'chip' ? 0.05 : 0.065, 0.003, 0.07); }
    }
    // 4: the lead. It rests every fourth phrase
    if (L.lead.on) {
      var p = Math.floor(b / 2), ph = motif(v.mo + [0, 0, 1, 0][p % 4]), at = (b % 2) * 16 + s;
      if (p % 4 !== 3 || k !== 'lofi') for (i = 0; i < ph.length; i++) if (ph[i].s === at) {
        var m = pent(ph[i].i % 7, 1) - (k === 'lofi' ? 0 : 12), du = sd * ph[i].len * 1.1;
        if (k === 'lofi') { osc('sine', H(hz(m) * 0.985), t, du, L.lead.g, 0.1, 0.02, 0.25, 0, hz(m)); osc('triangle', m, t, du, L.lead.g, 0.04, 0.02, 0.2); if (fl === 'tape') osc('square', m, t, du, L.lead.g, 0.018, 0.01, 0.15); if (fl === 'vibes') osc('sine', m, t, du * 0.5, L.lead.g, 0.03, 0.006, 0.25); if (fl === 'kalimba') osc('sine', m + 12, t, du * 0.3, L.lead.g, 0.035, 0.002, 0.2);
          if (fl === 'radio' || fl === 'hum') {
            osc('sine', m, t, du * 1.3, L.lead.g, 0.05, 0.09, 0.4, 14);
            osc('sine', m, t, du * 1.3, L.lead.g, 0.04, 0.09, 0.4, -14);
          }
        }
        else if (k === 'synth') { osc('sawtooth', m, t, du, L.lead.g, 0.07, 0.015, 0.2, -9); osc('sawtooth', m, t, du, L.lead.g, 0.07, 0.015, 0.2, 9); }
        else { osc('square', m, t, du, L.lead.g, 0.06, 0.006, 0.15); osc('square', m + 12, t, du * 0.5, L.lead.g, 0.012, 0.006, 0.1); }
      }
    }
  }
  function roll() { var r = Math.random; return { kp: 1 + Math.floor(r() * 5), arp: ARPS[Math.floor(r() * ARPS.length)], inv: r() < 0.5, bp: Math.floor(r() * 3), mo: 10 * Math.floor(r() * 400), grit: r() < 0.45 ? 0 : 0.35 + 0.65 * r(), pad: 0.75 + 0.35 * r() }; }
  function sched() {
    if (!ac || ac.state !== 'running' || !track) return;
    if (nextT < ac.currentTime) nextT = ac.currentTime + 0.05;   // the tab was asleep: pick the beat back up instead of rushing to catch up
    var sd = 60 / track.bpm / 4;
    if (surf !== 'none' && ac.currentTime - surfT > 1.2) surface('none', 0, 0);   // nothing the game set is allowed to stick
    if (tens && ac.currentTime - aimT > 8) aim(null);
    while (nextT < ac.currentTime + 0.22) {
      if (step === 0) { var tb = track.bpm0 + pace * 3; track.bpm += Math.max(-1, Math.min(1, tb - track.bpm)); sd = 60 / track.bpm / 4; dly.delayTime.setTargetAtTime(60 / track.bpm * 0.75, nextT, 0.2); }   // the tempo leans toward how fast you are playing, one bpm a bar, never more than 3 either way
      if (pending && step === 0) { pending = false; extra = 0; track = makeTrack(); if (halo) halo.o.frequency.setTargetAtTime(hz(track.root + 12), nextT, 0.05); sd = 60 / track.bpm / 4; }
      note(step, bar, nextT + (step % 2 ? track.swing * sd : 0), sd); step++; if (step >= 16) { step = 0; bar++; } nextT += sd; }
  }

  /* ---------- track and level ---------- */
  function makeTrack() {
    var st = STYLES[want.id] || STYLES.road, r = mulberry32((want.seed ^ 0x7ac3) | 0), a = Math.floor(r() * st.progs.length), b = (a + 1 + Math.floor(r() * (st.progs.length - 1))) % st.progs.length;
    var dp = want.deep || 0, sc0 = dp >= 4 ? PHRYG : dp ? MINOR : st.scale || MINOR, bright = !!want.bright && sc0[2] === 3, sc = bright ? (sc0[2] === 3 && sc0[5] === 8 ? DORIAN : MIXO) : sc0;   // the amber cup: natural minor brightens to Dorian, Dorian to Mixolydian
    return { scale: sc, pent: bright && sc === MIXO ? PENT_MAJ : dp ? PENT : null, bright: bright, deep: dp, bpm0: st.bpm - (dp ? 1 + dp * 1.5 : 0), id: want.id, seed: want.seed | 0, kind: st.kind, bpm: st.bpm - (dp ? 1 + dp * 1.5 : 0), swing: st.swing, drunk: st.drunk, root: st.roots[Math.floor(r() * st.roots.length)] + (want.lift || 0) - DROP[dp], progs: [st.progs[a], st.progs[b]], pump: st.pump, st: st, mot: {}, v: roll() };
  }
  function applyTrack() {
    track = makeTrack(); var st = track.st;
    if (!ac) return;
    var t = ac.currentTime; step = 0; bar = 0; nextT = t + 0.3; ghost = []; surf = 'none'; extra = 0; flowN = 0;
    for (var n in L) L[n].f.frequency.setTargetAtTime(st.filt[n], t, 0.2);
    dly.delayTime.setTargetAtTime(60 / track.bpm * 0.75, t, 0.05); fb0 = Math.min(0.58, 0.34 + 0.035 * track.deep); fbG.gain.setTargetAtTime(fb0, t, 0.3); for (n in L) L[n].s.gain.setTargetAtTime(Math.min(0.8, SEND[n] * (1 + 0.14 * track.deep) + (n === 'drums' ? 0.02 * track.deep : 0)), t, 0.3); pump.gain.cancelScheduledValues(t); pump.gain.setTargetAtTime(1, t, 0.05);
    // a high pedal note that swells as the ball closes on the cup
    if (!halo) { var ho = ac.createOscillator(), hg = ac.createGain(), hs = ac.createGain(); ho.type = 'sine'; hg.gain.value = 0; hs.gain.value = 0.5; ho.connect(hg); hg.connect(tone); hg.connect(hs); hs.connect(rev); ho.start(); halo = { o: ho, g: hg }; }
    halo.o.frequency.setTargetAtTime(hz(track.root + 12), t, 0.05);
    setPower(power); mus.gain.cancelScheduledValues(t); mus.gain.setTargetAtTime(0, t, 0.1); mus.gain.setTargetAtTime(0.72 + 0.2 * Math.min(1, power), t + 0.4, 0.8);   // a different place: dip, then bring the new track up
  }
  /* the last putt under the Black Sun: every player comes back in and the top opens up */
  function rise() { if (!ac || !track || !track.deep) return; track.deep = 0; setPower(1); }
  function setTrack(id, seed, lift, bright, deep) {
    if (track && want.id === id && want.seed === seed) return;
    var same = ac && track && track.id === id && track.deep === (deep || 0); want = { id: id, seed: seed, lift: lift || 0, bright: !!bright, deep: deep || 0 };
    if (same) pending = true; else applyTrack();   // same place: keep playing, and change key and patterns on the next downbeat
  }
  /* seconds until the first beat that is at least `min` seconds away, so the game can cut on the beat */
  function beat(min) { if (!ac || !track || ac.state !== 'running') return min; var sd = 60 / track.bpm / 4, t = nextT + ((4 - step % 4) % 4) * sd, now = ac.currentTime; while (t < now + min) t += sd * 4; return t - now; }
  /* how the hole is going: over par, the mix darkens and the lead backs off */
  function mood(m) { var k = m < 0 ? 0.72 : 1; if (k === moodMul) return; moodMul = k; setPower(power); }
  function setPower(p) {
    power = p; level = Math.floor(p * 4 + 0.001); if (!ac || !track) return;
    var t = ac.currentTime, on = { drone: 1, chords: level >= 1, bass: level >= 2, drums: level >= 1, arp: level >= 3, lead: level >= 4 }, st = track.st, out = BAND[track.deep] || {}, dk = 1 - 0.055 * track.deep;
    for (var o in out) on[o] = 0;
    for (var n in L) { L[n].on = !!on[n]; L[n].g.gain.setTargetAtTime(on[n] ? TRIM[n] * (n === 'chords' && track.kind === 'lofi' ? 1.4 : 1) * (n === 'drone' && level >= 2 ? 0.5 : n === 'lead' && moodMul < 1 ? 0.35 : 1) : 0, t, on[n] ? 0.5 : 0.25); }
    baseTone = st.toneLo * Math.pow(st.toneHi / st.toneLo, Math.min(1, p)) * moodMul * dk; tone.frequency.setTargetAtTime(baseTone, t, 0.6);
    mus.gain.setTargetAtTime(0.72 + 0.2 * Math.min(1, p), t, 0.8);
  }
  var rainV = 1;
  function setRain(v) { rainV = v; if (!ac) return; rainG.gain.setTargetAtTime(0.55 * v, ac.currentTime, 1.2); roomG.gain.setTargetAtTime(v < 0.5 ? 0.03 : 0, ac.currentTime, 1.2); }

  /* ---------- playing along: what happens on the green lands on the beat grid and leaves a short echo in the groove ---------- */
  var pinT = 0, pinOff = 0;
  var KIT = ['k', 's', 'r', 'k', 'h', 's', 'r', 'h'];   // successive wall hits in one stroke walk this kit: kick, snare, rim, kick, hat...
  function grid() { return 60 / track.bpm / 8; }   // a thirty-second note
  function snap(t) { var g = grid(); return nextT + Math.ceil((t - nextT) / g - 1e-6) * g; }   // the next grid line at or after t
  function hit(v, t, vel, m) {
    if (v === 'k') osc('sine', H(140), t, 0.17, perc, 0.3 * vel, 0.002, 0.1, 0, 50);
    else if (v === 's') { noise(t, track.kind === 'synth' ? 0.2 : 0.11, perc, 0.14 * vel, 'bandpass', 1500, null, 0.8); osc('sine', H(200), t, 0.08, perc, 0.07 * vel, 0.002, 0.05, 0, 150); }
    else if (v === 'r') { osc(track.kind === 'chip' ? 'square' : 'triangle', H(820), t, 0.04, perc, 0.09 * vel, 0.001, 0.03); noise(t, 0.03, perc, 0.05 * vel, 'bandpass', 2600, null, 3); }
    else if (v === 'h') noise(t, 0.03, perc, 0.05 * vel, 'highpass', 6500);
    else if (v === 'b') osc('sine', m, t, 0.5, perc, 0.1 * vel, 0.008, 0.35);             // bell
    else if (v === 'w') { osc('triangle', m, t, 0.07, perc, 0.12 * vel, 0.001, 0.05); noise(t, 0.03, perc, 0.04 * vel, 'bandpass', 1900, null, 4); }       // woodblock
    else if (v === 'c') { osc('square', H(540), t, 0.07, perc, 0.04 * vel, 0.001, 0.05); osc('square', H(800), t, 0.07, perc, 0.04 * vel, 0.001, 0.05); }  // cowbell
  }
  /* play a voice on the next grid line (one of each voice per line at most) and remember it so the beat echoes it for two bars */
  function land(v, vel, m, off) {
    var tq = snap(ac.currentTime + 0.004 + (off || 0)), key = v + Math.round(tq * 1000), sd = grid() * 2, abs = step + Math.round((tq - nextT) / sd);
    if (slot[key]) return; slot[key] = 1; if (++slotN > 80) { slot = {}; slotN = 0; }
    hit(v, tq + (track.kind === 'lofi' && v !== 'k' ? Math.random() * 0.018 : 0), vel, m);   // the lo-fi kit drags a hair behind the beat
    ghost.push({ s: ((abs % 16) + 16) % 16, bar: bar + Math.floor(abs / 16), v: v, vel: vel, m: m, life: 2 }); if (ghost.length > 8) ghost.shift();
  }
  /* the floor under the ball colours the mix. Every change eases in, and all of it resets when the ball stops */
  function surface(kind, dir, near) {
    if (!ac || !track) return; var t = ac.currentTime; surfT = t;
    if (halo) halo.g.gain.setTargetAtTime(0.02 * (near || 0) * (near || 0), t, 0.25);   // closer to the cup, the pedal note swells
    if (kind === surf) return; surf = kind;
    tone.frequency.setTargetAtTime(baseTone * (kind === 'sand' ? 0.42 : kind === 'air' ? 1.5 : 1), t, 0.12);                    // sand muffles; a jump brightens
    shim.gain.setTargetAtTime(kind === 'slick' ? 0.5 : 0, t, 0.15); fbG.gain.setTargetAtTime(kind === 'slick' ? Math.max(0.55, fb0) : fb0, t, 0.15);   // oil smears the chords into the echo
    bend.offset.setTargetAtTime(kind === 'slope' ? 35 * (dir || 0) : kind === 'air' ? 60 : aimBend, t, 0.2);                       // a slope leans the drone sharp or flat
    if (kind === 'air') L.bass.g.gain.setTargetAtTime(0, t, 0.05); else if (L.bass.on) L.bass.g.gain.setTargetAtTime(TRIM.bass, t, 0.1);   // the bass drops out while the ball is in the air
  }
  /* pulling back to aim: the drone opens and leans sharp, and a fifth swells in. Letting go resolves it */
  function aim(pw) {
    if (!ac || !track) return; var t = ac.currentTime;
    if (pw === null || pw === undefined) {
      if (!tens && !aimBend) return;
      if (tens) { tens.g.gain.setTargetAtTime(0, t, 0.08); tens.o.stop(t + 0.7); tens = null; }
      aimBend = 0; bend.offset.setTargetAtTime(0, t, 0.1); L.drone.f.frequency.setTargetAtTime(track.st.filt.drone, t, 0.2); return;
    }
    aimT = t;
    if (!tens) { var o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = hz(deg(4, 0)); g.gain.value = 0; o.connect(g); g.connect(L.drone.g); bend.connect(o.detune); o.start(); tens = { o: o, g: g }; }
    aimBend = 25 * pw; tens.g.gain.setTargetAtTime(0.02 + 0.06 * pw, t, 0.06); bend.offset.setTargetAtTime(aimBend, t, 0.06);
    L.drone.f.frequency.setTargetAtTime(track.st.filt.drone * (1 + 2.5 * pw), t, 0.08);
  }

  /* ---------- effects ---------- */
  var FX = {
    click: function (t) { osc('sine', H(660), t, 0.05, sfx, 0.06, 0.002, 0.03); osc('triangle', H(990), t, 0.03, sfx, 0.02, 0.002, 0.02); },
    putt: function (t, p) { bankN = 0; aim(null); osc('sine', H(150), t, 0.13, sfx, 0.2 + 0.18 * p, 0.003, 0.08, 0, 68); noise(t, 0.04, sfx, 0.05 + 0.05 * p, 'lowpass', 900); land('k', 0.55 + 0.4 * p); },
    bank: function (t, s) { if (t - lastBank < 0.03) return; lastBank = t; osc('sine', H(250), t, 0.03, sfx, Math.min(0.05, 0.015 + s * 0.006), 0.001, 0.02, 0, 170); land(KIT[bankN++ % KIT.length], clamp(0.45 + s * 0.09, 0.45, 1)); },
    bumper: function () { land('b', 1, deg(curD + [0, 2, 4][Math.floor(Math.random() * 3)], 0)); },   // a bell on a note of the chord playing now
    bar: function () { land('c', 0.9); },
    land: function () { land('k', 0.8); },
    pin: function (t) {
      if (t - pinT < 0.1) pinOff += grid(); else pinOff = 0;
      pinT = t; land('w', 0.9, pent(pinN % 5, 0), pinOff); land(KIT[pinN++ % KIT.length], 0.8, undefined, pinOff);
    },   // each pin is a woodblock, one step up the scale
    strike: function (t) { t = snap(t); for (var i = 0; i < 5; i++) noise(t + i * 0.045 + Math.random() * 0.02, 0.06, sfx, 0.1, 'bandpass', 900 + Math.random() * 900, null, 4); [0, 2, 4].forEach(function (n, i) { osc('sine', pent(n, 0), t + 0.12 + i * 0.06, 0.9, sfx, 0.09, 0.01, 0.6); }); },
    pipe: function (t) { var q = snap(t), h = 30 / track.bpm; osc('sine', H(520), q, h, sfx, 0.13, 0.01, 0.1, 0, 140); osc('sine', H(140), q + h, h * 0.8, sfx, 0.12, 0.01, 0.1, 0, 520); },   // down for half a beat, back up for the next
    splash: function (t) { noise(t, 0.35, sfx, 0.12, 'lowpass', 1500, 300, 0.7, 0.02); osc('sine', H(520), t, 0.3, sfx, 0.12, 0.005, 0.15, 0, 90); tone.frequency.setTargetAtTime(baseTone * 0.2, t, 0.03); tone.frequency.setTargetAtTime(baseTone, t + 60 / track.bpm, 0.4); },   // the whole mix goes under water for a beat
    skip: function (t) { noise(t, 0.07, sfx, 0.08, 'bandpass', 1400, null, 1.5); },
    ticket: function (t) { if (t - comboT > 1.3) combo = 0; comboT = t; t = snap(t); osc('sine', pent(combo++ % 5, 0), t, 0.35, sfx, 0.11, 0.012, 0.25); },
    split: function (t) { osc('sine', pent(2, 0), t, 0.12, sfx, 0.1, 0.008, 0.08); osc('sine', pent(4, 0), t + 0.05, 0.16, sfx, 0.1, 0.008, 0.1); },
    boost: function (t) { osc('sine', H(110), t, 0.3, sfx, 0.1, 0.02, 0.1, 0, 330); },
    hop: function (t) { osc('sine', H(260), t, 0.17, sfx, 0.15, 0.004, 0.08, 0, 620); },
    brake: function (t) { noise(t, 0.16, sfx, 0.13, 'lowpass', 2400, 500); },
    sink: function (t) { osc('sine', H(130), t, 0.2, sfx, 0.16, 0.003, 0.12, 0, 64); var q = snap(t + 0.05), g = grid() * 2; [0, 2, 4].forEach(function (n, i) { osc('sine', pent(n, 0), q + i * g, 1.2, sfx, 0.07, 0.012, 0.9); }); },
    ace: function (t) { [0, 2, 4, 5, 7].forEach(function (n, i) { osc('sine', pent(n, 0), t + 0.3 + i * 0.1, 1.5, sfx, 0.08, 0.012, 1.1); }); },
    buy: function (t) { osc('sine', pent(2, 0), t, 0.25, sfx, 0.1, 0.01, 0.18); osc('sine', pent(4, 0), t + 0.1, 0.4, sfx, 0.1, 0.01, 0.3); },
    deny: function (t) { osc('sine', H(180), t, 0.1, sfx, 0.11, 0.004, 0.06, 0, 150); osc('sine', H(170), t + 0.13, 0.12, sfx, 0.11, 0.004, 0.08, 0, 130); },
    wake: function (t) { [0, 2, 4].forEach(function (n) { osc('sawtooth', pent(n, 0), t + 0.2, 1.8, L.chords.g, 0.03, 0.9, 0.8); }); },
    thunder: function (t) { noise(t, 3, sfx, 0.2, 'lowpass', 170, 50, 0.5, 0.18); noise(t, 0.8, sfx, 0.05, 'lowpass', 420, 120, 0.5, 0.05); },
    over: function (t) { [4, 2, 1, -5].forEach(function (n, i) { osc('sine', pent(n, 0), t + i * 0.36, 1.4, sfx, 0.11, 0.015, 1); }); },
    win: function (t) { [-5, 0, 2, 4, 5].forEach(function (n) { osc('sawtooth', pent(n, 0), t, 3.2, L.chords.g, 0.03, 0.5, 1.6); }); [0, 2, 4, 5, 7].forEach(function (n, i) { osc('sine', pent(n, 0), t + i * 0.16, 1.8, sfx, 0.09, 0.012, 1.3); }); }
  };
  function play(name, a) { if (!ac || muted || ac.state !== 'running' || !track) return; try { FX[name](ac.currentTime, a || 0); } catch (e) { /* audio is optional */ } }
  /* the player steers the track: layers earned on this hole, and how quickly they play (-1 slow and deliberate .. 1 quick) */
  /* the ball is in the air: the filter opens and the pedal swells while it flies, and settles back when it lands */
  function air(on) { if (!ac || !track) return; var t = ac.currentTime; tone.frequency.setTargetAtTime(on ? Math.min(3200, baseTone * 1.8) : baseTone, t, on ? 0.12 : 0.3); if (halo) halo.g.gain.setTargetAtTime(on ? 0.018 : 0, t, on ? 0.15 : 0.3); }
  function sway(v) { if (swayS) swayS.offset.setTargetAtTime(1.4 * Math.max(-1, Math.min(1, v)), ac.currentTime, 0.3); }
  function flow(dir) { flowDir = dir; if (flowN <= 0) flowN = 12; }
  function layer(n) { extra = Math.max(0, Math.min(5, n | 0)); }
  function setPace(p) { pace = Math.max(-1, Math.min(1, p)); }
  function setMuted(m) { muted = m; if (ac) master.gain.setTargetAtTime(m ? 0 : 0.85, ac.currentTime, 0.05); }
  function pause(p) { if (!ac) return; if (p) ac.suspend(); else ac.resume(); }
  return { rise: rise, init: init, play: play, sway: sway, air: air, flow: flow, layer: layer, setPace: setPace, setPower: setPower, setTrack: setTrack, setMuted: setMuted, isMuted: function () { return muted; }, pause: pause, setRain: setRain, surface: surface, aim: aim, mood: mood, beat: beat,
    _dbg: function () { return { ac: ac, out: comp, level: level, track: track, tone: tone, snap: snap, next: function () { return nextT; }, ghost: function () { return ghost; }, base: function () { return baseTone; }, tension: function () { return !!tens; } }; } };
})();
