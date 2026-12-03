'use strict';
/* ===== core: rng, course generation, ball physics, par bot (no DOM, no three) ===== */
var T = { VOID: 0, GRASS: 1, SAND: 2, WATER: 3, BLOCK: 4, SLICK: 5 };
var BALL_R = 0.12, FRICTION = 3.0, VMAX = 10, REST = 0.78, MAX_BALLS = 32, PIN_R = 0.1;

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function passable(t) { return t === T.GRASS || t === T.SAND || t === T.SLICK; }

function baseMods() {
  return {
    cupR: 0.24, capture: 4.2, magnetR: 0, magnetK: 0, maxPower: 1, rubber: 0, homing: 0,
    skipper: false, sandProof: false, tilt: 0, split: 0, twin: 0, printer: 0, pinball: 0,
    encore: 0, jackpot: 0, laser: 0, boost: 0, hop: 0, brake: 0, coupon: 0
  };
}
function newBall(x, z, vx, vz, m) {
  return {
    x: x, z: z, vx: vx, vz: vz, alive: true, sunk: false, stopped: false, air: 0, airT: 0,
    banks: 0, stuck: 0, cool: 0, splits: m ? m.split : 0, rubber: m ? m.rubber : 0, inWater: false, delay: 0, spin: 0, gp: null
  };
}
function cellAt(w, x, z) {
  var i = Math.floor(x), j = Math.floor(z);
  if (i < 0 || j < 0 || i >= w.w || j >= w.h) return T.VOID;
  return w.cells[j * w.w + i];
}

/* a bar is either a windmill sweeper that spins, or a pinball flipper that snaps from a0 to a1 and eases back */
var BS = { a: 0, w: 0, dx: 0, vx: 0 };
function barState(b, t) {
  BS.dx = 0; BS.vx = 0;
  if (b.kind === 'slide') { BS.a = 0; BS.w = 0; BS.dx = b.amp * Math.sin(b.phase + b.speed * t); BS.vx = b.amp * b.speed * Math.cos(b.phase + b.speed * t); }   // a scenery flat on a track: it does not turn, it slides from side to side
  else if (b.kind === 'flip') {
    var P = b.period, u = ((t + b.off) % P + P) % P, d = b.a1 - b.a0;
    if (u < 0.1) { BS.a = b.a0 + d * (u / 0.1); BS.w = d / 0.1; }
    else if (u < 0.35) { BS.a = b.a1; BS.w = 0; }
    else if (u < 0.95) { BS.a = b.a1 - d * ((u - 0.35) / 0.6); BS.w = -d / 0.6; }
    else { BS.a = b.a0; BS.w = 0; }
  } else { BS.a = b.phase + b.speed * t; BS.w = b.speed; }
  return BS;
}

/* ---------- generation: stack hand-drawn set pieces (see holes.js) ----------
   cfg: { theme, hole (0-8), d (0..1), big, tight, plain, deck (the run's seed, so pieces are dealt across the nine holes without repeats) } */
var HL = (typeof module !== 'undefined' && typeof require === 'function') ? require('./holes.js') : { CHUNKS: CHUNKS, DECKS: DECKS, PIECES: PIECES };
var FLOW_V = 1.9, FLOW_K = 2.2, PUSH = 6, PXV = [0, 0, 0, -1, 1], PZV = [0, -1, 1, 0, 0], CW = 7;
/* height: a piece may lift its floor. LEV is one level; GRAV pulls a ball back down a ramp and out of the air; STEP is the lip a ball can roll over */
var LEV = 0.25, GRAV = 16, STEP = 0.07;
/* the Sun Deck rolls: a slow swell that leans the whole deck one way, then the other. rollAt is -1..1, and a moving ball feels ROLL_A of it sideways */
var ROLL_P = 7.5, ROLL_A = 1.0;
/* the Spires: wind in gusts. -1..1, calm for a while between each push */
function gustAt(w, t) { if (!w || !w.wind) return 0; var g = Math.sin(t * 0.9 + (w.seed % 7)); return g * g * g; }
function rollAt(w, t) { return w && w.roll ? Math.sin(t * 6.283185 / ROLL_P) : 0; }
/* floor height of cell (i, j) at depth z. A ramp cell runs from lo at its tee edge (j + 1) to hi at its cup edge (j) */
function cellFloor(w, i, j, z) {
  if (!w.lo || i < 0 || j < 0 || i >= w.w || j >= w.h) return 0;
  var k = j * w.w + i, a = w.lo[k], c = w.hi[k];
  return a === c ? a : a + (c - a) * clamp(j + 1 - z, 0, 1);
}
/* rolling ground: soft mounds (h above 0) and dips (h below 0) laid over the floor. Each is a round swell of radius r; the ball feels the lean of the ground under it */
var WELL_R = 3.1, WELL_G = 8.5, HILL_G = 13, HG = { x: 0, z: 0 };
function hillAt(w, x, z) {
  var hs = w.hills, y = 0; if (!hs) return 0;
  for (var q = 0; q < hs.length; q++) { var h = hs[q], dx = x - h.x, dz = z - h.z, u = (dx * dx + dz * dz) / (h.r * h.r); if (u < 1) y += h.h * (1 - u) * (1 - u); }
  return y;
}
function hillGrad(w, x, z) {
  var hs = w.hills; HG.x = HG.z = 0; if (!hs) return HG;
  for (var q = 0; q < hs.length; q++) { var h = hs[q], dx = x - h.x, dz = z - h.z, r2 = h.r * h.r, u = (dx * dx + dz * dz) / r2; if (u < 1) { var k = -4 * h.h * (1 - u) / r2; HG.x += k * dx; HG.z += k * dz; } }
  return HG;
}
function floorAt(w, x, z) { return (w.lo ? cellFloor(w, Math.floor(x), Math.floor(z), z) : 0) + (w.hills ? hillAt(w, x, z) : 0); }

/* the order a run meets a place's middle pieces: easy first, with a little shuffle */
function dealOrder(theme, deckSeed) {
  var rng = mulberry32((deckSeed ^ 0x51ed) | 0), mids = HL.DECKS[theme].mids.map(function (n) { return { n: n, k: HL.CHUNKS[n].d + rng() * 0.12 }; });
  mids.sort(function (x, y) { return x.k - y.k; });
  return mids.map(function (m) { return m.n; });
}
function pickPieces(cfg, seed, attempt) {
  if (cfg.pieces) return cfg.pieces.slice();
  if (cfg.plain) return ['tee', 'open', 'cupOpen'];
  var theme = cfg.theme || 'road', rng = mulberry32((seed ^ 0x2c1b) | 0), order = dealOrder(theme, cfg.deck === undefined ? seed : cfg.deck);
  var counts = cfg.counts || HL.PIECES, n = counts[cfg.hole] || 2, start = attempt * 3, i, out = [HL.DECKS[theme].tees ? HL.DECKS[theme].tees[0] : cfg.hole > 1 && rng() < 0.5 ? 'teeSide' : 'tee'], d = clamp(cfg.d, 0, 1), cup = 'cupOpen', best = 1e9;
  for (i = 0; i < cfg.hole; i++) start += counts[i];
  for (i = 0; i < n; i++) out.push(order[(start + i) % order.length]);
  HL.DECKS[theme].cups.forEach(function (c) { var sc = Math.abs(HL.CHUNKS[c].d - d * 0.6) + rng() * 0.2; if (sc < best) { best = sc; cup = c; } });
  out.push(cup); return out;
}
/* a mini game room, opened by a hidden cup. Skee-ball: one putt up the lane and over the lip; where the ball stops is the score */
/* the mini game rooms behind the hidden cups. One putt each. The score is the ring the ball drops into (`rings`), the painted band it comes to rest on (`zones`),
   or the pins it knocks down. Every room is drawn in the other dimension (theme 'void') */
var BONUS = {
  skee: ['tee', 'skeeLane', 'skeeTop'], pins: ['tee', 'pinLane', 'pinTop'], drop: ['tee', 'dropRamp', 'dropTop'],
  shuffle: ['tee', 'shufLane', 'shufTop'], rapids: ['tee', 'rapidsRun', 'rapidsTop'], jump: ['tee', 'jumpRun', 'jumpTop']
};
function bonusWorld(kind, seed) {
  if (!BONUS[kind]) kind = 'skee';
  var w = tryGen({ theme: 'road', hole: 0, d: 0, pieces: BONUS[kind], nomirror: true, plain: false, bonus: true }, 4242, 0); if (!w) return null;
  var c = w.cup, q, row; w.bonus = kind; w.theme = 'void'; w.tickets = []; w.cup2 = null; w.cup3 = null; w.prize = null; w.seed = seed; w.pins = []; w.racks = 0;
  var band = function (z0, z1, pts, x0, x1) { return { x0: x0 === undefined ? 2 : x0, x1: x1 === undefined ? w.w - 2 : x1, z0: z0, z1: z1, pts: pts }; }, cz = Math.floor(c.z);
  if (kind === 'skee') w.rings = [{ x: c.x, z: c.z + 1.05, r: 0.24, pts: 40 }, { x: c.x - 1.15, z: c.z + 0.25, r: 0.23, pts: 30 }, { x: c.x + 1.15, z: c.z + 0.25, r: 0.23, pts: 30 }, { x: c.x, z: c.z + 2.2, r: 0.3, pts: 20 }, { x: c.x - 1.25, z: c.z + 2.7, r: 0.31, pts: 10 }, { x: c.x + 1.25, z: c.z + 2.7, r: 0.31, pts: 10 }];
  else if (kind === 'pins') { for (row = 0; row < 4; row++) for (q = 0; q <= row; q++) w.pins.push({ x: c.x + (q - row / 2) * 0.5, z: c.z + 2.8 - row * 0.44, up: true, rack: 0 }); w.racks = 1; }
  else if (kind === 'drop') {   // the long drop: the tee stands on a high ledge; the ball rolls off and falls to a bullseye in the sand far below
    w.lo = new Float32Array(w.w * w.h); w.hi = new Float32Array(w.w * w.h); w.ledge = cz + 4;
    for (q = w.ledge * w.w; q < w.w * w.h; q++) w.lo[q] = w.hi[q] = 1.5;
    w.bull = { x: c.x, z: c.z, r: [0.7, 1.3, 1.9, 2.6], pts: [40, 30, 20, 10] };
  }
  else if (kind === 'shuffle') w.zones = [band(cz + 1, cz + 3, 40), band(cz + 3, cz + 5, 30), band(cz + 5, cz + 7, 20), band(cz + 7, cz + 9, 10)];
  else if (kind === 'rapids') w.zones = [band(cz, cz + 1, 10, 4, 5), band(cz, cz + 1, 30, 6, 7)];
  else if (kind === 'jump') w.zones = [band(cz + 1, cz + 2, 40), band(cz + 2, cz + 3, 30), band(cz + 3, cz + 4.2, 20), band(cz + 4.2, cz + 6, 10)];
  return w;
}
/* the Underside plays a hole from the other end: the whole green is turned end for end, the tee goes where the cup was and the cup where the tee was.
   Slopes and currents that ran toward the old cup now run toward the new tee, and a drop the ball used to roll off is now a wall to get round */
function flipWorld(w) {
  var W = w.w, H = w.h, i, j, t, PS = [0, 2, 1, 3, 4];
  [w.cells, w.push, w.jump, w.flow, w.lo, w.hi, w.diag].forEach(function (a) {
    if (!a) return;
    for (j = 0; j < (H >> 1); j++) for (i = 0; i < W; i++) { var p = j * W + i, q = (H - 1 - j) * W + i; t = a[p]; a[p] = a[q]; a[q] = t; }
  });
  for (i = 0; i < W * H; i++) { w.push[i] = PS[w.push[i]]; w.flow[i] = PS[w.flow[i]]; if (w.lo) { t = w.lo[i]; w.lo[i] = w.hi[i]; w.hi[i] = t; } }
  [w.bumpers, w.bars, w.pins, w.tickets, [w.tee, w.cup]].forEach(function (l) { l.forEach(function (o) { o.z = H - o.z; }); });
  w.bars.forEach(function (b) { if (b.kind === 'slide') return; if (b.kind === 'flip') { b.a0 = -b.a0; b.a1 = -b.a1; } else { b.speed = -b.speed; b.phase = -b.phase; } });
  w.pipes = w.pipes.map(function (p) { return { x: p.ox, z: H - p.oz, ox: p.x, oz: H - p.z, dx: 0, dz: -1 }; });
  t = w.tee; w.tee = w.cup; w.cup = t;
}
function genCourse(cfg, seed) {
  for (var a = 0; a < 14; a++) { var w = tryGen(cfg, (seed + a * 7919) | 0, a); if (w) return w; }
  return tryGen({ theme: cfg.theme, hole: 0, d: 0, plain: true }, 12345, 0);
}
/* build a world from a bottom-to-top list of piece names. Returns null if the cup cannot be reached or the par bot needs more than 7 */
function tryGen(cfg, seed, attempt) {
  var rng = mulberry32(seed), d = clamp(cfg.d, 0, 1), theme = cfg.theme || 'road', stack = pickPieces(cfg, seed, attempt || 0), i, r, c;
  var cw = HL.CHUNKS[stack[0]].rows[0].length || CW;   // set two's greens are eleven cells wide, so a hole can bend, fork and double back
  var W = cw + 2, H = 2; stack.forEach(function (n) { H += HL.CHUNKS[n].rows.length; });
  var cells = new Uint8Array(W * H), push = new Uint8Array(W * H), jump = new Uint8Array(W * H), flow = new Uint8Array(W * H);
  var lifted = stack.some(function (n) { return !!HL.CHUNKS[n].lift || /[muU]/.test(HL.CHUNKS[n].rows.join('')); }), diag = new Uint8Array(W * H), lo = lifted ? new Float32Array(W * H) : null, hi = lifted ? new Float32Array(W * H) : null;
  var world = { diag: diag, hills: null, lo: lo, hi: hi, w: W, h: H, cells: cells, push: push, jump: jump, flow: flow, bumpers: [], bars: [], pins: [], pipes: [], racks: 0, tee: null, cup: null, tickets: [], hole: cfg.hole, roll: cfg.roll || 0, big: !!cfg.big, seed: seed, theme: cfg.under ? (theme === 'road' ? 'under' : 'u_' + theme) : theme, base: theme, slip: cfg.slip || 1, pinW: cfg.pinW || 1.1, kick: cfg.kick || 1, wind: cfg.wind || 0, rush: cfg.rush || 1, grav: cfg.grav || 1, float: cfg.float || 0, back: !!cfg.back, pieces: stack };
  var zTop = H - 1, SW = { '<': '>', '>': '<', 'L': 'R', 'R': 'L', 'e': 'w', 'w': 'e', '5': '6', '6': '5', '8': '9', '9': '8' }, PU = { '^': 1, 'v': 2, '<': 3, '>': 4 }, FU = { 'n': 1, 's': 2, 'w': 3, 'e': 4 };
  for (var q = 0; q < stack.length; q++) {
    var ch = HL.CHUNKS[stack[q]], rows = ch.rows, mir = !cfg.plain && !cfg.nomirror && rng() < 0.5, off = rng() * 2.6, rack = -1, mouths = {};
    zTop -= rows.length;
    for (r = 0; r < rows.length; r++) for (c = 0; c < cw; c++) {
      var k = rows[r][mir ? cw - 1 - c : c]; if (mir && SW[k]) k = SW[k];
      if (k === ' ' || k === undefined) continue;
      var gi = 1 + c, gj = zTop + r, id = gj * W + gi, cx = gi + 0.5, cz = gj + 0.5;
      cells[id] = k === '#' ? T.BLOCK : k === '~' ? T.WATER : k === ':' ? T.SAND : k === '=' ? T.SLICK : T.GRASS;
      if (PU[k]) push[id] = PU[k];
      else if (FU[k]) flow[id] = FU[k];
      else if (k === 'J') jump[id] = 1;
      else if (k >= '5' && k <= '9' && k !== '7') diag[id] = k === '5' ? 1 : k === '6' ? 2 : k === '8' ? 3 : 4;
      else if (k === 'm' || k === 'u') (world.hills = world.hills || []).push({ x: cx, z: cz, r: k === 'm' ? 1.7 : 1.9, h: k === 'm' ? 0.3 : -0.3 });
      else if (k === 'b') world.bumpers.push({ x: cx, z: cz, r: 0.3 });
      else if (k === 'o') world.bumpers.push({ x: cx, z: cz, r: 0.14 });
      else if (k === 'k') world.bumpers.push({ x: cx, z: cz, r: 0.44, rock: true });
      else if (k === 'G') { world.bumpers.push({ x: cx, z: cz, r: 0.46, rock: true, moon: true }); (world.wells = world.wells || []).push({ x: cx, z: cz, R: WELL_R, g: WELL_G }); }   // a moon: solid, and it pulls a moving ball toward it   // a boulder: round, and it does not kick
      else if (k === '+') world.bars.push({ kind: 'spin', x: cx, z: cz, lo: -1.2, hi: 1.2, hw: 0.08, phase: rng() * 6.28, speed: (rng() < 0.5 ? -1 : 1) * (1.1 + 0.9 * d) });
      else if (k === 'S') world.bars.push({ kind: 'slide', x: cx, z: cz, lo: -1, hi: 1, hw: 0.11, amp: 1.5, phase: rng() * 6.28, speed: 0.75 + 0.45 * d });
      else if (k === 'L') world.bars.push({ kind: 'flip', x: gi + 0.05, z: cz, lo: 0, hi: 1.15, hw: 0.09, a0: -0.5, a1: 0.45, period: 2.6, off: off });
      else if (k === 'R') world.bars.push({ kind: 'flip', x: gi + 0.95, z: cz, lo: 0, hi: 1.15, hw: 0.09, a0: Math.PI + 0.5, a1: Math.PI - 0.45, period: 2.6, off: off });
      else if (k === 'i') { if (rack < 0) rack = world.racks++; world.pins.push({ x: cx, z: cz, up: true, rack: rack }); }
      else if (k === 'I') { var rk = world.racks++; for (var row = 0; row < 3; row++) for (var e = 0; e <= row; e++) world.pins.push({ x: cx + (e - row / 2) * 0.32, z: cz + 0.3 - 0.3 * row, up: true, rack: rk }); }
      else if (k === 't') world.tickets.push({ x: cx, z: cz, got: false });
      else if (k === 'T') world.tee = { x: cx, z: cz };
      else if (k === 'O') world.cup = { x: cx, z: cz };
      else if (k === 'U') { world.cup = { x: cx, z: cz }; (world.hills = world.hills || []).push({ x: cx, z: cz, r: 1.6, h: -0.18 }); }
      else if (k >= '1' && k <= '4') mouths[k] = { x: cx, z: cz };
    }
    /* lift rows: '0'-'9' a flat floor that many levels up; 'a'-'d' a ramp rising 1-4 levels toward the cup from the floor just below it; 'A'-'D' a ramp falling */
    if (ch.lift) for (c = 0; c < cw; c++) for (r = rows.length - 1; r >= 0; r--) {
      var lk = ch.lift[r][mir ? cw - 1 - c : c], li = (zTop + r) * W + 1 + c, below = r < rows.length - 1 ? hi[li + W] : 0;
      if (lk >= '0' && lk <= '9') lo[li] = hi[li] = (lk.charCodeAt(0) - 48) * LEV;
      else if (lk >= 'a' && lk <= 'd') { lo[li] = below; hi[li] = below + (lk.charCodeAt(0) - 96) * LEV; }
      else if (lk >= 'A' && lk <= 'D') { lo[li] = below; hi[li] = Math.max(0, below - (lk.charCodeAt(0) - 64) * LEV); }
    }
    [['1', '2'], ['3', '4']].forEach(function (pr) {
      var a = mouths[pr[0]], b = mouths[pr[1]]; if (!a || !b) return;
      var o = (ch.out && ch.out[pr[1]]) || [0, -1], ox = o[0] * (mir ? -1 : 1), oz = o[1], ol = Math.hypot(ox, oz) || 1;
      world.pipes.push({ x: a.x, z: a.z, ox: b.x, oz: b.z, dx: ox / ol, dz: oz / ol });
    });
  }
  if (!world.tee || !world.cup) return null;
  /* round rooms: where a place asks for it (`round` on its deck), every outside corner of the green is swept into a quarter circle, two cells across where
     the room is big enough and one where it is not. `cut` marks the cells a curve passes through; the ball banks off the curve, not the square corner */
  world.cut = new Uint8Array(W * H); world.fillets = [];
  if (HL.DECKS[theme] && HL.DECKS[theme].round && !cfg.bonus) {
    var vd = function (a, b) { return a < 0 || b < 0 || a >= W || b >= H || cells[b * W + a] === T.VOID; };
    var plain = function (a, b) { var q2 = b * W + a; return !vd(a, b) && cells[q2] === T.GRASS && !push[q2] && !flow[q2] && !jump[q2] && !diag[q2] && !world.cut[q2] && (!lo || lo[q2] === hi[q2]); };
    var things = world.bumpers.concat(world.pins, world.tickets, world.bars, [world.tee, world.cup]); world.pipes.forEach(function (p) { things.push(p, { x: p.ox, z: p.oz }); });
    for (var fj = 0; fj < H; fj++) for (var fi = 0; fi < W; fi++) [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (sg) {
      var sx = sg[0], sz = sg[1], dx = -sx, dz = -sz;
      for (var rho = 2; rho >= 1; rho--) {
        var ok = true, a, b;
        for (a = 0; a < rho && ok; a++) { if (!vd(fi + a * dx, fj + sz) || !vd(fi + sx, fj + a * dz) || vd(fi + rho * dx, fj + a * dz) || vd(fi + a * dx, fj + rho * dz)) ok = false; for (b = 0; b < rho && ok; b++) if (!plain(fi + a * dx, fj + b * dz)) ok = false; }
        if (!ok) continue;
        var kx = dx > 0 ? fi : fi + 1, kz = dz > 0 ? fj : fj + 1, x0 = Math.min(kx, kx + dx * rho), x1 = Math.max(kx, kx + dx * rho), z0 = Math.min(kz, kz + dz * rho), z1 = Math.max(kz, kz + dz * rho);
        if (things.some(function (o) { return o.x > x0 - 0.2 && o.x < x1 + 0.2 && o.z > z0 - 0.2 && o.z < z1 + 0.2 && Math.hypot(o.x - (kx + dx * rho), o.z - (kz + dz * rho)) > rho - 0.75; })) continue;
        for (a = 0; a < rho; a++) for (b = 0; b < rho; b++) world.cut[(fj + b * dz) * W + fi + a * dx] = 1;
        world.fillets.push({ x: kx, z: kz, cx: kx + dx * rho, cz: kz + dz * rho, r: rho, dx: dx, dz: dz });
        break;
      }
    });
  }
  if (cfg.back) flipWorld(world);
  world.dist = bfs(world);
  if (world.dist[Math.floor(world.tee.z) * W + Math.floor(world.tee.x)] > 1e8 && !cfg.bonus) return null;
  // prize holes get a second, smaller cup off the main line near the far end. The par bot ignores it
  if (cfg.cup2) {
    var best2 = null, bs2 = -1;
    for (var cj = 1; cj < H - 1; cj++) for (var ci = 1; ci < W - 1; ci++) {
      var cid = cj * W + ci, dd = world.dist[cid]; if (cells[cid] !== T.GRASS || push[cid] || flow[cid] || jump[cid] || diag[cid] || world.cut[cid] || dd < 3 || dd > 7 || Math.abs(hillAt(world, ci + 0.5, cj + 0.5)) > 0.02) continue;
      var x2 = ci + 0.5, z2 = cj + 0.5, okc = true;
      world.bumpers.forEach(function (b) { if (Math.hypot(b.x - x2, b.z - z2) < b.r + 0.5) okc = false; }); world.pins.forEach(function (p) { if (Math.hypot(p.x - x2, p.z - z2) < 0.5) okc = false; });
      world.pipes.forEach(function (p) { if (Math.hypot(p.x - x2, p.z - z2) < 0.9 || Math.hypot(p.ox - x2, p.oz - z2) < 0.9) okc = false; });
      var sc2 = Math.hypot(x2 - world.tee.x, z2 - world.tee.z) + Math.abs(x2 - world.cup.x) * 0.8 + rng() * 0.5; if (okc && sc2 > bs2) { bs2 = sc2; best2 = { x: x2, z: z2, r: 0.2 }; }
    }
    world.cup2 = best2;
  }
  // a prize on the green takes the place of one of the tickets the pieces put on their risky lines
  if (cfg.pick && world.tickets.length) { var tk0 = world.tickets.shift(); world.prize = { x: tk0.x, z: tk0.z, got: false }; }
  // a few loose tickets on top of the ones the pieces place on their risky lines
  var nT = 3 + (world.big ? 2 : 0), tries = 0;
  while (world.tickets.length < nT && tries++ < 200) {
    var ti = Math.floor(rng() * W), tj = Math.floor(rng() * H), tid = tj * W + ti;
    if (cells[tid] !== T.GRASS || push[tid] || flow[tid] || jump[tid] || diag[tid] || world.cut[tid] || world.dist[tid] > 1e8) continue;
    var tx = ti + 0.3 + rng() * 0.4, tz = tj + 0.3 + rng() * 0.4, ok = Math.hypot(tx - world.tee.x, tz - world.tee.z) > 0.9 && Math.hypot(tx - world.cup.x, tz - world.cup.z) > 0.7;
    world.tickets.forEach(function (t) { if (Math.hypot(t.x - tx, t.z - tz) < 1.1) ok = false; });
    world.bumpers.forEach(function (b) { if (Math.hypot(b.x - tx, b.z - tz) < b.r + 0.3) ok = false; });
    world.pins.forEach(function (p) { if (Math.hypot(p.x - tx, p.z - tz) < 0.35) ok = false; });
    world.pipes.forEach(function (p) { if (Math.hypot(p.x - tx, p.z - tz) < 0.6 || Math.hypot(p.ox - tx, p.oz - tz) < 0.6) ok = false; });
    if (ok) world.tickets.push({ x: tx, z: tz, got: false });
  }
  // one hole in every run hides a third cup: small, unmarked, tucked into a corner well off the line. The par bot ignores it
  if (cfg.cup3) {
    var best3 = null, bs3 = -1;
    for (var hj = 1; hj < H - 1; hj++) for (var hi3 = 0; hi3 < W; hi3++) {
      var hid = hj * W + hi3; if (cells[hid] !== T.GRASS || push[hid] || flow[hid] || jump[hid] || diag[hid] || world.cut[hid] || Math.abs(hillAt(world, hi3 + 0.5, hj + 0.5)) > 0.02 || world.dist[hid] > 1e8 || (lo && lo[hid] !== hi[hid])) continue;
      var x3 = hi3 + 0.5, z3 = hj + 0.5, ok3 = Math.hypot(x3 - world.tee.x, z3 - world.tee.z) > 2 && Math.hypot(x3 - world.cup.x, z3 - world.cup.z) > 2 && !(world.cup2 && Math.hypot(x3 - world.cup2.x, z3 - world.cup2.z) < 1.5) && !(world.prize && Math.hypot(x3 - world.prize.x, z3 - world.prize.z) < 1);
      world.bumpers.forEach(function (b) { if (Math.hypot(b.x - x3, b.z - z3) < b.r + 0.5) ok3 = false; }); world.pins.forEach(function (p) { if (Math.hypot(p.x - x3, p.z - z3) < 0.5) ok3 = false; });
      world.pipes.forEach(function (p) { if (Math.hypot(p.x - x3, p.z - z3) < 0.9 || Math.hypot(p.ox - x3, p.oz - z3) < 0.9) ok3 = false; });
      world.tickets.forEach(function (t) { if (Math.hypot(t.x - x3, t.z - z3) < 0.6) ok3 = false; });
      if (!ok3) continue;
      var walls3 = 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (o) { var ni = hi3 + o[0], nj = hj + o[1], nc = ni < 0 || ni >= W ? T.VOID : cells[nj * W + ni]; if (nc === T.VOID || nc === T.WALL) walls3++; });
      var sc3 = walls3 * 2 + Math.abs(x3 - world.cup.x) * 0.3 + rng() * 1.5; if (sc3 > bs3) { bs3 = sc3; best3 = { x: x3 + (rng() - 0.5) * 0.3, z: z3 + (rng() - 0.5) * 0.3, r: 0.17 }; }
    }
    world.cup3 = best3;
  }
  var bot = botPlay(world);
  if (bot > 7 && !cfg.bonus) return null;
  world.bot = bot;
  world.par = clamp(bot + (cfg.tight ? 0 : 1) + (!cfg.tight && stack.length >= (cfg.ease >= 2 ? 4 : 5) ? 1 : 0), 2, 8);   // the bot is a careful player with perfect sight; people get a stroke more, and one more on long holes
  return world;
}

function bfs(w) {
  var W = w.w, H = w.h, dist = new Float32Array(W * H).fill(1e9), q = [], ci = Math.floor(w.cup.x), cj = Math.floor(w.cup.z), rev = {}, n, i, j;
  function link(to, from) { (rev[to] = rev[to] || []).push(from); }   // standing on `from` can put the ball on `to`
  (w.pipes || []).forEach(function (p) { link(Math.floor(p.oz) * W + Math.floor(p.ox), Math.floor(p.z) * W + Math.floor(p.x)); });
  if (w.jump) for (j = 3; j < H; j++) for (i = 0; i < W; i++) if (w.jump[j * W + i]) { link((j - 2) * W + i, j * W + i); link((j - 3) * W + i, j * W + i); }
  // a ramp whose top edge drops away launches the ball: it can land one to three cells on
  if (w.lo) for (j = 3; j < H; j++) for (i = 0; i < W; i++) { var rk = j * W + i; if (w.hi[rk] > w.lo[rk] && cellFloor(w, i, j - 1, j) < w.hi[rk] - STEP) for (n = 1; n <= 3; n++) link((j - n) * W + i, rk); }
  // can a ball roll from cell a onto its neighbour b? Not up a step it would hit as a wall
  function edge(k, dx, dz) { if (!w.lo) return 0; return dz < 0 ? w.hi[k] : dz > 0 ? w.lo[k] : (w.lo[k] + w.hi[k]) / 2; }
  function rolls(a, b, dx, dz) { return edge(b, -dx, -dz) <= edge(a, dx, dz) + STEP; }
  dist[cj * W + ci] = 0; q.push(cj * W + ci);
  for (var h = 0; h < q.length; h++) {
    var k = q[h], nb = [[1, 0], [-1, 0], [0, 1], [0, -1]]; i = k % W; j = (k - i) / W;
    for (n = 0; n < 4; n++) {
      var a = i + nb[n][0], b = j + nb[n][1];
      if (a < 0 || b < 0 || a >= W || b >= H) continue;
      if ((passable(w.cells[b * W + a]) || (w.float && w.cells[b * W + a] === T.WATER)) && dist[b * W + a] > 1e8 && rolls(b * W + a, k, -nb[n][0], -nb[n][1])) { dist[b * W + a] = dist[k] + 1; q.push(b * W + a); }
    }
    if (rev[k] && passable(w.cells[k])) for (n = 0; n < rev[k].length; n++) if (dist[rev[k][n]] > 1e8 && passable(w.cells[rev[k][n]])) { dist[rev[k][n]] = dist[k] + 1; q.push(rev[k][n]); }
  }
  return dist;
}

/* geodesic-ish distance from a point to the cup */
function fieldAt(w, x, z) {
  var i = Math.floor(x), j = Math.floor(z), ci = Math.floor(w.cup.x), cj = Math.floor(w.cup.z), best = 1e9;
  for (var b = j - 1; b <= j + 1; b++) for (var a = i - 1; a <= i + 1; a++) {
    if (a < 0 || b < 0 || a >= w.w || b >= w.h) continue;
    if (Math.abs(a - i) + Math.abs(b - j) > 1) continue;
    var dd = w.dist[b * w.w + a]; if (dd > 1e8) continue;
    var v = (a === ci && b === cj) ? Math.hypot(x - w.cup.x, z - w.cup.z) : dd + Math.hypot(x - (a + 0.5), z - (b + 0.5));
    if (v < best) best = v;
  }
  return best;
}

/* ---------- physics ---------- */
function bounce(ctx, b, nx, nz, svx, svz, kind) {
  var m = ctx.mods, rvx = b.vx - svx, rvz = b.vz - svz, vn = rvx * nx + rvz * nz;
  if (vn >= 0) return;
  var hard = -vn > 0.6, e = kind === 'bumper' ? 1 : kind === 'pinb' ? 0.5 : REST;
  if (kind === 'wall' && hard && b.rubber > 0) { e = 1.15; b.rubber--; }
  rvx -= (1 + e) * vn * nx; rvz -= (1 + e) * vn * nz;
  b.vx = rvx + svx; b.vz = rvz + svz;
  var s = Math.hypot(b.vx, b.vz);
  if (kind === 'bumper') {
    var k = Math.min(VMAX * 1.3, Math.max(s * 1.05, (4.5 + m.pinball * 1.5) * (ctx.world.kick || 1)));   // kick: the live bumpers of the Dead Channel
    if (s > 1e-6) { b.vx *= k / s; b.vz *= k / s; s = k; }
  }
  if (!hard) return;
  if (ctx.ghost) { if (kind === 'wall') b.banks++; return; }
  ctx.events.push({ type: kind === 'wall' ? 'bank' : kind, x: b.x, z: b.z, s: -vn });
  if (kind !== 'wall') return;
  b.banks++;
  var cup = ctx.world.cup, tx = cup.x - b.x, tz = cup.z - b.z, tl = Math.hypot(tx, tz) || 1;
  function steer(dx, dz) {
    var l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    var dn = dx * nx + dz * nz;
    if (dn < 0.12) { dx += nx * (0.12 - dn); dz += nz * (0.12 - dn); l = Math.hypot(dx, dz); dx /= l; dz /= l; }
    return [dx, dz];
  }
  if (m.homing > 0 && s > 0.1) {
    var f = Math.min(0.75, 0.25 * m.homing);
    var hd = steer(b.vx / s * (1 - f) + tx / tl * f, b.vz / s * (1 - f) + tz / tl * f);
    b.vx = hd[0] * s; b.vz = hd[1] * s;
  }
  if (b.splits > 0 && ctx.count() < MAX_BALLS && s > 0.5) {
    b.splits--;
    var ca = Math.cos(0.24), sa = Math.sin(0.24), ux = b.vx / s, uz = b.vz / s;
    var d1 = steer(ux * ca - uz * sa, ux * sa + uz * ca), d2 = steer(ux * ca + uz * sa, -ux * sa + uz * ca);
    var nb = newBall(b.x, b.z, d2[0] * s, d2[1] * s, null);
    nb.splits = b.splits; nb.rubber = b.rubber; nb.banks = b.banks;
    b.vx = d1[0] * s; b.vz = d1[1] * s;
    ctx.newBalls.push(nb);
    ctx.events.push({ type: 'split', x: b.x, z: b.z });
  }
}

/* sweepers and flippers against one ball. Also run on balls at rest, so a moving arm shoves a waiting ball instead of passing through it.
   Returns true if an arm touched the ball */
function hitBars(ctx, b) {
  var w = ctx.world, R = BALL_R, i, hit = false;
  for (i = 0; i < w.bars.length; i++) {
    var ba = w.bars[i], st = barState(ba, ctx.t), svx = st.vx, rx = b.x - ba.x - st.dx, rz = b.z - ba.z, reach = Math.max(-ba.lo, ba.hi) + R + 0.1;
    if (rx * rx + rz * rz > reach * reach) continue;
    var ca = Math.cos(st.a), sa = Math.sin(st.a), om = st.w;
    var lx = rx * ca + rz * sa, lz = -rx * sa + rz * ca;
    var qx = clamp(lx, ba.lo, ba.hi), qz = clamp(lz, -ba.hw, ba.hw), fx = lx - qx, fz = lz - qz, fd = Math.hypot(fx, fz);
    if (fd >= R) continue;
    var nlx, nlz, pn;
    if (fd > 1e-6) { nlx = fx / fd; nlz = fz / fd; pn = R - fd; } else { nlx = 0; nlz = lz >= 0 ? 1 : -1; pn = R + ba.hw - Math.abs(lz); }
    var wnx = nlx * ca - nlz * sa, wnz = nlx * sa + nlz * ca;
    b.x += wnx * pn; b.z += wnz * pn;
    bounce(ctx, b, wnx, wnz, svx - om * rz, om * rx, 'bar'); hit = true;
  }
  return hit;
}

function stepBall(ctx, b, dt) {
  if (!b.alive || b.sunk || b.stopped) return;
  var w = ctx.world, m = ctx.mods, cup = w.cup, R = BALL_R;
  var fly = !!b.fly, air = b.air > 0 || fly, sp = Math.hypot(b.vx, b.vz), ct = cellAt(w, b.x, b.z), slope = 0;
  if (w.lo) { var sk = Math.floor(b.z) * w.w + Math.floor(b.x); if (b.y === undefined) b.y = floorAt(w, b.x, b.z); if (sk >= 0 && sk < w.lo.length) slope = w.hi[sk] - w.lo[sk]; }
  var dx = cup.x - b.x, dz = cup.z - b.z, dc = Math.hypot(dx, dz) || 1e-6, pulled = false, pu = 0, i, j, lean = 0;
  if (!air) {
    var fr = FRICTION * ((ct === T.SAND && !m.sandProof) ? 4.5 : ct === T.SLICK ? 0.35 : 1) * (ct === T.WATER ? (b.flt ? 0.12 : 1.5) : 1) * (w.slip || 1);   // slip: the wet streets of the Underside
    if (sp > 0) { var ns = Math.max(0, sp - fr * dt); b.vx *= ns / sp; b.vz *= ns / sp; sp = ns; }
    if (m.tilt > 0 && sp > 0.05) { b.vx += dx / dc * m.tilt * dt; b.vz += dz / dc * m.tilt * dt; }
    if (m.magnetR > 0 && dc < m.magnetR) {
      var k = m.magnetK * (1 - dc / m.magnetR);
      if (sp > 0.05 || k > fr) { b.vx += dx / dc * k * dt; b.vz += dz / dc * k * dt; pulled = k > fr; }
    }
    if (w.wind && sp > 0.05) b.vx += gustAt(w, ctx.t) * w.wind * dt;
    if (w.roll && sp > 0.05) b.vx += rollAt(w, ctx.t) * ROLL_A * w.roll * dt;
    pu = w.push ? w.push[Math.floor(b.z) * w.w + Math.floor(b.x)] | 0 : 0;
    if (pu) { b.vx += PXV[pu] * PUSH * dt; b.vz += PZV[pu] * PUSH * dt; }
    var fw = w.flow ? w.flow[Math.floor(b.z) * w.w + Math.floor(b.x)] | 0 : 0;
    if (fw) {   // a current: the shallow channel carries the ball along at its own pace, even from rest
      var fv = FLOW_V * (w.rush || 1);   // rush: the Night Garden's currents run faster
      b.vx += (PXV[fw] * fv - b.vx) * FLOW_K * dt; b.vz += (PZV[fw] * fv - b.vz) * FLOW_K * dt; pu = pu || fw;
      if (b.flow !== fw && !ctx.ghost) ctx.events.push({ type: 'flow', x: b.x, z: b.z, dir: fw });
    }
    b.flow = fw;
    if (w.hills) { var hg = hillGrad(w, b.x, b.z); lean = HILL_G * (w.grav || 1) * Math.hypot(hg.x, hg.z); b.vx -= HILL_G * (w.grav || 1) * hg.x * dt; b.vz -= HILL_G * (w.grav || 1) * hg.z * dt; }   // rolling ground: downhill, whichever way that is
    if (w.wells && Math.hypot(b.vx, b.vz) > 0.45) for (var wi = 0; wi < w.wells.length; wi++) {   // gravity wells: a moving ball is bent toward a moon, harder the closer it passes. A ball at rest is left alone
      var gw = w.wells[wi], gdx = gw.x - b.x, gdz = gw.z - b.z, gd = Math.hypot(gdx, gdz);
      if (gd < gw.R && gd > 0.2) { var ga = gw.g * (1 - gd / gw.R); b.vx += gdx / gd * ga * dt; b.vz += gdz / gd * ga * dt; }
    }
    if (slope) b.vz += GRAV * (w.grav || 1) * slope * dt;   // a ramp rolls the ball back toward the tee unless it has the speed to climb
  } else if (fly) {
    // off a ledge or a ramp lip: fall under gravity until the floor comes up
  } else {
    b.air -= dt;
    if (b.air <= 0) { if (ct === T.BLOCK) b.air = 0.04; else { b.air = 0; if (!ctx.ghost) ctx.events.push({ type: 'land', x: b.x, z: b.z }); } }
    air = b.air > 0;
  }
  b.x += b.vx * dt; b.z += b.vz * dt;

  if (!air) {
    dx = cup.x - b.x; dz = cup.z - b.z; dc = Math.hypot(dx, dz) || 1e-6;
    if (dc < m.cupR) {
      sp = Math.hypot(b.vx, b.vz);
      if (sp < m.capture) { b.sunk = true; b.vx = b.vz = 0; if (!ctx.ghost) ctx.events.push({ type: 'sink', x: b.x, z: b.z, banks: b.banks }); return; }
      b.vx += dx / dc * 14 * dt; b.vz += dz / dc * 14 * dt; b.vx *= 1 - 2.5 * dt; b.vz *= 1 - 2.5 * dt;
    }
    if (!ctx.ghost && w.cup2 && Math.abs(b.x - w.cup2.x) < 0.3 && Math.hypot(b.x - w.cup2.x, b.z - w.cup2.z) < w.cup2.r && Math.hypot(b.vx, b.vz) < m.capture) { b.sunk = true; b.vx = b.vz = 0; ctx.events.push({ type: 'sink', x: b.x, z: b.z, banks: b.banks, alt: true }); return; }
    if (!ctx.ghost && w.cup3 && Math.abs(b.x - w.cup3.x) < 0.3 && Math.hypot(b.x - w.cup3.x, b.z - w.cup3.z) < w.cup3.r && Math.hypot(b.vx, b.vz) < m.capture) { b.sunk = true; b.vx = b.vz = 0; ctx.events.push({ type: 'sink', x: b.x, z: b.z, banks: b.banks, hid: true }); return; }
    if (!ctx.ghost && w.rings) for (var rq = 0; rq < w.rings.length; rq++) { var rg = w.rings[rq]; if (Math.abs(b.x - rg.x) < 0.6 && Math.hypot(b.x - rg.x, b.z - rg.z) < rg.r && !b.fly && Math.hypot(b.vx, b.vz) < m.capture * (rg.k || 1.5)) { b.sunk = true; b.vx = b.vz = 0; ctx.events.push({ type: 'sink', x: b.x, z: b.z, banks: b.banks, ring: rg.pts }); return; } }
  }
  // grid: face contacts first, then corners (avoids seam snags)
  var i0 = Math.floor(b.x), j0 = Math.floor(b.z), hy0 = w.hills ? hillAt(w, b.x, b.z) : 0;   // rolling ground is not a step: a ball down in a hollow is still on its own floor
  for (var pass = 0; pass < 2; pass++) {
    for (j = j0 - 1; j <= j0 + 1; j++) for (i = i0 - 1; i <= i0 + 1; i++) {
      var c = (i < 0 || j < 0 || i >= w.w || j >= w.h) ? T.VOID : w.cells[j * w.w + i];
      if (!(c === T.VOID || (c === T.BLOCK && !(b.air > 0) && !(fly && b.y > cellFloor(w, i, j, b.z) + 0.42)) || (w.lo && cellFloor(w, i, j, clamp(b.z, j, j + 1)) > b.y - hy0 + STEP))) continue;
      var inX = b.x >= i && b.x <= i + 1, inZ = b.z >= j && b.z <= j + 1;
      if (pass === 0 ? !(inX || inZ) : (inX || inZ)) continue;
      var px = clamp(b.x, i, i + 1), pz = clamp(b.z, j, j + 1), ex = b.x - px, ez = b.z - pz, d2 = ex * ex + ez * ez;
      if (d2 >= R * R) continue;
      var nx, nz, pen;
      if (d2 > 1e-12) { var dd = Math.sqrt(d2); nx = ex / dd; nz = ez / dd; pen = R - dd; }
      else {
        var l = b.x - i, r = i + 1 - b.x, u = b.z - j, dn = j + 1 - b.z, mn = Math.min(l, r, u, dn);
        if (mn === l) { nx = -1; nz = 0; pen = l + R; } else if (mn === r) { nx = 1; nz = 0; pen = r + R; }
        else if (mn === u) { nx = 0; nz = -1; pen = u + R; } else { nx = 0; nz = 1; pen = dn + R; }
      }
      b.x += nx * pen; b.z += nz * pen;
      bounce(ctx, b, nx, nz, 0, 0, 'wall');
    }
  }
  // a cut corner: half the cell is solid, and the ball banks off the slanted face
  if (w.diag) for (j = j0 - 1; j <= j0 + 1; j++) for (i = i0 - 1; i <= i0 + 1; i++) {
    var dg = (i < 0 || j < 0 || i >= w.w || j >= w.h) ? 0 : w.diag[j * w.w + i]; if (!dg) continue;
    var kx = dg === 1 || dg === 3 ? 1 : -1, kz = dg < 3 ? 1 : -1, ax = kx > 0 ? i + 1 : i, az = kz > 0 ? j : j + 1;   // the face runs from (ax, az) to (ax - kx, az + kz); (kx, kz) points at the open half
    var tq = clamp(((b.x - ax) * -kx + (b.z - az) * kz) / 2, 0, 1), qx = ax - kx * tq, qz = az + kz * tq, sx = b.x - qx, sz = b.z - qz, sd = Math.hypot(sx, sz), sg = ((b.x - ax) * kx + (b.z - az) * kz) * 0.7071;
    if (sg < 0 && b.x > i && b.x < i + 1 && b.z > j && b.z < j + 1) { b.x += kx * 0.7071 * (R - sg); b.z += kz * 0.7071 * (R - sg); bounce(ctx, b, kx * 0.7071, kz * 0.7071, 0, 0, 'wall'); }
    else if (sd < R && sd > 1e-9 && sg >= 0) { b.x += sx / sd * (R - sd); b.z += sz / sd * (R - sd); bounce(ctx, b, sx / sd, sz / sd, 0, 0, 'wall'); }
  }
  // a rounded corner: the ball stays inside the quarter circle
  if (w.fillets) for (i = 0; i < w.fillets.length; i++) {
    var fl2 = w.fillets[i], fx = b.x - fl2.cx, fz = b.z - fl2.cz; if (fx * fl2.dx >= 0 || fz * fl2.dz >= 0 || Math.abs(fx) > fl2.r + R || Math.abs(fz) > fl2.r + R) continue;
    var fd = Math.hypot(fx, fz); if (fd <= fl2.r - R) continue;
    b.x -= fx / fd * (fd - (fl2.r - R)); b.z -= fz / fd * (fd - (fl2.r - R)); bounce(ctx, b, -fx / fd, -fz / fd, 0, 0, 'wall');
  }
  if (w.lo) {
    // height: stay on the floor, leave it at a ledge or a ramp lip, fall, land
    var fl = floorAt(w, b.x, b.z);
    if (b.fly) {
      b.vy -= GRAV * (w.grav || 1) * dt; b.y += b.vy * dt;   // grav: under the Black Sun a ball hangs in the air longer
      if (b.y <= fl) { b.y = fl; b.fly = false; b.vy = 0; b.vx *= 0.88; b.vz *= 0.88; air = b.air > 0; if (!ctx.ghost) ctx.events.push({ type: 'land', x: b.x, z: b.z }); }
    } else if (fl < b.y - STEP * 0.5) { b.fly = true; air = true; if (!ctx.ghost) ctx.events.push({ type: 'fly', x: b.x, z: b.z }); }
    else { var sl2 = w.hi[Math.floor(b.z) * w.w + Math.floor(b.x)] - w.lo[Math.floor(b.z) * w.w + Math.floor(b.x)]; b.y = fl; b.vy = -b.vz * (sl2 || 0); }
  }
  if (!air) {
    var s2 = Math.hypot(b.vx, b.vz);
    if (b.cool > 0) b.cool -= dt;
    else if (w.pipes) for (i = 0; i < w.pipes.length; i++) {
      var pp = w.pipes[i]; if (Math.abs(b.x - pp.x) > 0.3 || Math.abs(b.z - pp.z) > 0.3 || Math.hypot(b.x - pp.x, b.z - pp.z) > 0.3) continue;
      if (!ctx.ghost) ctx.events.push({ type: 'pipe', x: pp.x, z: pp.z, ox: pp.ox, oz: pp.oz });
      s2 = clamp(s2 * 0.85, 3.2, 6.5); b.x = pp.ox; b.z = pp.oz; b.vx = pp.dx * s2; b.vz = pp.dz * s2; b.cool = 0.4; break;
    }
    if (w.jump && s2 > 2.5 && w.jump[Math.floor(b.z) * w.w + Math.floor(b.x)]) { b.air = b.airT = 0.5; if (!ctx.ghost) ctx.events.push({ type: 'jump', x: b.x, z: b.z }); }
    for (i = 0; i < w.bumpers.length; i++) {
      var u2 = w.bumpers[i], bx = b.x - u2.x, bz = b.z - u2.z, bd = Math.hypot(bx, bz);
      if (bd < u2.r + R && bd > 1e-6) {
        b.x += bx / bd * (u2.r + R - bd); b.z += bz / bd * (u2.r + R - bd);
        bounce(ctx, b, bx / bd, bz / bd, 0, 0, u2.rock ? 'wall' : 'bumper');
      }
    }
    hitBars(ctx, b);
    var pins = w.pins;
    for (i = 0; i < pins.length; i++) {
      var pin = pins[i]; if (!pin.up) continue;
      var gx = b.x - pin.x, gz = b.z - pin.z; if (gx > 0.3 || gx < -0.3 || gz > 0.3 || gz < -0.3) continue;
      var gd = Math.hypot(gx, gz); if (gd >= PIN_R + R || gd < 1e-6) continue;
      var gnx = gx / gd, gnz = gz / gd, gvn = b.vx * gnx + b.vz * gnz; if (gvn >= 0) continue;
      var gs = Math.hypot(b.vx, b.vz);
      if (gs > (w.pinW || 1.1)) {   // pinW: the stone pins of the Crypt Lanes take a harder ball
        // fast enough: the pin goes down and the ball carries on a little slower
        if (ctx.ghost) { if (!b.gp) b.gp = {}; if (b.gp[i]) continue; b.gp[i] = 1; }
        else { pin.up = false; ctx.events.push({ type: 'pin', i: i, x: pin.x, z: pin.z, dx: b.vx / gs, dz: b.vz / gs, rack: pin.rack, s: gs }); topple(ctx, pins, pin, -gnx, -gnz, gs); }
        b.vx -= 0.25 * gvn * gnx; b.vz -= 0.25 * gvn * gnz; b.vx *= 0.95; b.vz *= 0.95;
      } else { b.x += gnx * (PIN_R + R - gd); b.z += gnz * (PIN_R + R - gd); bounce(ctx, b, gnx, gnz, 0, 0, 'pinb'); }
    }
  }
  ct = cellAt(w, b.x, b.z);
  // the Capsule: nothing weighs anything, so a ball that reaches an open hatch fast enough floats across it. Too slow at the edge and it drops in
  if (w.float && !air) {
    if (ct !== T.WATER) b.flt = false;
    else if (!b.flt && Math.hypot(b.vx, b.vz) >= w.float) { b.flt = true; b.hatch = 2; if (!ctx.ghost) ctx.events.push({ type: 'float', x: b.x, z: b.z }); }
    else if (b.flt && Math.hypot(b.vx, b.vz) < 0.5) b.flt = false;
  }
  if (!air && ct === T.WATER && !b.flt) {
    if (m.skipper) { if (!b.inWater) { b.inWater = true; if (!ctx.ghost) ctx.events.push({ type: 'skip', x: b.x, z: b.z }); } }
    else { b.alive = false; if (!ctx.ghost) ctx.events.push({ type: 'splash', x: b.x, z: b.z }); return; }
  } else b.inWater = false;
  if (!ctx.ghost) {
    if (w.prize && !w.prize.got && Math.abs(w.prize.x - b.x) < 0.4 && Math.abs(w.prize.z - b.z) < 0.4) { w.prize.got = true; ctx.events.push({ type: 'prize', x: w.prize.x, z: w.prize.z }); }
    for (i = 0; i < w.tickets.length; i++) {
      var tk = w.tickets[i];
      if (!tk.got && Math.abs(tk.x - b.x) < 0.36 && Math.abs(tk.z - b.z) < 0.36) { tk.got = true; ctx.events.push({ type: 'ticket', x: tk.x, z: tk.z }); }
    }
  }
  sp = Math.hypot(b.vx, b.vz);
  var cap = VMAX * 1.6; if (sp > cap) { b.vx *= cap / sp; b.vz *= cap / sp; }
  if ((pu || slope) && !air && b.air <= 0) { if (sp < 0.3) { b.stuck += dt; if (b.stuck > 0.35) { b.vx = b.vz = 0; b.stopped = true; } } else b.stuck = 0; }
  else if (!air && sp < 0.07 && !pulled && lean < FRICTION * 1.15) {
    b.vx = b.vz = 0;
    if (ct === T.WATER) { b.alive = false; if (!ctx.ghost) ctx.events.push({ type: 'splash', x: b.x, z: b.z }); }
    else b.stopped = true;
  }
}

/* what one putt in a mini game room is worth: the ring or cup it dropped into, the pins it knocked down, or where it came to rest */
function bonusScore(w, b, sink) {
  var q, n = 0, d;
  if (w.bonus === 'pins') { for (q = 0; q < w.pins.length; q++) if (!w.pins[q].up) n++; return n * 10; }
  if (sink) return sink.ring || 50;
  if (!b || !b.alive) return 0;
  if (w.bull) { d = Math.hypot(b.x - w.bull.x, b.z - w.bull.z); for (q = 0; q < w.bull.r.length; q++) if (d < w.bull.r[q]) return w.bull.pts[q]; return 0; }
  if (w.zones) for (q = 0; q < w.zones.length; q++) { var zn = w.zones[q]; if (b.x >= zn.x0 && b.x < zn.x1 && b.z >= zn.z0 && b.z < zn.z1) return zn.pts; }
  return 0;
}
/* ten pins: a falling pin takes down the pins standing close behind it, in the line it fell */
function topple(ctx, pins, pin, dx, dz, sp) {
  if (sp < 1.2) return;
  for (var q = 0; q < pins.length; q++) {
    var o = pins[q]; if (!o.up) continue;
    var ex = o.x - pin.x, ez = o.z - pin.z, ed = Math.hypot(ex, ez); if (ed > 0.62 || ed < 1e-6 || (ex * dx + ez * dz) / ed < 0.4) continue;
    o.up = false; ctx.events.push({ type: 'pin', i: q, x: o.x, z: o.z, dx: ex / ed, dz: ez / ed, rack: o.rack, s: sp * 0.8 }); topple(ctx, pins, o, ex / ed, ez / ed, sp * 0.8);
  }
}
function shotSpeed(power, m) { return VMAX * m.maxPower * Math.pow(clamp(power, 0, 1), 1.3); }

/* simulate one ghost ball; returns end state (and optional path points) */
function simShot(world, mods, x, z, ang, power, t0, path, maxBanks) {
  var ctx = { world: world, mods: mods, t: t0, events: [], ghost: true, newBalls: [], count: function () { return 99; } };
  var v = shotSpeed(power, mods), b = newBall(x, z, Math.cos(ang) * v, Math.sin(ang) * v, null), dt = 1 / 120, n = 0;
  b.rubber = mods.rubber;
  while (!b.stopped && !b.sunk && b.alive && n++ < 1600) {
    stepBall(ctx, b, dt); ctx.t += dt;
    if (path && n % 3 === 0) path.push(b.x, b.z);
    if (maxBanks !== undefined && b.banks > maxBanks) break;
  }
  return b;
}

var BOT_MODS = baseMods();
/* "careful human" bot: picks the shot that still works when aim and power are a little off */
function botBest(world, x, z, t0, mods) {
  var cands = [], powers = [0.3, 0.45, 0.6, 0.75, 0.9, 1], a, p, here = fieldAt(world, x, z);
  function score(b) { return b.sunk ? 0 : (!b.alive ? here + 0.8 : fieldAt(world, b.x, b.z) + 0.25); }
  for (a = 0; a < 36; a++) for (p = 0; p < powers.length; p++) {
    var ang = a / 36 * Math.PI * 2, b = simShot(world, mods, x, z, ang, powers[p], t0);
    cands.push({ ang: ang, power: powers[p], end: b, score: score(b) });
  }
  cands.sort(function (u, v) { return u.score - v.score; });
  var top = cands.slice(0, 10), n = top.length, i;
  for (i = 0; i < n; i++) for (a = -2; a <= 2; a++) if (a) {
    var c = top[i], e = simShot(world, mods, x, z, c.ang + a * 0.03, c.power, t0);
    top.push({ ang: c.ang + a * 0.03, power: c.power, end: e, score: score(e) });
  }
  var best = null, bs = 1e9;
  for (i = 0; i < top.length; i++) {
    var t = top[i], tot = t.score * 2, k = 2;
    var offs = [[0.045, 1], [-0.045, 1], [0, 1.08], [0, 0.92]];
    for (a = 0; a < 4; a++) { tot += score(simShot(world, mods, x, z, t.ang + offs[a][0], clamp(t.power * offs[a][1], 0.05, 1), t0)); k++; }
    t.robust = tot / k;
    if (t.robust < bs) { bs = t.robust; best = t; }
  }
  return best;
}
function botPlay(world) {
  var x = world.tee.x, z = world.tee.z, t = 0;
  for (var s = 1; s <= 8; s++) {
    var r = botBest(world, x, z, t, BOT_MODS);
    if (r.end.sunk) return s;
    if (r.end.alive) { x = r.end.x; z = r.end.z; }
    t += 3;
  }
  return 9;
}

if (typeof module !== 'undefined') module.exports = { hillAt: hillAt, gustAt: gustAt, bonusScore: bonusScore, T: T, rollAt: rollAt, bonusWorld: bonusWorld, genCourse: genCourse, tryGen: tryGen, botPlay: botPlay, botBest: botBest, simShot: simShot, stepBall: stepBall, newBall: newBall, baseMods: baseMods, fieldAt: fieldAt, mulberry32: mulberry32, shotSpeed: shotSpeed, bfs: bfs, cellAt: cellAt, clamp: clamp, barState: barState, hitBars: hitBars, passable: passable, pickPieces: pickPieces, dealOrder: dealOrder, HL: HL, BALL_R: BALL_R, VMAX: VMAX, FRICTION: FRICTION, MAX_BALLS: MAX_BALLS };
