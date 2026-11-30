'use strict';
/* ===== audio: all synthesized. Rain and a lamp hum first; a jazz combo joins one player at a time as the lot wakes ===== */
var SND = (function () {
  var ac = null, master, sfx, mus, amb, nbuf, rainG, muted = false, power = 0, layers = {}, timer = null, tick = 0, loops = 0, nextT = 0, lastBank = 0;
  var TK = 60 / 100 / 3;                                  // one swung-eighth triplet at 100 bpm; 12 ticks to the bar
  var BASS = [[45, 48, 52, 55], [50, 53, 57, 56], [47, 50, 52, 44], [45, 43, 41, 40]];   // Am7 | Dm7 | Bm7b5 E7 | Am
  var COMP = [[2, [55, 60, 64, 67]], [8, [55, 60, 64]], [17, [57, 60, 65]], [23, [57, 60, 65, 69]], [26, [57, 62, 65]], [32, [56, 62, 64]], [36, [57, 60, 64, 66]]];
  var LEAD = [[0, 69, 2], [2, 72, 1], [3, 74, 2], [5, 75, 1], [6, 76, 5], [12, 72, 3], [15, 69, 2], [17, 67, 1], [18, 69, 5], [24, 76, 2], [26, 79, 1], [27, 81, 3], [30, 79, 2], [32, 76, 1], [33, 75, 2], [36, 74, 2], [38, 72, 1], [39, 69, 8]];
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; return; }
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(ac.destination);
    sfx = ac.createGain(); sfx.gain.value = 0.9; sfx.connect(master);
    mus = ac.createGain(); mus.gain.value = 0.6; mus.connect(master);
    amb = ac.createGain(); amb.gain.value = 1; amb.connect(master);
    nbuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    var d = nbuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    ['bass', 'brush', 'keys', 'kit', 'lead'].forEach(function (k) { var g = ac.createGain(); g.gain.value = 0; g.connect(mus); layers[k] = g; });
    var bf = ac.createBiquadFilter(); bf.type = 'lowpass'; bf.frequency.value = 700; bf.connect(layers.bass); layers.bassF = bf;
    var lf = ac.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 1500; lf.Q.value = 2; lf.connect(layers.lead); layers.leadF = lf;
    // steady rain, and the hum of a tired lamp
    var rs = ac.createBufferSource(); rs.buffer = nbuf; rs.loop = true;
    var rh = ac.createBiquadFilter(); rh.type = 'highpass'; rh.frequency.value = 2200;
    var rl = ac.createBiquadFilter(); rl.type = 'lowpass'; rl.frequency.value = 9000;
    rainG = ac.createGain(); rainG.gain.value = 0.05; rs.connect(rh); rh.connect(rl); rl.connect(rainG); rainG.connect(amb); rs.start();
    var rs2 = ac.createBufferSource(); rs2.buffer = nbuf; rs2.loop = true; var r2 = ac.createBiquadFilter(); r2.type = 'bandpass'; r2.frequency.value = 420; r2.Q.value = 0.6;
    var rg2 = ac.createGain(); rg2.gain.value = 0.035; rs2.connect(r2); r2.connect(rg2); rg2.connect(rainG); rs2.start(0, 0.7);
    var hum = ac.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 120; var hf = ac.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 380; var hg = ac.createGain(); hg.gain.value = 0.012;
    hum.connect(hf); hf.connect(hg); hg.connect(amb); hum.start();
    nextT = ac.currentTime + 0.1; tick = 0;
    timer = setInterval(sched, 60);
    setPower(power);
  }
  function env(g, t, a, d, v) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function tone(f, dur, type, vol, slide, when, dest, att) {
    if (!ac) return; var t = (when || ac.currentTime), o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    env(g, t, att || 0.004, dur, vol); o.connect(g); g.connect(dest || sfx); o.start(t); o.stop(t + dur + (att || 0) + 0.05);
    return o;
  }
  function noise(dur, vol, type, f0, f1, when, dest) {
    if (!ac) return; var t = (when || ac.currentTime), s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = nbuf; s.loop = true; fl.type = type || 'lowpass'; fl.frequency.setValueAtTime(f0, t); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.003, dur, vol); s.connect(fl); fl.connect(g); g.connect(dest || sfx); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  function sched() {
    if (!ac || ac.state !== 'running') return;
    while (nextT < ac.currentTime + 0.2) { note(tick, nextT); tick++; if (tick >= 48) { tick = 0; loops++; } nextT += TK; }
  }
  function note(s, t) {
    var bar = Math.floor(s / 12), q = s % 12, beat = Math.floor(q / 3), sub = q % 3, i;
    if (Math.random() < 0.22) noise(0.004, 0.02 + Math.random() * 0.03, 'highpass', 3500, null, t + Math.random() * TK, amb);   // record crackle
    // upright bass walks four to the bar
    if (sub === 0) { tone(hz(BASS[bar][beat]), TK * 2.7, 'triangle', 0.42, null, t, layers.bassF, 0.012); tone(hz(BASS[bar][beat]) / 2, TK * 2.2, 'sine', 0.25, null, t, layers.bass, 0.012); }
    if (q === 11 && Math.random() < 0.35) tone(hz(BASS[(bar + 1) % 4][0] + 1), TK * 0.7, 'triangle', 0.22, null, t, layers.bassF, 0.01);
    // brushes: ding, ding-a-ding, with a swish on two and four
    if (sub === 0 || (sub === 2 && (beat === 1 || beat === 3))) noise(0.05, sub === 0 ? 0.07 : 0.045, 'highpass', 6500, null, t, layers.brush);
    if (sub === 0 && (beat === 1 || beat === 3)) noise(0.2, 0.06, 'bandpass', 2400, 1500, t, layers.brush);
    // electric piano comping on the off-beats
    for (i = 0; i < COMP.length; i++) if (COMP[i][0] === s) COMP[i][1].forEach(function (m, k) {
      tone(hz(m), TK * 4.5, 'sine', 0.07, null, t + k * 0.012, layers.keys, 0.01); tone(hz(m) * 2, TK * 2, 'sine', 0.018, null, t + k * 0.012, layers.keys, 0.01);
    });
    // feathered kick and a rim on four
    if (q === 0 || q === 6) tone(78, 0.16, 'sine', 0.3, 44, t, layers.kit);
    if (q === 9) tone(900, 0.03, 'triangle', 0.08, null, t, layers.kit);
    // muted horn, every other chorus, with a little vibrato
    if (loops % 2 === 1) for (i = 0; i < LEAD.length; i++) if (LEAD[i][0] === s) {
      var o = tone(hz(LEAD[i][1]), TK * LEAD[i][2] * 0.95, 'sawtooth', 0.16, null, t, layers.leadF, 0.035);
      if (o) { var l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5.3; lg.gain.value = hz(LEAD[i][1]) * 0.008; l.connect(lg); lg.connect(o.frequency); l.start(t + 0.12); l.stop(t + TK * LEAD[i][2] + 0.1); }
    }
  }
  function setPower(p) {
    power = p; if (!ac) return;
    var th = { bass: 0.25, brush: 0.5, keys: 0.5, kit: 0.75, lead: 1 }, t = ac.currentTime;
    Object.keys(th).forEach(function (k) { layers[k].gain.setTargetAtTime(p >= th[k] ? 1 : 0, t, 0.8); });
  }
  var FX = {
    putt: function (p) { noise(0.05, 0.12 + 0.25 * p, 'lowpass', 1600); tone(170, 0.09, 'sine', 0.25 + 0.2 * p, 80); },
    bank: function (s) { if (!ac || ac.currentTime - lastBank < 0.035) return; lastBank = ac.currentTime; tone(430 + Math.random() * 90, 0.05, 'triangle', Math.min(0.2, 0.05 + s * 0.02)); noise(0.02, 0.05, 'highpass', 3000); },
    bumper: function () { tone(520, 0.18, 'sine', 0.2, 1040); tone(1560, 0.12, 'sine', 0.06); },
    bar: function () { tone(150, 0.07, 'triangle', 0.18, 90); },
    pipe: function () { tone(520, 0.22, 'sine', 0.2, 130); noise(0.2, 0.1, 'bandpass', 600, 1800); },
    pin: function () { tone(820 + Math.random() * 260, 0.06, 'triangle', 0.2, 420); noise(0.05, 0.12, 'bandpass', 1900); },
    strike: function () { if (!ac) return; var t = ac.currentTime; noise(0.6, 0.3, 'bandpass', 1400, 500); [64, 69, 73, 76].forEach(function (m, i) { tone(hz(m), 0.4, 'sine', 0.13, null, t + 0.1 + i * 0.07); }); },
    splash: function () { noise(0.45, 0.3, 'lowpass', 2400, 250); },
    skip: function () { noise(0.08, 0.14, 'bandpass', 1500, 2600); },
    ticket: function () { tone(1320, 0.07, 'sine', 0.12); tone(1980, 0.12, 'sine', 0.1, null, ac && ac.currentTime + 0.06); },
    split: function () { tone(700, 0.08, 'triangle', 0.14, 1400); },
    boost: function () { noise(0.25, 0.2, 'bandpass', 500, 4200); tone(200, 0.2, 'sawtooth', 0.08, 800); },
    hop: function () { tone(300, 0.14, 'sine', 0.25, 680); },
    brake: function () { noise(0.14, 0.25, 'highpass', 2500, 900); },
    sink: function () { if (!ac) return; var t = ac.currentTime; tone(110, 0.15, 'sine', 0.35, 60); [69, 72, 76, 81].forEach(function (m, i) { tone(hz(m), 0.5, 'sine', 0.14, null, t + 0.06 + i * 0.08); }); },
    ace: function () { if (!ac) return; var t = ac.currentTime; [69, 72, 76, 79, 84, 88].forEach(function (m, i) { tone(hz(m), 0.6, 'sine', 0.11, null, t + 0.35 + i * 0.09); }); },
    buy: function () { tone(880, 0.08, 'sine', 0.14); tone(1320, 0.2, 'sine', 0.12, null, ac && ac.currentTime + 0.08); },
    deny: function () { tone(150, 0.14, 'triangle', 0.18, 110); },
    click: function () { noise(0.015, 0.12, 'highpass', 2500); tone(700, 0.02, 'triangle', 0.06); },
    wake: function () { noise(0.5, 0.1, 'bandpass', 3000, 6000); tone(110, 0.6, 'sawtooth', 0.08, 330); },
    thunder: function () { noise(2.6, 0.5, 'lowpass', 260, 50); noise(0.5, 0.2, 'lowpass', 900, 200); },
    over: function () { if (!ac) return; var t = ac.currentTime; [64, 60, 57, 52].forEach(function (m, i) { tone(hz(m), 0.5, 'sine', 0.16, null, t + i * 0.26); }); noise(1.2, 0.1, 'lowpass', 900, 80); },
    win: function () { if (!ac) return; var t = ac.currentTime; [57, 60, 64, 69, 72, 76, 81].forEach(function (m, i) { tone(hz(m), 0.8, 'sine', 0.13, null, t + i * 0.14); }); }
  };
  function play(name, a) { if (!ac || muted) return; try { FX[name](a); } catch (e) { /* audio is optional */ } }
  function setMuted(m) { muted = m; if (ac) master.gain.setTargetAtTime(m ? 0 : 0.9, ac.currentTime, 0.05); }
  function setRain(v) { if (ac && rainG) rainG.gain.setTargetAtTime(0.05 * v, ac.currentTime, 1.5); }
  function pause(p) { if (!ac) return; if (p) ac.suspend(); else ac.resume(); }
  return { init: init, play: play, setPower: setPower, setMuted: setMuted, isMuted: function () { return muted; }, pause: pause, setRain: setRain };
})();
