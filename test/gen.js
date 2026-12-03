/* Generator QA. Usage:
     node test/gen.js              stats for every hole of every course over 12 run seeds
     node test/gen.js pieces       check every set piece on its own: shape rules, reachable, bot strokes
     node test/gen.js show <course> <hole 1-9> [seed]   draw one hole */
const C = require('../src/core.js'), K = require('../src/courses.js'), HL = C.HL;
const chars = ' .:~#=';
function draw(w) {
  let out = '';
  for (let j = 0; j < w.h; j++) {
    let row = '';
    for (let i = 0; i < w.w; i++) {
      const id = j * w.w + i; let ch = chars[w.cells[id]];
      if (w.push[id]) ch = ' ^v<>'[w.push[id]]; if (w.flow && w.flow[id]) ch = ' nsew'[w.flow[id]]; if (w.jump[id]) ch = 'J';
      w.tickets.forEach(b => { if (Math.floor(b.x) === i && Math.floor(b.z) === j) ch = 't'; });
      w.bumpers.forEach(b => { if (Math.floor(b.x) === i && Math.floor(b.z) === j) ch = b.r < 0.2 ? 'o' : 'b'; });
      w.bars.forEach(b => { if (Math.floor(b.x) === i && Math.floor(b.z) === j) ch = b.kind === 'flip' ? 'F' : '+'; });
      w.pins.forEach(b => { if (Math.floor(b.x) === i && Math.floor(b.z) === j) ch = 'i'; });
      w.pipes.forEach(b => { if (Math.floor(b.x) === i && Math.floor(b.z) === j) ch = '1'; if (Math.floor(b.ox) === i && Math.floor(b.oz) === j) ch = '2'; });
      if (Math.floor(w.tee.x) === i && Math.floor(w.tee.z) === j) ch = 'T';
      if (Math.floor(w.cup.x) === i && Math.floor(w.cup.z) === j) ch = 'O';
      row += ch;
    }
    out += row + '\n';
  }
  return out;
}
const mode = process.argv[2] || 'stats';
let bad = 0;
if (mode === 'pieces') {
  const used = {}; Object.values(HL.DECKS).forEach(d => d.mids.concat(d.cups).forEach(n => used[n] = 1));
  for (const [name, ch] of Object.entries(HL.CHUNKS)) {
    if (ch.bonus) continue;   // mini game rooms are not dealt into holes
    const errs = [];
    ch.rows.forEach((r, i) => { if (r.length !== ch.rows[0].length || (r.length !== 7 && r.length !== 11)) errs.push('row ' + i + ' is ' + r.length + ' wide, not 7 or 11'); if (/[^ .#~:=^v<>bo+LRSJ1234iItTOnsewmuUkG5689]/.test(r)) errs.push('row ' + i + ' has a character that is not in the legend'); });
    const open = c => c && !' #~'.includes(c), wide = ch.rows[0].length === 11, mid = wide ? 5 : 3;
    if (!open(ch.rows[ch.rows.length - 1][mid])) errs.push('bottom row, middle column is not open floor');
    if (ch.kind !== 'cup' && !open(ch.rows[0][mid])) errs.push('top row, middle column is not open floor');
    if (!used[name] && ch.kind !== 'tee' && name !== 'open' && name !== 'openWide') errs.push('not in any deck');
    let line = name.padEnd(11) + ' d ' + ch.d.toFixed(2);
    if (!errs.length && ch.kind !== 'tee') {
      const strokes = [];
      for (const theme of [wide ? 'pad' : 'road']) for (const nomirror of [true, false]) {
        const pieces = wide ? (ch.kind === 'cup' ? ['teeWide', 'openWide', name] : ['teeWide', name, 'cupDish']) : ch.kind === 'cup' ? ['tee', 'open', name] : ['tee', name, 'cupOpen'];
        const fl = C.HL.DECKS.cap.mids.concat(C.HL.DECKS.cap.cups).indexOf(name) >= 0 && ch.rows.join('').indexOf('~') >= 0 ? 2.4 : 0;   // the Capsule's hatches are crossed by floating
        const w = C.tryGen({ theme, hole: 4, d: 0.5, pieces, nomirror, float: fl, grav: fl ? 0.55 : 1 }, 77 + (nomirror ? 0 : 5), 0);
        if (!w) errs.push('cannot be finished in 7 by the bot, or the cup is cut off (' + (nomirror ? 'as drawn' : 'mirrored') + ')'); else strokes.push(w.bot);
      }
      line += '  bot ' + strokes.join('/');
    }
    console.log(line + (errs.length ? '  FAIL: ' + errs.join('; ') : '  ok')); bad += errs.length;
  }
} else if (mode === 'show') {
  const course = K.COURSE_BY_ID[process.argv[3] || 'road'], h = (+process.argv[4] || 1) - 1, seed = +process.argv[5] || 4242;
  const w = C.genCourse(K.holeCfg(course, h, seed), K.holeSeed(seed, h));
  console.log(course.name, 'hole', h + 1, '| par', w.par, '| bot', w.bot, '| pieces', w.pieces.join(' > '), '\n' + draw(w));
} else {
  for (const course of K.COURSES) {
    let total = 0;
    for (let h = 0; h < K.HOLES; h++) {
      const pars = {}, bots = {}, seen = {}; let ms = 0, mx = 0, fall = 0;
      for (let s = 0; s < 12; s++) {
        const seed = 1000 + s * 7717, t0 = Date.now(), w = C.genCourse(K.holeCfg(course, h, seed), K.holeSeed(seed, h)), dt = Date.now() - t0;
        ms += dt; mx = Math.max(mx, dt); pars[w.par] = (pars[w.par] || 0) + 1; bots[w.bot] = (bots[w.bot] || 0) + 1; total += w.par / 12;
        w.pieces.slice(1).forEach(n => seen[n] = 1); if (!(course.plainFirst && h === 0) && w.pieces.slice(1).join() === 'open,cupOpen') fall++;
      }
      if (fall) bad++;
      console.log(course.id.padEnd(7), 'hole', h + 1, 'par', JSON.stringify(pars), 'bot', JSON.stringify(bots), 'avg ms', (ms / 12).toFixed(0), 'max', mx, fall ? 'FALLBACKS ' + fall : '', '|', Object.keys(seen).length, 'different pieces');
    }
    console.log(course.id.padEnd(7), 'average course par', total.toFixed(1), '\n');
  }
}
process.exit(bad ? 1 : 0);
