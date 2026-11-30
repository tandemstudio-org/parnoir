'use strict';
/* ===== prizes: the counter's stock. A prize with `how` stays off the counter until its feat is done once, on any run. ===== */
var RAR = { 1: 'COMMON', 2: 'UNCOMMON', 3: 'RARE' }, RAR_PRICE = { 1: 7, 2: 10, 3: 14 };
var UPGRADES = [
  { id: 'magnet', name: 'Magnet Cup', max: 3, rar: 1, desc: function () { return 'The cup pulls in balls that roll close.'; }, apply: function (m, n) { m.magnetR = 0.9 + 0.45 * n; m.magnetK = 3 + 2 * n; } },
  { id: 'wide', name: 'Wide Cup', max: 3, rar: 1, desc: function () { return 'The cup is 35% wider.'; }, apply: function (m, n) { m.cupR = 0.24 * (1 + 0.35 * n); } },
  { id: 'deep', name: 'Deep Cup', max: 2, rar: 1, desc: function () { return 'The cup swallows balls that come in hot.'; }, apply: function (m, n) { m.capture = 4.2 * (1 + 0.55 * n); } },
  { id: 'wedge', name: 'Sand Wedge', max: 1, rar: 1, desc: function () { return 'Sand and carpet no longer slow the ball.'; }, apply: function (m) { m.sandProof = true; } },
  { id: 'laser', name: 'Laser Sight', max: 3, rar: 1, desc: function () { return 'The aim line runs the whole way and shows one more bounce.'; }, apply: function (m, n) { m.laser = n; } },
  { id: 'swing', name: 'Big Swing', max: 3, rar: 1, desc: function () { return '+20% top power.'; }, apply: function (m, n) { m.maxPower = 1 + 0.2 * n; } },
  { id: 'brake', name: 'Parking Brake', max: 3, rar: 1, desc: function (n) { return 'BRAKE button: stop every ball dead, ' + n + ' time' + (n > 1 ? 's' : '') + ' a hole.'; }, apply: function (m, n) { m.brake = n; } },
  { id: 'mull', name: 'Mulligan', max: 99, rar: 1, consumable: true, desc: function () { return '+2 spare strokes, right now.'; }, apply: function () { } },
  { id: 'skipper', name: 'Skipper', max: 1, rar: 1, how: 'Lose 5 balls to water, gutters or drains.', need: function (S) { return S.stats.wet >= 5; }, desc: function () { return 'Balls skip across water, gutters and drains.'; }, apply: function (m) { m.skipper = true; } },
  { id: 'jackpot', name: 'Jackpot', max: 2, rar: 2, how: 'Make a hole-in-one.', need: function (S) { return !!S.flags.ace; }, desc: function () { return 'A hole-in-one pays 6 more tickets and 1 spare stroke.'; }, apply: function (m, n) { m.jackpot = n; } },
  { id: 'homing', name: 'Lucky Bank', max: 3, rar: 2, how: 'Sink a ball off 3 walls or more.', need: function (S) { return !!S.flags.bank3; }, desc: function () { return 'Every wall hit bends the ball toward the cup.'; }, apply: function (m, n) { m.homing = n; } },
  { id: 'printer', name: 'Ticket Printer', max: 2, rar: 2, how: 'Hit 6 walls with one swing.', need: function (S) { return !!S.flags.walls6; }, desc: function (n) { return 'Wall hits print tickets: up to ' + 3 * n + ' a swing.'; }, apply: function (m, n) { m.printer = n; } },
  { id: 'rubber', name: 'Rubber Rails', max: 3, rar: 2, how: 'Finish 5 holes under par.', need: function (S) { return S.stats.under >= 5; }, desc: function (n) { return 'The first ' + (1 + 2 * n) + ' wall hits speed a ball up instead of slowing it.'; }, apply: function (m, n) { m.rubber = 1 + 2 * n; } },
  { id: 'pinball', name: 'Pinball Wizard', max: 2, rar: 2, how: 'Hit 15 bumpers.', need: function (S) { return S.stats.bump >= 15; }, desc: function () { return 'Bumpers pay a ticket a hit and kick harder.'; }, apply: function (m, n) { m.pinball = n; } },
  { id: 'coupon', name: 'Coupon Book', max: 2, rar: 2, how: 'Leave the prize counter holding 12 tickets or more.', need: function (S) { return !!S.flags.rich; }, desc: function () { return 'Everything at the counter costs 2 tickets less.'; }, apply: function (m, n) { m.coupon = n; } },
  { id: 'boost', name: 'Afterburner', max: 3, rar: 2, how: 'Close the case at Roadside Putt-Putt.', need: function (S) { return S.cleared.road > 0; }, desc: function (n) { return 'BOOST button: re-kick rolling balls, ' + n + ' time' + (n > 1 ? 's' : '') + ' a swing.'; }, apply: function (m, n) { m.boost = n; } },
  { id: 'hop', name: 'Pogo Ball', max: 3, rar: 2, how: 'Close the case at The Bowling Alley.', need: function (S) { return S.cleared.bowl > 0; }, desc: function (n) { return 'HOP button: jump over anything, ' + n + ' time' + (n > 1 ? 's' : '') + ' a swing.'; }, apply: function (m, n) { m.hop = n; } },
  { id: 'encore', name: 'Encore', max: 2, rar: 2, how: 'Bowl a strike: clear a whole rack of pins with one swing.', need: function (S) { return !!S.flags.strike; }, desc: function (n) { return 'Every extra ball that drops in the cup pays ' + 3 * n + ' tickets.'; }, apply: function (m, n) { m.encore = n; } },
  { id: 'twin', name: 'Twin Putter', max: 3, rar: 3, how: 'Knock down 40 pins.', need: function (S) { return S.stats.pins >= 40; }, desc: function (n) { return 'Every swing fires ' + n + ' extra ball' + (n > 1 ? 's' : '') + ' right behind the first.'; }, apply: function (m, n) { m.twin = n; } },
  { id: 'split', name: 'Splitter', max: 3, rar: 3, how: 'Close the case at The Arcade.', need: function (S) { return S.cleared.arcade > 0; }, desc: function (n) { return 'Each ball splits in two on its first ' + (n > 1 ? n + ' wall hits.' : 'wall hit.'); }, apply: function (m, n) { m.split = n; } },
  { id: 'tilt', name: 'Tilted Green', max: 3, rar: 3, how: 'Close any case without dropping a spare stroke.', need: function (S) { return !!S.flags.clean; }, desc: function () { return 'The whole green leans toward the cup.'; }, apply: function (m, n) { m.tilt = 0.55 * n; } }
];
var UP_BY_ID = {}; UPGRADES.forEach(function (u) { UP_BY_ID[u.id] = u; });
var WAKE_AT = 4;   // prizes owned for the place to be fully awake

function computeMods(owned) {
  var m = baseMods();
  UPGRADES.forEach(function (u) { var n = owned[u.id] || 0; if (n > 0 && !u.consumable) u.apply(m, n); });
  return m;
}
function upgradeCount(owned) {
  var n = 0; UPGRADES.forEach(function (u) { if (!u.consumable) n += owned[u.id] || 0; }); return n;
}
function priceOf(u, owned, mods) {
  var n = owned[u.id] || 0;
  return Math.max(2, (u.consumable ? 5 + Math.min(4, n) : RAR_PRICE[u.rar] + 3 * n) - 2 * mods.coupon);
}
function isOpen(u, unlocked) { return !u.how || !!(unlocked && unlocked[u.id]); }
function rollOffers(owned, rng, count, unlocked) {
  var pool = UPGRADES.filter(function (u) { return (owned[u.id] || 0) < u.max && isOpen(u, unlocked); }), out = [];
  var wts = { 1: 10, 2: 7, 3: 4 };
  while (out.length < count && pool.length) {
    var tot = 0, i; for (i = 0; i < pool.length; i++) tot += wts[pool[i].rar];
    var r = rng() * tot;
    for (i = 0; i < pool.length; i++) { r -= wts[pool[i].rar]; if (r <= 0) break; }
    i = Math.min(i, pool.length - 1);
    out.push(pool[i].id); pool.splice(i, 1);
  }
  return out;
}
if (typeof module !== 'undefined') module.exports = { UPGRADES: UPGRADES, UP_BY_ID: UP_BY_ID, computeMods: computeMods, rollOffers: rollOffers, priceOf: priceOf, upgradeCount: upgradeCount, isOpen: isOpen, WAKE_AT: WAKE_AT };
