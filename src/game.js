'use strict';
/* ===== game: run state, input, HUD, and the staged flow between holes (result stamp -> film cut -> prize pick) ===== */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var STEP = 1 / 240, SPARE0 = 5, SPARE_MAX = 7, SAVE_KEY = 'parnoir.save';
  var G = { run: null, h: null, screen: 'title', acc: 0, time: 0, last: 0, drag: null, sun: 0, res: null, speed: 1, timers: [] };
  var S = { v: 1, unlocked: {}, stats: { pins: 0, under: 0, wet: 0, bump: 0 }, flags: {}, cleared: {}, reached: {}, best: {}, stars: {}, hidden: {}, seenOpen: {}, bonus: {}, seen: {}, seenHaz: {}, openAll: false, paused: {}, wallet: 0, eggs: {} };
  var cv, slugT = 0, toastT = 0;
  /* drawn pictograms, one per prize. 24-unit box; .f filled, .a amber stroke, .af amber fill */
  var ICON = {
    hidden: '<ellipse cx="12" cy="16" rx="8" ry="3.4"/><path d="M4 16v2a8 3.4 0 0 0 16 0v-2"/><path class="a" d="M12 2v8M8 6h8M9.4 3.4l5.2 5.2M14.6 3.4l-5.2 5.2"/>',
    magnet: '<path d="M6 4v9a6 6 0 0 0 12 0V4h-4v9a2 2 0 0 1-4 0V4z"/><path class="a" d="M6 7h4M14 7h4"/>',
    wide: '<ellipse cx="12" cy="13" rx="9" ry="4"/><path class="a" d="M3 6h18M3 6l3-2M3 6l3 2M21 6l-3-2M21 6l-3 2"/>',
    deep: '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v10a7 3 0 0 0 14 0V7"/><path class="a" d="M12 11v7M12 18l-2-2M12 18l2-2"/>',
    wedge: '<path d="M3 19h18L3 8z"/><circle class="af" cx="15" cy="9" r="2.5"/>',
    laser: '<path stroke-dasharray="2 2.5" d="M3 19L12 6l9 10"/><path class="a" d="M2 5h20"/>',
    swing: '<path d="M17 3L8 16"/><path class="f" d="M8 16l-5 4h8z"/><path class="a" d="M14 19h7M16 16h5"/>',
    brake: '<path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z"/><path class="a" d="M8 12h8"/>',
    mull: '<circle cx="12" cy="12" r="9"/><path class="a" d="M12 7v10M7 12h10"/>',
    skipper: '<circle class="f" cx="12" cy="7" r="3"/><path d="M2 16q2.5-3 5 0t5 0t5 0t5 0"/><path class="a" d="M5 20q2-2 4 0M14 20q2-2 4 0"/>',
    jackpot: '<path class="a" d="M12 2l2.9 6.6 7.1.7-5.4 4.8 1.6 7L12 17.4 5.8 21.1l1.6-7L2 9.3l7.1-.7z"/>',
    homing: '<path d="M4 20V5h16"/><path class="a" d="M6 18C8 10 12 9 16 9M16 9l-3-2M16 9l-3 2"/><circle class="f" cx="19" cy="9" r="2"/>',
    printer: '<path d="M3 7h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4z"/><path class="a" d="M9 7v12"/>',
    rubber: '<path d="M3 3v18M21 3v18"/><path class="a" d="M3 12l3-4 3 8 3-8 3 8 3-8 3 4"/>',
    pinball: '<circle cx="12" cy="12" r="9"/><circle class="af" cx="12" cy="12" r="4"/>',
    coupon: '<path d="M5 19L19 5"/><circle class="a" cx="7" cy="7" r="3"/><circle class="a" cx="17" cy="17" r="3"/>',
    boost: '<path d="M3 5l7 7-7 7"/><path class="a" d="M11 5l7 7-7 7"/>',
    hop: '<path stroke-dasharray="2 2.5" d="M3 19Q12 -4 21 19"/><circle class="af" cx="12" cy="8" r="3"/>',
    encore: '<circle cx="9" cy="12" r="6"/><circle class="a" cx="15" cy="12" r="6"/>',
    twin: '<circle class="f" cx="7" cy="12" r="4.5"/><circle class="af" cx="17" cy="12" r="4.5"/>',
    split: '<path d="M12 21v-9"/><path class="a" d="M12 12L5 4M12 12l7-8"/><circle class="f" cx="12" cy="21" r="1.6"/>',
    tilt: '<path d="M2 17L22 10"/><circle class="af" cx="9" cy="10.5" r="3"/><path d="M19 15v5M5 19v2"/>'
  };
  function icon(id) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICON[id] || '') + '</svg>'; }
  function later(fn, ms) { var t = setTimeout(fn, ms / (G.speed || 1)); G.timers.push(t); return t; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  /* ---------- save: unlocks and records live on this device ---------- */
  function loadSave() {
    try { var d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (d && d.v === 1) ['unlocked', 'stats', 'flags', 'cleared', 'reached', 'best', 'seen', 'seenHaz', 'paused', 'stars', 'hidden', 'seenOpen', 'bonus', 'eggs'].forEach(function (k) { if (d[k]) for (var q in d[k]) S[k][q] = d[k][q]; }), S.openAll = !!d.openAll, S.wallet = +d.wallet || 0; } catch (e) { /* storage is optional */ }
  }
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* storage is optional */ } }
  function checkUnlocks() {
    var out = [];
    UPGRADES.forEach(function (u) { if (u.how && !S.unlocked[u.id] && u.need(S)) { S.unlocked[u.id] = true; out.push(u.name); } });
    if (out.length && G.run) G.run.news = G.run.news.concat(out);
    return out;
  }
  var TEST = /[?&#]test\b/.test(location.search + location.hash);   // parnoir.club/?test opens a picker for any hole of any place, for playtesting
  function courseOpen(c) { return !c.need || S.openAll || TEST || (c.under ? !!S.cleared[c.need] : (S.reached[c.need] || 0) >= 5); }

  /* the music runs ahead of the lights: it builds with every hole as well as every prize */
  function mpower() { var r = G.run; return r ? clamp(0.25 + r.hole * 0.1 + upgradeCount(r.owned) * 0.125, 0, 1) : 0.25; }
  /* worlds are built once per run and kept, so the holes still to come can be drawn beside the one in play */
  function worldFor(r, hh) {
    if (hh >= HOLES) return null; var cfg = holeCfg(COURSE_BY_ID[r.course] || COURSES[0], hh, r.seed);
    if (G.pieces) { if (hh !== r.hole) return null; cfg.pieces = G.pieces; cfg.plain = false; return genCourse(cfg, holeSeed(r.seed, hh)); }   // G.pieces: QA hook to build one exact stack of set pieces
    if (!G.worlds || G.worlds.seed !== r.seed) G.worlds = { seed: r.seed };
    return G.worlds[hh] || (G.worlds[hh] = genCourse(cfg, holeSeed(r.seed, hh)));
  }
  function power() { return G.run ? Math.min(1, upgradeCount(G.run.owned) / WAKE_AT) : 0; }
  function show(id) { ['ov-title', 'ov-courses', 'ov-end'].forEach(function (k) { $(k).hidden = k !== id; }); $('hud').hidden = !!id; $('stamp').hidden = true; }
  function slug(s) { $('slug').textContent = s; $('slug').className = 'on'; slugT = 3.2; }
  function toast(s, long) { $('toast').textContent = s; $('toast').className = 'on'; toastT = long ? 7 : 4.6; }
  function restBall(p) { var b = newBall(p.x, p.z, 0, 0, null); b.stopped = true; return b; }
  function scoreName(strokes, diff, picked) {
    if (picked) return 'PICKED UP';
    if (strokes === 1) return 'HOLE IN ONE';
    return diff <= -3 ? 'ALBATROSS' : diff === -2 ? 'EAGLE' : diff === -1 ? 'BIRDIE' : diff === 0 ? 'PAR' : diff === 1 ? 'BOGEY' : diff === 2 ? 'DOUBLE BOGEY' : 'TRIPLE BOGEY';
  }
  function resultLine(strokes, diff, picked) {
    if (picked) return 'I picked up and walked. Nobody saw. Everybody knew.';
    if (strokes === 1) return 'One swing. For once, the city paid up.';
    return diff < 0 ? 'Under par. I didn\'t trust it.' : diff === 0 ? 'Par. In this town, that counts as a win.' : diff === 1 ? 'A bogey. They always collect.' : 'It got ugly out there.';
  }
  /* a black card between scenes. It also hides the moment the next hole is built */
  function cut(text, fn, hold) {
    $('cut-text').textContent = text; $('cut').className = 'on';
    later(function () { fn(); later(function () { $('cut').className = ''; }, 380); }, hold || 320);
  }

  /* what is on this hole and what it does, in one line each. Shown the first time you meet each thing, and whenever the map is open */
  var HAZ = [
    ['water', function (w) { return has(w, T.WATER); }, { road: 'WATER', bowl: 'GUTTER', arcade: 'DRAIN', roof: 'POOL', deck: 'POOL', glass: 'POND', summit: 'SKY', cap: 'HATCH' }, 'Swallows the ball. You replay the stroke from where you stood.'],
    ['float', function (w) { return !!w.float && has(w, T.WATER); }, { road: 'FLOAT' }, 'Nothing weighs anything in here. A fast ball floats across an open hatch. A slow one drops in.'],
    ['well', function (w) { return !!w.wells; }, { road: 'MOON', cap: 'GYRO' }, 'Pulls a moving ball toward it. Pass close and the shot bends round. The aim line shows the curve.'],
    ['sand', function (w) { return has(w, T.SAND); }, { road: 'SAND', bowl: 'CARPET', arcade: 'CARPET', roof: 'GRAVEL', deck: 'ROPE MAT', glass: 'BARK', summit: 'SNOW' }, 'Slows the ball hard.'],
    ['flow', function (w) { return any(w.flow); }, { road: 'CURRENT' }, 'A shallow channel carries the ball the way the ripples run, even from a standstill.'],
    ['roll', function (w) { return !!w.roll; }, { road: 'SWELL' }, 'The deck rolls with the sea. A moving ball drifts downhill, then back. Feeling queasy? Pull the cord to steady the view.'],
    ['slick', function (w) { return has(w, T.SLICK); }, { road: 'OIL', deck: 'WET DECK' }, 'The ball barely slows down.'],
    ['slope', function (w) { return any(w.push); }, { road: 'SLOPE' }, 'Pushes the ball the way the arrows point.'],
    ['jump', function (w) { return any(w.jump); }, { road: 'JUMP PAD' }, 'Hit it fast and the ball flies over what comes next.'],
    ['pipe', function (w) { return w.pipes.length; }, { road: 'PIPE' }, 'In at the dark mouth, out at the amber one.'],
    ['spin', function (w) { return w.bars.some(function (b) { return b.kind === 'spin'; }); }, { road: 'SWEEPER' }, 'Turns on its own and knocks the ball away, even while you aim.'],
    ['flip', function (w) { return w.bars.some(function (b) { return b.kind === 'flip'; }); }, { road: 'FLIPPERS' }, 'They snap on a timer. Wait for the gap.'],
    ['slide', function (w) { return w.bars.some(function (b) { return b.kind === 'slide'; }); }, { road: 'ROLLING FLAT' }, 'A piece of scenery on a track. It slides across and back. Go when the way is clear.'],
    ['rise', function (w) { return !!w.hills && w.hills.some(function (h) { return h.h > 0; }); }, { road: 'RISE' }, 'The ground swells. A slow ball rolls back off it, and a near miss bends away.'],
    ['dip', function (w) { return !!w.hills && w.hills.some(function (h) { return h.h < 0; }); }, { road: 'HOLLOW' }, 'The ground dips. The ball swings round the bowl and settles at the bottom.'],
    ['bumper', function (w) { return w.bumpers.some(function (b) { return !b.rock; }); }, { road: 'BUMPER' }, 'Kicks the ball back harder than it came in.'],
    ['ramp', function (w) { if (!w.lo) return false; for (var i = 0; i < w.lo.length; i++) if (w.lo[i] !== w.hi[i]) return true; return false; }, { road: 'RAMP' }, 'Climb it with speed or roll back down. A raised edge drops away.'],
    ['pins', function (w) { return w.pins.length; }, { road: 'PINS' }, 'A fast ball knocks them down for tickets. A slow one bounces off.']
  ], legT = 0;
  function has(w, t) { for (var i = 0; i < w.cells.length; i++) if (w.cells[i] === t) return true; return false; }
  function any(a) { if (a) for (var i = 0; i < a.length; i++) if (a[i]) return true; return false; }
  function hazards(w) { return HAZ.filter(function (h) { return h[1](w); }).map(function (h) { return { key: h[0], name: h[2][w.theme] || h[2].road, text: h[3] }; }); }
  /* wordless: one small tile per prize on this hole. A red, amber or white corner says where it is; the drawing says what it is */
  function tiles(note) { $('legend').innerHTML = note.map(function (n) { return '<p class="tile ' + (n.name === 'RED FLAG' ? 'r' : n.name === 'AMBER FLAG' ? 'a' : 'g') + '" aria-label="' + esc(n.name + ': ' + n.text) + '">' + icon(n.id) + '</p>'; }).join(''); $('legend').className = note.length ? 'on row' : ''; legT = note.length ? 8 : 0; }
  function legend(items, secs) { $('legend').innerHTML = items.map(function (h) { return '<p><b>' + h.name + '</b> ' + esc(h.text) + '</p>'; }).join(''); $('legend').className = items.length ? 'on' : ''; legT = secs; }

  /* ---------- run and hole lifecycle ---------- */
  function newRun(courseId, saved, hole) {
    G.run = saved || { course: courseId, seed: (Math.random() * 2147483647) | 0, hole: hole || 0, spare: SPARE0, tickets: 0, owned: {}, strokes: 0, aces: 0, earned: 0, lost: 0, news: [] };
    if (!G.run.news) G.run.news = [];
    G.sun = 0; GFX.setSunrise(0);
    startHole(false, !saved);
  }
  function startHole(fall, tour, bw) {
    var r = G.run, c = COURSE_BY_ID[r.course] || COURSES[0]; r.mods = computeMods(r.owned);
    var w = bw || worldFor(r, r.hole), p = power(), i, cl = clamp(r.hole / (HOLES - 1) * 0.85 + upgradeCount(r.owned) * 0.05, 0, 1);
    var h = G.h = { world: w, par: w.par, strokes: 0, balls: [], pending: [], phase: 'aim', pos: { x: w.tee.x, z: w.tee.z }, origin: { x: w.tee.x, z: w.tee.z }, t: 0, printer: 0, pin: 0, brakes: r.mods.brake, boosts: 0, hops: 0, sunk: 0, strokeT: 0, sinkT: 0, gain: 0, banks: 0, pinTick: 0, rackTotal: [], rackSwing: [], strikes: 0, sinkBanks: 0 };
    for (i = 0; i < w.pins.length; i++) h.rackTotal[w.pins[i].rack] = (h.rackTotal[w.pins[i].rack] || 0) + 1;
    h.ctx = { world: w, mods: r.mods, t: 0, events: [], ghost: false, newBalls: [], count: function () { return h.balls.length + h.pending.length; } };
    h.balls = [restBall(h.pos)]; h.bonus = bw ? bw.bonus : null;
    var rest = []; if (tour) for (i = r.hole + 3; i < HOLES; i++) rest.push(worldFor(r, i));   // a new run opens with a fly-over of the holes still to come
    GFX.buildHole(w, p, r.mods, cl, bw ? [] : [worldFor(r, r.hole + 1), worldFor(r, r.hole + 2)], rest); GFX.setMode('play'); if (S.eggs.wire === 1) GFX.setWire(true); GFX.setBig(S.eggs.big === 1); if (fall) GFX.fallShot(w); else if (rest.length) GFX.tourShot(w); else GFX.introShot(w);
    SND.setTrack(c.base || c.id, (Math.random() * 1e9) | 0, r.lift || 0, !!r.bright, c.deep || 0); r.bright = false; SND.mood(0); SND.setPower(mpower()); SND.setRain(c.indoor || c.dry ? 0 : 1);
    $('b-map').classList.remove('on');
    $('b-steady').hidden = !w.roll; $('b-steady').classList.toggle('on', !!S.flags.steady);   // the rip cord: only on a deck that rolls
    $('b-steady').classList.toggle('nudge', !!w.roll && !S.flags.cordSeen); if (w.roll && !S.flags.cordSeen) { S.flags.cordSeen = true; save(); }   // it glows the first time, so it is found before anyone feels queasy
    G.screen = 'play'; show(null); hud(); track();
    r.spot = null; r.wake = null;   // no slugline and no narration at the start of a hole: the place and the track carry it
    $('hint').hidden = !(r.hole === 0 && !S.reached.road);
    // prizes are on the hole now: one behind each flag on a two-cup hole, or one sitting on the green
    var orng = mulberry32(((r.seed ^ 0x9e3779) + r.hole * 7717) | 0), note = [], say = function (id) { var u = UP_BY_ID[id]; return u.name + '. ' + u.desc((r.owned[id] || 0) + 1); };
    if (w.cup2) { var of = rollOffers(r.owned, orng, 2, S.unlocked).sort(function (a, b) { return UP_BY_ID[a].rar - UP_BY_ID[b].rar; }); h.prizeA = of[0]; h.prizeB = of[1] || of[0]; if (h.prizeA) note.push({ name: 'RED FLAG', text: say(h.prizeA), id: h.prizeA }, { name: 'AMBER FLAG', text: say(h.prizeB), id: h.prizeB }); }
    if (w.prize && !w.prize.got) { h.pick = rollOffers(r.owned, orng, 1, S.unlocked)[0]; if (h.pick) note.push({ name: 'ON THE GREEN', text: say(h.pick), id: h.pick }); }
    h.note = note;
    var fresh = hazards(w).filter(function (z) { return !S.seenHaz[z.key]; }).slice(0, 2);   // first meeting: say what it is and what it does
    fresh.forEach(function (z) { S.seenHaz[z.key] = 1; }); tiles(note); if (fresh.length) save();   // at the start, only small picture tiles for what each flag holds. Every word of explanation lives in the map
  }
  function track() {
    var r = G.run, html = '';
    for (var i = 0; i < HOLES; i++) html += '<li class="' + (i < r.hole ? 'done' : i === r.hole ? 'cur' : '') + (i % 2 === 1 && i < HOLES - 1 ? ' stop' : '') + '"></li>';
    $('track').innerHTML = html;
  }

  function shoot(ang, pw) {
    var h = G.h, m = G.run.mods, v = shotSpeed(h.world.bonus ? 0.7 + 0.3 * pw : pw, m);   // a mini game lane is long: any pull reaches the far end, a harder one goes deeper
    var wait = h.t - (h.restT || 0); G.run.pace = clamp((G.run.pace || 0) * 0.6 + clamp((4.5 - wait) / 3.5, -1, 1) * 0.4, -1, 1); SND.setPace(G.run.pace);   // quick shots push the groove on, long looks let it settle
    GFX.flash(0.4); h.strokes++; G.run.strokes++; h.phase = 'rolling'; h.origin = { x: h.pos.x, z: h.pos.z };
    h.strokeT = 0; h.sinkT = 0; h.printer = 0; h.pin = 0; h.boosts = m.boost; h.hops = m.hop; h.banks = 0; h.rackSwing = [];
    h.balls = [newBall(h.pos.x, h.pos.z, Math.cos(ang) * v, Math.sin(ang) * v, m)];
    for (var k = 1; k <= m.twin; k++) {
      var a = ang + (k % 2 ? 1 : -1) * 0.03 * Math.ceil(k / 2), b = newBall(h.pos.x, h.pos.z, Math.cos(a) * v, Math.sin(a) * v, m);
      b.delay = 0.16 * k; h.pending.push(b);
    }
    SND.play('putt', pw); $('hint').hidden = true; if (legT > 0 && legT < 900) legT = Math.min(legT, 2.5); hud();
  }
  function stepOnce() {
    var h = G.h, i; h.t += STEP;
    if (!h.ctx) return;
    h.ctx.t = h.t;
    if (h.phase !== 'rolling') {
      // a sweeper that reaches the waiting ball knocks it away. That costs no stroke: the ball just ends up somewhere else
      var b0 = h.phase === 'aim' && h.world.bars.length ? h.balls[0] : null;
      if (b0 && hitBars(h.ctx, b0) && Math.hypot(b0.vx, b0.vz) > 0.3) { b0.stopped = false; h.phase = 'rolling'; h.origin = { x: h.pos.x, z: h.pos.z }; h.strokeT = 0; h.sinkT = 0; h.rackSwing = []; G.drag = null; GFX.setAim(null); SND.aim(null); $('pwr').className = ''; hud(); }
      return;
    }
    h.strokeT += STEP;
    for (i = h.pending.length - 1; i >= 0; i--) { h.pending[i].delay -= STEP; if (h.pending[i].delay <= 0) { h.balls.push(h.pending[i]); h.pending.splice(i, 1); } }
    for (i = 0; i < h.balls.length; i++) { var bb = h.balls[i]; if (bb.stopped && bb.alive && !bb.sunk && hitBars(h.ctx, bb) && Math.hypot(bb.vx, bb.vz) > 0.3) bb.stopped = false; stepBall(h.ctx, bb, STEP); }
    if (h.ctx.newBalls.length) { for (i = 0; i < h.ctx.newBalls.length; i++) if (h.balls.length < MAX_BALLS) h.balls.push(h.ctx.newBalls[i]); h.ctx.newBalls.length = 0; }
  }
  function earn(n) { G.run.tickets += n; G.run.earned += n; G.h.gain += n; S.wallet += n; hudTix(true); }   // every ticket also goes in the wallet, which is kept between runs
  function events() {
    var h = G.h, m = G.run.mods, ev = h.ctx.events, C = GFX.COL;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.type === 'bank') { GFX.flash(0.45); SND.play('bank', e.s); GFX.burst(e.x, 0.1, e.z, C.bone, 2, 1.2, 1); if (++h.banks >= 6) S.flags.walls6 = true; if (m.printer && h.printer < 3 * m.printer) { h.printer++; earn(1); GFX.burst(e.x, 0.2, e.z, C.amber, 3, 1, 2.5); } }
      else if (e.type === 'bumper') { GFX.flash(0.9); SND.play('bumper'); S.stats.bump++; GFX.burst(e.x, 0.2, e.z, C.amber, 6, 2, 2); if (m.pinball && h.pin < 4 * m.pinball) { h.pin++; earn(1); } }
      else if (e.type === 'bar') { GFX.flash(0.5); SND.play('bar'); }
      else if (e.type === 'pin') {
        GFX.knockPin(e.i, e.dx, e.dz, e.s); SND.play('pin'); S.stats.pins++; GFX.burst(e.x, 0.3, e.z, C.bone, 7, 2.2, 3);
        if (h.pinTick % 2 === 0) SND.layer(h.layers = (h.layers || 0) + 1);   // pins wake the track: every second one adds a layer for the rest of the hole
        if (++h.pinTick % 3 === 0) earn(1);
        h.rackSwing[e.rack] = (h.rackSwing[e.rack] || 0) + 1;
        if (h.rackSwing[e.rack] === h.rackTotal[e.rack]) { h.strikes++; S.flags.strike = true; earn(2); SND.play('strike'); SND.layer(h.layers = (h.layers || 0) + 2); GFX.burst(e.x, 0.4, e.z, C.red, 26, 3, 5); }
      }
      else if (e.type === 'splash') { GFX.flash(0.7); SND.play('splash'); S.stats.wet++; GFX.burst(e.x, 0.05, e.z, C.splash, 14, 1.6, 3.5); }
      else if (e.type === 'skip') { SND.play('skip'); GFX.burst(e.x, 0.05, e.z, C.splash, 5, 1.2, 2); }
      else if (e.type === 'ticket') { SND.play('ticket'); GFX.burst(e.x, 0.25, e.z, C.amber, 9, 1.6, 3); earn(1); SND.layer(h.layers = (h.layers || 0) + 1); }   // every ticket adds a layer to the track for the rest of the hole
      else if (e.type === 'split') { SND.play('split'); GFX.burst(e.x, 0.15, e.z, C.bone, 6, 2, 2); }
      else if (e.type === 'pipe') { SND.play('pipe'); GFX.burst(e.x, 0.1, e.z, C.bone, 6, 1.2, 1.5); GFX.burst(e.ox, 0.1, e.oz, C.amber, 10, 2, 2.5); }
      else if (e.type === 'jump') { SND.play('hop'); GFX.burst(e.x, 0.1, e.z, C.amber, 5, 1.5, 2); }
      else if (e.type === 'prize') { var pu = grant(h.pick); GFX.burst(e.x, 0.5, e.z, C.amber, 24, 2.4, 4); if (pu) { toast(pu.name); hud(); } }
      else if (e.type === 'fly') SND.air(true);
      else if (e.type === 'float') { SND.air(true); later(function () { SND.air(false); }, 500); }
      else if (e.type === 'flow') SND.flow(e.dir === 1 || e.dir === 4 ? 1 : -1);   // a current: the plucked run follows the water
      else if (e.type === 'land') { SND.air(false); SND.play('land'); GFX.burst(e.x, 0.05, e.z, C.bone, 4, 1, 1); }
      else if (e.type === 'sink') {
        h.sunk++; GFX.burst(e.x, 0.1, e.z, h.sunk % 2 ? C.amber : C.bone, 22, 2.2, 4.5); if (e.banks >= 3) S.flags.bank3 = true;
        if (h.sunk === 1) { SND.play('sink'); h.sinkT = 0.001; h.alt = !!e.alt; h.hid = !!e.hid; if (h.bonus) h.ringPts = e.ring || 50; G.run.bright = h.alt; if (h.hid) { SND.play('ace'); GFX.burst(e.x, 0.3, e.z, C.bone, 30, 2.6, 5); } }   // the amber cup sends the next hole into a brighter mode else { SND.play('ticket'); if (m.encore) earn(3 * m.encore); }
      }
    }
    ev.length = 0;
  }
  function checkEnd(dt) {
    var h = G.h; if (h.phase !== 'rolling') return;
    if (h.sinkT > 0) h.sinkT += dt;
    var moving = h.pending.length > 0;
    for (var i = 0; i < h.balls.length; i++) { var b = h.balls[i]; if (b.alive && !b.sunk && !b.stopped) { moving = true; if (S.eggs.trail === 1 && Math.hypot(b.vx, b.vz) > 0.6 && (h.trailT = (h.trailT || 0) + dt) > 0.035) { h.trailT = 0; GFX.burst(b.x, 0.14 + (b.y || 0), b.z, [1, 0.72, 0.2], 1, 0.25, 0.5); } } }   // the comet: a tail of sparks behind the ball
    if (!moving || h.strokeT > 14 || h.sinkT > 2.2) endStroke();
  }
  /* a mini game room: one putt, and where the ball ends up is the score. It pays in tickets and the best is kept */
  var BONUS_OF = { road: 'skee', bowl: 'pins', roof: 'drop', deck: 'shuffle', glass: 'rapids', summit: 'jump' }, BONUS_ALL = ['skee', 'pins', 'drop', 'shuffle', 'rapids', 'jump'];
  function startBonus(kind) {
    kind = kind || BONUS_OF[(COURSE_BY_ID[G.run.course] || {}).base || G.run.course] || BONUS_ALL[Math.abs(G.run.seed | 0) % BONUS_ALL.length];   // the Arcade has every machine: its hidden cup opens any of them
    var w = bonusWorld(kind, G.run.seed); if (!w) return nextStart();
    startHole(false, false, w); GFX.warpShot(w); $('hint').hidden = true;
  }
  function nextStart() { G.run.hole++; startHole(true); }   // back from the other side: the camera falls onto the next hole
  function bonusDone() {
    var h = G.h, r = G.run, rb = h.balls.filter(function (b) { return b.alive && !b.sunk; })[0], pts = bonusScore(h.world, rb, h.sunk > 0 ? { ring: h.ringPts || 50 } : null), gain = Math.max(1, pts / 10);
    h.phase = 'done'; h.balls = []; r.strokes = Math.max(0, r.strokes - h.strokes); r.tickets += gain; r.earned += gain; S.wallet += gain;
    S.bonus[h.bonus] = Math.max(S.bonus[h.bonus] || 0, pts); save();
    $('st-name').textContent = pts ? String(pts) : 'MISS'; $('st-stars').innerHTML = ''; $('st-sub').textContent = ''; $('st-line').textContent = '';
    $('st-lines').innerHTML = '<li class="new"><span class="tk"></span><b>+' + gain + '</b></li>' + (S.bonus[h.bonus] === pts && pts ? '<li>' + icon('hidden') + '<b>BEST</b></li>' : '');
    G.screen = 'stamp'; hud(); hudTix(true); $('stamp').hidden = false;
    G.after = function () { later(function () { cut('', r.replay ? function () { G.run = null; G.h = null; GFX.setMode('play'); courses(); } : nextStart, SND.beat(0.45) * 1000); }, SND.beat(0.1) * 1000); };
    G.stampT = later(afterStamp, (SND.beat(1.2) + 1.6) * 1000);
  }
  function endStroke() {
    var h = G.h;
    if (h.bonus) return bonusDone();
    if (h.sunk > 0) return holeDone(false);
    var best = null, bf = 1e9;
    h.balls.forEach(function (b) {
      if (!b.alive || b.sunk || !passable(cellAt(h.world, b.x, b.z))) return;
      var f = fieldAt(h.world, b.x, b.z); if (f < bf) { bf = f; best = b; }
    });
    if (best) h.pos = { x: best.x, z: best.z };
    else { h.pos = { x: h.origin.x, z: h.origin.z }; }
    h.pending = []; h.balls = [restBall(h.pos)];
    if (h.strokes >= h.par + 4) return holeDone(true);
    h.phase = 'aim'; h.restT = h.t; hud();
  }

  /* a prize won on the hole goes straight into the bag: no counter, no price */
  function grant(id) {
    var r = G.run, u = UP_BY_ID[id], c = COURSE_BY_ID[r.course]; if (!u) return null;
    var p0 = power(); r.owned[u.id] = (r.owned[u.id] || 0) + 1; if (u.id === 'mull') r.spare = Math.min(SPARE_MAX, r.spare + 2);
    r.mods = computeMods(r.owned); if (G.h && G.h.ctx) G.h.ctx.mods = r.mods;
    var p1 = power(); if (Math.floor(p1 * 4 + 0.001) > Math.floor(p0 * 4 + 0.001)) { r.wake = c.stages[Math.floor(p1 * 4 + 0.001) - 1]; SND.play('wake'); }
    GFX.setPower(p1, r.mods); SND.setPower(mpower()); SND.play('buy'); S.seen[u.id] = 1; return u;
  }

  /* ---------- beat 1: the result, stamped over the scene ---------- */
  function holeDone(picked) {
    var h = G.h, r = G.run, m = r.mods, s = picked ? h.par + 4 : h.strokes, diff = s - h.par, lines = [], gain = 0, spareD = 0;
    h.phase = 'done'; h.balls = [];
    if (!picked) {
      gain += 2; lines.push(['SUNK IT', '+2']);
      if (diff < 0) { gain += -diff; spareD += 1; S.stats.under++; lines.push(['UNDER PAR', '+' + (-diff)]); }
      if (h.strokes === 1) { gain += 3; r.aces++; S.flags.ace = true; lines.push(['HOLE-IN-ONE', '+3']); if (m.jackpot) { gain += 6 * m.jackpot; spareD += m.jackpot; lines.push(['JACKPOT', '+' + 6 * m.jackpot]); } SND.play('ace'); }
      if (h.world.big) { gain += 4; lines.push(['THE BIG ONE', '+4']); }
    }
    if (h.gain) lines.push(['ON THE GREEN', '+' + h.gain]);
    if (diff > 0) { spareD -= diff; r.lost += diff; }
    r.lift = clamp((r.lift || 0) + (diff < 0 ? 1 : diff > 1 ? -1 : 0), -2, 3);   // play well and the next hole's track sits a step higher
    r.tickets += gain; r.earned += gain; S.wallet += gain;
    var before = r.spare; r.spare = Math.min(SPARE_MAX, r.spare + spareD);
    var dead = r.spare < 0, last = r.hole === HOLES - 1;
    if (!dead) { S.reached[r.course] = Math.max(S.reached[r.course] || 0, r.hole + 1); if (last) { if ((COURSE_BY_ID[r.course] || {}).deep === 7) SND.rise(); S.cleared[r.course] = (S.cleared[r.course] || 0) + 1; if (!r.lost) S.flags.clean = true; if (!S.best[r.course] || r.strokes < S.best[r.course]) S.best[r.course] = r.strokes; } }
    var bits = picked ? 0 : 1 | (diff <= 0 ? 2 : 0) | (h.world.tickets.length && h.world.tickets.every(function (t) { return t.got; }) ? 4 : 0), foundHid = false;
    if (!picked && h.strokes === 1) bits = 7;   // a hole in one is always three stars   // three stars: holed out, par or better, every ticket on the green
    { var sc = S.stars[r.course] = S.stars[r.course] || []; sc[r.hole] = (sc[r.hole] || 0) | bits; }
    if (h.hid && !picked) { foundHid = !S.hidden[r.course]; S.hidden[r.course] = (S.hidden[r.course] || 0) + 1; gain += 5; r.tickets += 5; r.earned += 5; S.wallet += 5; }
    var won = !picked && h.prizeA ? grant(h.alt ? h.prizeB : h.prizeA) : null;   // the cup you sank decides the prize
    var fresh = checkUnlocks(); save();
    $('st-name').textContent = scoreName(s, diff, picked);
    $('st-sub').textContent = (diff === 0 ? 'EVEN' : (diff > 0 ? '+' + diff : '' + diff)) + '  ·  ' + s + (s === 1 ? ' STROKE' : ' STROKES') + ' ON A PAR ' + h.par;
    var idOf = function (n) { for (var q = 0; q < UPGRADES.length; q++) if (UPGRADES[q].name === n) return UPGRADES[q].id; return ''; };
    $('st-stars').innerHTML = [1, 2, 4].map(function (b2) { return '<i class="' + (bits & b2 ? 'on' : '') + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.7L12 17.4l-5.9 3.4 1.3-6.7-4.9-4.6 6.6-.8z"/></svg></i>'; }).join('');
    var html = h.hid && !picked ? '<li class="new">' + icon('hidden') + '<b>HIDDEN CUP</b></li>' : '';   // tickets and spare strokes are not listed: the counters at the top change as you watch
    if (won) html += '<li class="new">' + icon(won.id) + '<b>' + esc(won.name.toUpperCase()) + '</b></li>';
    fresh.forEach(function (n) { html += '<li class="new">' + icon(idOf(n)) + '<b>' + esc(n.toUpperCase()) + '</b></li>'; });
    $('st-lines').innerHTML = html; $('st-line').textContent = won ? won.desc(r.owned[won.id]) : resultLine(s, diff, picked);
    G.screen = 'stamp'; hud(); hudTix(gain > 0); $('stamp').hidden = false; var falls = !!(COURSE_BY_ID[r.course] || {}).fall && !dead && !last; GFX.setMode('dive', h.hid ? 2 : h.alt, falls);   // the camera is already following the ball down while the score shows
    var hold = (SND.beat(1.2) + (won || fresh.length || h.hid ? 1.4 : 0)) * 1000;
    if (falls) {   // the sky places: no pause. As soon as the camera is in the cup it is falling onto the next hole, with the flash still showing
      var went = false, go = function () { if (went) return; went = true; clearTimeout(G.stampT); if (h.hid && !picked) startBonus(); else { r.hole++; startHole(true); } $('stamp').hidden = false; later(function () { if (G.screen === 'play') $('stamp').hidden = true; }, hold); };
      G.after = go; G.stampT = later(go, 750); return;
    }
    G.after = dead ? function () { endRun(false); } : last ? function () { endRun(true); } : h.hid && !picked ? function () { later(function () { cut('', function () { startBonus(); }, SND.beat(0.45) * 1000); }, SND.beat(0.1) * 1000); } : nextHole;
    G.stampT = later(afterStamp, hold);   // about two beats, a little longer when there is a prize to show
  }
  function afterStamp() { if (G.screen !== 'stamp') return; clearTimeout(G.stampT); G.screen = 'between'; $('stamp').hidden = true; var f = G.after; G.after = null; if (f) f(); }
  /* ---------- beat 2: cut to the next hole ---------- */
  function nextHole() {
    var r = G.run, c = COURSE_BY_ID[r.course];
    // follow the ball down the cup, fade on a beat, and open the next hole on the beat after: the track never stops
    if (c.fall) { later(function () { r.hole++; startHole(true); }, SND.beat(0.25) * 1000); return; }   // the sky places: no cut to black, the camera falls straight down onto the next hole
    later(function () { cut('', function () { r.hole++; startHole(); }, SND.beat(0.45) * 1000); }, SND.beat(0.1) * 1000);
  }

  /* ---------- end of a run, title, course select, bag and prize book ---------- */
  function endRun(won) {
    var r = G.run, c = COURSE_BY_ID[r.course], nxt = COURSES[COURSES.indexOf(c) + 1]; G.screen = won ? 'win' : 'over'; delete S.paused[r.course];
    if (won) { GFX.setMode('win'); GFX.setWire(true); SND.play('win'); SND.setPower(1); SND.setRain(0); }
    else { GFX.setMode('title'); GFX.setPower(0, r.mods); SND.setPower(0); SND.play('over'); }
    $('end-slug').textContent = c.slug.replace('NIGHT', won ? 'DAWN' : 'LATER');
    $('end-title').textContent = won ? (c.end || 'CASE CLOSED') : 'LIGHTS OUT';
    $('end-sub').textContent = won ? (c.indoor ? 'Nine holes down. Somebody upstairs hit the house lights.' : c.dry ? 'Nine holes down. Across the way, the last window went dark.' : 'Nine holes down. The rain quit. Somewhere east, the sky started to turn.') : 'Out of spare strokes on hole ' + (r.hole + 1) + ' of ' + HOLES + '. The night didn\'t care.';
    $('end-stats').innerHTML = '<li><span>Strokes</span><b>' + r.strokes + '</b></li><li><span>Prizes</span><b>' + upgradeCount(r.owned) + '</b></li>';
    var news = [];
    if (r.news.length) news.push('New prizes unlocked: ' + r.news.join(', ') + '.');
    if (!c.under && nxt && courseOpen(nxt) && (S.reached[c.id] || 0) >= 5 ) { news.push(nxt.name + ' is open.'); }
    if (won && S.best[c.id] === r.strokes) news.push('Best night here: ' + r.strokes + ' strokes.');
    $('end-news').textContent = news.join(' '); show('ov-end');
  }
  function backdrop() {
    var w = genCourse(holeCfg(COURSES[0], 6), 20261130);
    G.run = null; G.h = { world: w, t: 0, balls: [], phase: 'demo' };
    GFX.buildHole(w, 0.25, baseMods()); GFX.setMode('title'); GFX.setSunrise(0); SND.setTrack('title', 7); SND.setPower(0.25); SND.setRain(1);
  }
  function title(first) {
    G.screen = 'title'; if (!G.h || G.h.phase !== 'demo') backdrop(); else GFX.setMode('title'); show('ov-title');
    if (first && (!navigator.webdriver || /[?&]open/.test(location.search))) {   // the opening: a lamp, a cup, a ball that drops, and then the title
      var od = GFX.openShot(); if (od) { $('ov-title').classList.add('pre'); $('fade').className = 'go'; later(function () { $('ov-title').classList.remove('pre'); }, od * 1000); }
    }
  }
  /* the place picker is the town map: tap a place to fly to it, then PLAY. Nothing is written on the map itself */
  var townSel = null, townUnder = false;   // townUnder: the caption is showing the place's Underside
  function courses() {
    G.screen = 'courses'; if (!G.h || G.h.phase !== 'demo') backdrop();
    var list = COURSES.map(function (c) { var open = courseOpen(c), fresh = open && !!c.need && !S.seenOpen[c.id]; if (open) S.seenOpen[c.id] = 1; return { id: c.id, open: open, fresh: fresh, stars: S.stars[c.id] || [], hid: S.hidden[c.id] || 0, done: !!S.cleared[c.id] }; });
    // where you are: a run you left part-way, else the furthest place that is open and not yet finished
    var hereI = -1; list.forEach(function (it, q) { if (S.paused[it.id]) hereI = q; }); if (hereI < 0) list.forEach(function (it, q) { if (it.open && !it.done) hereI = q; }); if (hereI < 0) list.forEach(function (it, q) { if (it.open) hereI = q; });
    if (hereI >= 0) { var hid2 = list[hereI].id; list[hereI].here = true; list[hereI].next = S.paused[hid2] ? S.paused[hid2].hole : Math.min(HOLES - 1, (S.reached && S.reached[hid2]) || 0); }
    save(); GFX.buildTown(list); GFX.setMode('town'); townSel = null;
    $('courses').innerHTML = '<div id="town-hits">' + COURSES.map(function (c) { return '<button class="hit" data-pick="' + c.id + '" aria-label="' + esc(c.name) + '"></button>'; }).join('') + '</div><button class="btn" id="town-wal" data-booth="1" aria-label="Ticket booth"></button><div id="town-cap" hidden></div>'; walletChip();
    $('b-openall').hidden = S.openAll || TEST;
    $('testpick').hidden = !TEST;
    if (TEST) $('testpick').innerHTML = COURSES.concat(PARKED, UNDER_ON ? UNDER : []).map(function (c) { var b = ''; for (var n = 0; n < HOLES; n++) b += '<button class="btn" data-test="' + c.id + '" data-hole="' + n + '">' + (n + 1) + '</button>'; return '<p>' + esc(c.name) + '</p><div>' + b + '</div>'; }).join('') + '<p>MINI GAMES</p><div class="wide">' + BONUS_ALL.map(function (k) { return '<button class="btn" data-bonus="' + k + '">' + { skee: 'SKEE-BALL', pins: 'TEN PINS', drop: 'LONG DROP', shuffle: 'SHUFFLEBOARD', rapids: 'RAPIDS', jump: 'LONG JUMP' }[k] + '</button>'; }).join('') + '</div>';
    show('ov-courses');
    if (hereI >= 0) townPick(list[hereI].id);   // open on the place you are up to, not the middle of the map
  }
  /* tickets have a job: they are kept in a wallet between runs. A found mini game can be played again from the map for a few, and the
     ticket booth (the wallet, top right of the map) sells a few surprises. Nobody is told what a surprise is until it is bought */
  var REPLAY = 5, EGGS = [{ id: 'big', name: 'BIG BALL', cost: 25 }, { id: 'trail', name: 'COMET', cost: 40 }, { id: 'wire', name: 'NIGHT VISION', cost: 60 }];
  function walletChip() { var el = $('town-wal'); if (el) el.innerHTML = '<span class="tk"></span><b>' + S.wallet + '</b>'; }
  function short(el) { if (!el) return; el.classList.remove('no'); void el.offsetWidth; el.classList.add('no'); SND.play('click'); }
  function booth() {
    var cap = $('town-cap'); if (!cap) return; townSel = null; GFX.townFocus(-1); cap.hidden = false;
    cap.innerHTML = '<b class="tc-name">TICKET BOOTH</b><span class="tc-info"><span class="tk"></span><i>' + S.wallet + '</i></span><div class="eggs">' + EGGS.map(function (e) {
      var st = S.eggs[e.id]; return '<button class="btn egg' + (st === 1 ? ' on' : '') + '" data-egg="' + e.id + '">' + (st ? esc(e.name) + '<i>' + (st === 1 ? 'ON' : 'OFF') + '</i>' : '?<i><span class="tk"></span>' + e.cost + '</i>') + '</button>'; }).join('') + '</div>';
  }
  function eggTap(id, el) {
    var e = EGGS.filter(function (q) { return q.id === id; })[0]; if (!e) return;
    if (S.eggs[id]) S.eggs[id] = S.eggs[id] === 1 ? 2 : 1; else { if (S.wallet < e.cost) return short(el); S.wallet -= e.cost; S.eggs[id] = 1; SND.play('ace'); }
    save(); walletChip(); booth();
  }
  function replay(id, el) {
    if (S.wallet < REPLAY) return short(el); S.wallet -= REPLAY; save(); SND.init();
    cut('', function () { G.run = { course: id, seed: (Math.random() * 2147483647) | 0, hole: 0, spare: SPARE0, tickets: 0, owned: {}, strokes: 0, aces: 0, earned: 0, lost: 0, news: [], replay: true }; G.sun = 0; GFX.setSunrise(0); startBonus(); });
  }
  function townPick(id) {
    var c = id ? COURSE_BY_ID[id] : null, cap = $('town-cap'); if (!cap) return; townSel = c ? c.id : null;
    GFX.townFocus(c ? COURSES.indexOf(c) : -1); cap.hidden = !c; if (!c) return;
    /* the way into the Underside: once the Summit is cleared, every place's caption carries a small moon. Tap it and the caption turns over to the
       place underneath; tap again to come back. Nothing else on the map changes */
    var twin = COURSE_BY_ID['u_' + c.id], canFlip = UNDER_ON && !!twin && (!!S.cleared.summit || S.openAll || TEST), flipB = canFlip ? '<button class="btn rep flip" data-flip="' + c.id + '" aria-label="' + (townUnder ? 'Back to the surface' : 'The Underside') + '"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" class="f"/></svg></button>' : '';
    if (!canFlip) townUnder = false; if (townUnder) c = twin; cap.classList.toggle('under', townUnder);
    var open = courseOpen(c), need = c.need ? COURSE_BY_ID[c.need] : null, sn = 0; (S.stars[c.id] || []).forEach(function (b2) { sn += (b2 & 1) + (b2 >> 1 & 1) + (b2 >> 2 & 1); });
    cap.innerHTML = '<b class="tc-name">' + esc(c.name) + '</b><span class="tc-info">' + (open ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.7L12 17.4l-5.9 3.4 1.3-6.7-4.9-4.6 6.6-.8z"/></svg><i>' + sn + '/' + HOLES * 3 + '</i>' + (S.hidden[c.id] ? '<button class="btn rep" data-replay="' + c.id + '" aria-label="Play the mini game for ' + REPLAY + ' tickets">' + icon('hidden') + '<span class="tk"></span><b>' + REPLAY + '</b></button>' : '') + (S.paused[c.id] ? '<i>HOLE ' + (S.paused[c.id].hole + 1) + '</i>' : S.best[c.id] ? '<i>BEST ' + S.best[c.id] + '</i>' : '') : '<i>' + (c.under ? 'CLEAR ' : 'HOLE 5 AT ') + esc(need.name.toUpperCase()) + '</i>') + flipB + '</span>' +
      '<button class="btn go" data-course="' + c.id + '"' + (open ? '' : ' disabled') + '>' + (open ? (S.paused[c.id] ? 'RESUME' : 'PLAY') : 'LOCKED') + '</button>';
  }
  function townLayout() {
    var pts = GFX.townPoints(), hits = $('town-hits'); if (!hits) return;
    for (var q = 0; q < pts.length; q++) { var el = hits.children[q]; if (!el) continue; el.style.left = (pts[q].x * 100).toFixed(2) + '%'; el.style.top = (pts[q].y * 100).toFixed(2) + '%'; el.style.display = pts[q].ok && !townSel ? '' : 'none'; }
  }
  function bag(book) {
    var r = G.run, list = UPGRADES.filter(function (u) { return book || (r && r.owned[u.id] && !u.consumable); });
    $('bag-title').textContent = book ? 'THE PRIZE BOOK' : 'YOUR BAG';
    $('bag-list').innerHTML = list.length ? list.map(function (u) {
      var open = isOpen(u, S.unlocked), n = r ? r.owned[u.id] || 0 : 0;
      return '<div class="card flat' + (open ? '' : ' lock') + '">' + icon(u.id) + '<span class="c-name">' + esc(u.name) + '</span><span class="c-rar">' + (book ? RAR[u.rar] : 'x' + n) + '</span><span class="c-desc">' + esc(open ? u.desc(Math.max(1, n)) : 'Locked. ' + u.how) + '</span></div>';
    }).join('') : '<p class="voice">Nothing in the bag yet. Prizes wait behind the flags on every second hole, and now and then on the green.</p>';
    $('ov-bag').hidden = false; $('ov-bag').scrollTop = 0;
  }

  /* ---------- HUD ---------- */
  function hudTix(pop) { var el = $('h-tix'); el.textContent = G.run.tickets; if (pop) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); } }
  function hud() {
    var r = G.run, h = G.h, m = r.mods, pips = ''; if (!r) return;
    $('h-str').textContent = h.bonus ? '' : h.strokes + '/' + h.par; $('h-str').setAttribute('aria-label', h.strokes + ' strokes, par ' + h.par);
    for (var i = 0; i < Math.max(r.spare, 0); i++) pips += '<i></i>';
    $('h-spare').innerHTML = pips || '0'; $('h-spare').setAttribute('aria-label', Math.max(r.spare, 0) + ' spare strokes'); $('h-spare-w').className = 'stat right' + (r.spare <= 1 ? ' low' : '');
    hudTix(false); SND.mood(h.strokes > h.par ? -1 : 0);
    var roll = h.phase === 'rolling';
    function ab(id, own, left, label) { var b = $(id); b.hidden = !own; b.disabled = !roll || left <= 0; b.textContent = label + ' ' + Math.max(0, left); }
    ab('b-boost', m.boost, roll ? h.boosts : m.boost, 'BOOST'); ab('b-hop', m.hop, roll ? h.hops : m.hop, 'HOP'); ab('b-brake', m.brake, h.brakes, 'BRAKE');
  }
  function moving(fn) { var any = false; G.h.balls.forEach(function (b) { if (b.alive && !b.sunk && !b.stopped && !(b.air > 0) && Math.hypot(b.vx, b.vz) > 0.05) { fn(b); any = true; } }); return any; }
  function ability(kind) {
    var h = G.h; if (G.screen !== 'play' || !h || h.phase !== 'rolling') return;
    if (kind === 'boost' && h.boosts > 0 && moving(function (b) { var s = Math.hypot(b.vx, b.vz), k = Math.min(VMAX * 1.5, Math.max(s * 1.7, 4.5)) / s; b.vx *= k; b.vz *= k; GFX.burst(b.x, 0.1, b.z, GFX.COL.amber, 6, 2, 1.5); })) { h.boosts--; SND.play('boost'); }
    if (kind === 'hop' && h.hops > 0 && moving(function (b) { b.air = b.airT = 0.5; })) { h.hops--; SND.play('hop'); }
    if (kind === 'brake' && h.brakes > 0 && moving(function (b) { b.vx = b.vz = 0; GFX.burst(b.x, 0.05, b.z, GFX.COL.bone, 4, 1, 0.5); })) { h.brakes--; SND.play('brake'); }
    hud();
  }

  /* ---------- aiming ---------- */
  function aimPreview() {
    var d = G.drag, h = G.h, m = G.run.mods, path = [], pts = [], i;
    if (!d || !d.live) { GFX.setAim(null); SND.aim(null); $('pwr').className = ''; return; }
    SND.aim(d.pw);
    var sb = simShot(h.world, m, h.pos.x, h.pos.z, d.ang, d.pw, h.t, path, 1 + m.laser);
    if (h.world.float) GFX.floatHint(sb && sb.hatch === 2 ? 2 : sb && !sb.alive ? 1 : 0);   // the hatch edges turn pale blue while the aimed shot is fast enough to float across, and flare amber when it would drop in
    var lx = h.pos.x, lz = h.pos.z, acc = 0, total = 0, maxLen = m.laser ? 80 : 7;
    for (i = 0; i < path.length; i += 2) {
      var seg = Math.hypot(path[i] - lx, path[i + 1] - lz); acc += seg; total += seg; lx = path[i]; lz = path[i + 1];
      if (acc >= 0.2) { acc = 0; pts.push(lx, lz); }
      if (total > maxLen) break;
    }
    GFX.setAim(pts, d.pw);
    $('pwr').className = 'on'; $('pwr-fill').style.height = Math.round(d.pw * 100) + '%';
  }
  function onDown(e) {
    SND.init();
    if (GFX.touring()) { GFX.skipTour(); return; }   // a tap during the fly-over skips it
    if (G.drag && e.pointerType === 'mouse' && G.drag.mouse) G.drag = null;   // a mouse drag whose release was lost off the page never blocks the next one
    if (G.screen !== 'play' || !G.h || G.h.phase !== 'aim' || G.drag) return;
    if (legT > 0 && legT < 900) legT = 0.01;   // the notes clear the moment you start to aim
    G.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ang: 0, pw: 0, live: false, mouse: e.pointerType === 'mouse' };
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* not fatal */ }
  }
  function onMove(e) {
    var d = G.drag; if (!d || e.pointerId !== d.id) return;
    if (d.mouse && e.buttons === 0) { onUp({ type: 'pointerup', pointerId: e.pointerId }); return; }   // the button came up somewhere we never heard about
    var dx = e.clientX - d.x, dy = e.clientY - d.y, len = Math.hypot(dx, dy), ref = Math.min(cv.clientWidth, cv.clientHeight) * 0.4;
    d.pw = clamp((len - 8) / ref, 0, 1); d.ang = Math.atan2(-dy, -dx); d.live = len > 10;
  }
  function onUp(e) {
    var d = G.drag; if (!d || e.pointerId !== d.id) return;
    G.drag = null; GFX.floatHint(0); GFX.setAim(null); SND.aim(null); $('pwr').className = '';
    if (e.type !== 'pointercancel' && d.live && d.pw > 0.04 && G.screen === 'play' && G.h.phase === 'aim') shoot(d.ang, d.pw);
  }
  function focus() {
    var h = G.h, w = h.world;
    if (G.screen === 'over' || G.screen === 'win') return { x: w.cup.x, z: w.cup.z + 5 };
    if (G.screen === 'stamp' || G.screen === 'between') return w.cup;
    if (G.screen !== 'play') return w.tee;
    if (h.phase === 'rolling') {
      var best = null, bd = 1e9;
      h.balls.forEach(function (b) { if (b.alive && !b.sunk) { var d = Math.hypot(b.x - w.cup.x, b.z - w.cup.z) + (b.stopped ? 50 : 0); if (d < bd) { bd = d; best = b; } } });
      return best || w.cup;
    }
    if (h.phase === 'done') return w.cup;
    var dx = w.cup.x - h.pos.x, dz = w.cup.z - h.pos.z, dl = Math.hypot(dx, dz) || 1, k = Math.min(2, dl * 0.25) / dl, f = { x: h.pos.x + dx * k, z: h.pos.z + dz * k };
    if (G.drag && G.drag.live) { f.x += Math.cos(G.drag.ang) * G.drag.pw * 1.6; f.z += Math.sin(G.drag.ang) * G.drag.pw * 1.6; }
    return f;
  }

  /* what the leading ball is rolling over right now, for the sound: the kind of floor, and which way a slope is pushing */
  function surfaceNow() {
    var h = G.h, w = h.world, b = null, i;
    if (h.phase !== 'rolling') return ['none', 0, 0];
    for (i = 0; i < h.balls.length; i++) if (h.balls[i].alive && !h.balls[i].sunk && !h.balls[i].stopped) { b = h.balls[i]; break; }
    if (!b) return ['none', 0, 0];
    var near = clamp(1 - Math.hypot(b.x - w.cup.x, b.z - w.cup.z) / 6, 0, 1);
    if (b.air > 0) return ['air', 0, near];
    var c = cellAt(w, b.x, b.z), pu = w.push ? w.push[Math.floor(b.z) * w.w + Math.floor(b.x)] | 0 : 0;
    return [pu ? 'slope' : c === T.SAND ? 'sand' : c === T.SLICK ? 'slick' : 'floor', pu === 1 ? 1 : pu === 2 ? -1 : 0.4, near];
  }

  /* ---------- loop ---------- */
  function frame(now) {
    var dt = Math.min(0.05, ((now - G.last) / 1000) || 0) * (G.speed || 1); G.last = now; G.time += dt;
    if (G.h) {
      G.acc += dt; var n = 0;
      while (G.acc >= STEP && n++ < 24 * (G.speed || 1)) { stepOnce(); G.acc -= STEP; }
      if (G.acc > STEP) G.acc = 0;
      if (G.h.ctx && G.screen === 'play') { events(); var sf = surfaceNow(); SND.surface(sf[0], sf[1], sf[2]); if (G.h.world.roll) SND.sway(rollAt(G.h.world, G.h.t)); checkEnd(dt); if (G.drag) aimPreview(); }
      if (G.screen === 'win') { G.sun = Math.min(1, G.sun + dt / 6); GFX.setSunrise(G.sun); }
      if (G.screen === 'courses') townLayout();
      GFX.update(dt, G.time, { balls: G.screen === 'play' ? G.h.balls : [], focus: focus(), t: G.h.t });
    }
    if (slugT > 0) { slugT -= dt; if (slugT <= 0) $('slug').className = ''; }
    if (legT > 0 && legT < 900) { legT -= dt; if (legT <= 0) $('legend').className = ''; }
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').className = ''; }
    requestAnimationFrame(frame);
  }

  function boot(data) {
    cv = $('c');
    if (typeof THREE === 'undefined') { $('fatal').hidden = false; $('fatal').textContent = 'The 3D library did not load. Check your connection and reload.'; return; }
    try { GFX.init(cv); } catch (e) { $('fatal').hidden = false; $('fatal').textContent = 'This game needs WebGL, and this browser would not start it. Try another browser.'; return; }
    loadSave();
    // the three corner buttons are drawings, not words
    var BI = { 'b-exit': ['Back to the places. Your run is kept', '<path d="M13 5l-7 7 7 7"/><path class="a" d="M6 12h13"/>'], 'b-steady': ['Rip cord: steady the deck', '<path d="M12 2v10"/><path d="M8 2h8"/><circle class="a" cx="12" cy="16.5" r="4"/>'], 'b-snd': ['Sound is on', '<path d="M4 9h4l5-4v14l-5-4H4z"/><path class="a" d="M17 9q2.5 3 0 6"/>'], 'b-bag': ['Your bag of prizes', '<path d="M6 8h12l1 12H5z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'], 'b-map': ['Map of the hole, with notes', '<path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z"/><path class="a" d="M9 4v14M15 6v14"/>'] };
    Object.keys(BI).forEach(function (k) { $(k).innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + BI[k][1] + '</svg>'; $(k).setAttribute('aria-label', BI[k][0]); $(k).classList.add('ico'); });
    $('h-par').parentNode.hidden = true;
    // film grain: one small tile of noise, laid over the picture and nudged a few times a second
    try { var gc = document.createElement('canvas'), gx, gd, gi; gc.width = gc.height = 128; gx = gc.getContext('2d'); gd = gx.createImageData(128, 128);
      for (gi = 0; gi < gd.data.length; gi += 4) { var gv = Math.random(); gd.data[gi] = gd.data[gi + 1] = gd.data[gi + 2] = gv > 0.5 ? 255 : 0; gd.data[gi + 3] = Math.abs(gv - 0.5) * 2 * 20; }
      gx.putImageData(gd, 0, 0); $('grain').style.backgroundImage = 'url(' + gc.toDataURL() + ')'; } catch (e) { /* grain is optional */ }
    GFX.setThunder(function () { setTimeout(function () { SND.play('thunder'); }, 600 + Math.random() * 900); });
    cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);
    // a release off the canvas or outside the window still lets go of the ball; losing the window cancels the shot
    window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp); cv.addEventListener('lostpointercapture', function (e) { onUp({ type: 'pointerup', pointerId: e.pointerId }); });
    window.addEventListener('blur', function () { if (G.drag) onUp({ type: 'pointercancel', pointerId: G.drag.id }); });
    window.addEventListener('resize', GFX.resize);
    document.addEventListener('visibilitychange', function () { SND.pause(document.hidden); });
    function tap(id, fn) { $(id).addEventListener('click', function () { SND.init(); fn(); }); }
    tap('b-play', function () { SND.play('click'); courses(); }); tap('b-back', function () { SND.play('click'); if (townSel) townPick(null); else title(); });
    tap('b-book', function () { SND.play('click'); bag(true); }); tap('b-bag', function () { bag(false); }); tap('b-bagx', function () { $('ov-bag').hidden = true; });
    $('testpick').addEventListener('click', function (e) { var bb = e.target.closest ? e.target.closest('[data-bonus]') : null; if (bb) { SND.init(); var bk = bb.getAttribute('data-bonus'), bc = 'road'; for (var bq in BONUS_OF) if (BONUS_OF[bq] === bk) bc = bq; cut('', function () { newRun(bc, null, 2); startBonus(bk); }); return; } var b = e.target.closest ? e.target.closest('[data-test]') : null; if (!b) return; SND.init(); var c = COURSE_BY_ID[b.getAttribute('data-test')], n = +b.getAttribute('data-hole'); cut(c.slug, function () { newRun(c.id, null, n); }); });
    tap('b-openall', function () { S.openAll = true; save(); courses(); });
    tap('b-again', function () { SND.play('click'); courses(); }); tap('b-home', function () { SND.play('click'); title(); });
    var panY = null;
    $('ov-courses').addEventListener('pointerdown', function (e) { panY = e.clientY; });
    $('ov-courses').addEventListener('pointermove', function (e) { if (panY === null || !e.buttons && e.pointerType === 'mouse') return; GFX.townPan(-(e.clientY - panY) * 0.05); panY = e.clientY; });
    window.addEventListener('pointerup', function () { panY = null; });
    $('ov-courses').addEventListener('click', function (e) { var pk = e.target.closest ? e.target.closest('[data-pick]') : null; if (pk) { SND.init(); SND.play('click'); townPick(pk.getAttribute('data-pick')); } else if (townSel && !(e.target.closest && e.target.closest('button'))) townPick(null); });
    $('courses').addEventListener('click', function (e) { var x = e.target.closest ? e.target.closest('[data-booth],[data-egg],[data-replay],[data-flip]') : null; if (x) { e.stopPropagation(); if (x.hasAttribute('data-flip')) { SND.init(); SND.play('click'); townUnder = !townUnder; townPick(x.getAttribute('data-flip')); } else if (x.hasAttribute('data-booth')) { SND.play('click'); booth(); } else if (x.hasAttribute('data-egg')) eggTap(x.getAttribute('data-egg'), x); else replay(x.getAttribute('data-replay'), x); return; } var b = e.target.closest ? e.target.closest('[data-course]') : null; if (!b || b.disabled) return; SND.init(); var c = COURSE_BY_ID[b.getAttribute('data-course')]; var held = S.paused[c.id]; delete S.paused[c.id]; save(); cut(c.slug, function () { newRun(c.id, held && typeof held.hole === 'number' ? held : null); }); });
    $('stamp').addEventListener('click', afterStamp);
    tap('b-boost', function () { ability('boost'); }); tap('b-hop', function () { ability('hop'); }); tap('b-brake', function () { ability('brake'); });
    tap('b-map', function () { var m = GFX.mode() === 'map'; GFX.setMode(m ? 'play' : 'map'); $('b-map').classList.toggle('on', !m); legend(m ? [] : (G.h.note || []).concat(hazards(G.h.world)), m ? 0 : 999); });
    tap('b-exit', function () {   // leave mid-run: the run is kept, and that place's card picks it up again at the start of this hole
      if (G.screen !== 'play' || !G.run) return; var r = G.run; r.strokes -= (G.h && G.h.strokes) || 0; delete r.mods; S.paused[r.course] = r; save();
      SND.play('click'); G.run = null; G.h = null; GFX.setMode('play'); courses();
    });
    tap('b-steady', function () { S.flags.steady = !S.flags.steady; save(); GFX.setSteady(S.flags.steady); SND.play('click'); $('b-steady').classList.toggle('on', S.flags.steady); $('b-steady').setAttribute('aria-label', S.flags.steady ? 'The deck is steady. Tap to let it roll' : 'Rip cord: steady the deck'); });
    GFX.setSteady(!!S.flags.steady);
    tap('b-snd', function () { SND.setMuted(!SND.isMuted()); $('b-snd').classList.toggle('off', SND.isMuted()); $('b-snd').setAttribute('aria-label', SND.isMuted() ? 'Sound is off' : 'Sound is on'); });
    window.addEventListener('keydown', function (e) { if (e.key === ' ') { if (G.screen === 'stamp') afterStamp(); else ability('boost'); e.preventDefault(); } else if (e.key === 'h') ability('hop'); else if (e.key === 'b') ability('brake'); else if (e.key === 'm' && G.screen === 'play') $('b-map').click(); });
    if (data && data.run && typeof data.run.hole === 'number' && COURSE_BY_ID[data.run.course]) newRun(data.run.course, data.run); else title(true);
    requestAnimationFrame(function (t) { G.last = t; frame(t); });
  }
  window.AH = { G: G, S: S, startBonus: startBonus, courses: courses, townPick: townPick, startHole: startHole, newRun: newRun, endRun: endRun, shoot: shoot, afterStamp: afterStamp, save: save };
  var hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(function () {
    var r = G.run; if (!r || G.screen !== 'play') return {};
    return { run: { course: r.course, seed: r.seed, hole: r.hole, spare: r.spare, tickets: r.tickets, owned: r.owned, strokes: r.strokes, aces: r.aces, earned: r.earned, lost: r.lost, news: r.news } };
  });
  if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
})();
