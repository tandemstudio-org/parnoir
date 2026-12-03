'use strict';
/* ===== holes: hand-drawn set pieces. A hole is a tee piece, one to four middle pieces and a cup piece, stacked bottom to top.
   Every piece is 7 columns wide. Rows are listed far end first (toward the cup). The ball enters at the bottom row and leaves by the top row,
   and column 3 (the middle) must be open floor on both of those rows so any two pieces join.

   Legend
     ' ' nothing      '.' floor        '#' block         '~' water / gutter / drain     ':' sand / carpet     '=' oil (slick)
     '^' 'v' '<' '>'  sloped floor that pushes the ball that way ('^' is toward the cup)
     'S' a scenery flat two cells wide that slides a cell and a half each way along its row (keep its row five cells of open floor)
     'b' bumper       'o' small peg    '+' sweeper hub   'L' 'R' flipper hinged on the left / right edge of its cell
     'J' jump pad     '1'->'2' and '3'->'4' pipe mouth and its exit (the ball leaves heading toward the cup unless `out` says otherwise)
     'i' one pin      'I' a rack of six pins, head pin facing the tee
     't' a ticket     'T' the tee      'O' the cup
     'm' a mound and 'u' a hollow: rolling ground, a round swell about a cell and a half across that leans the ball downhill. 'U' is the cup at the bottom of a shallow hollow
     '5' '6' '8' '9'  a cut corner: half the cell is solid and its face runs at 45 degrees. The solid half is top-left, top-right, bottom-left, bottom-right
                      (top is the cup end). Put a wall, a block or the edge on both solid sides
     'k' a boulder: a round rock that fills most of its cell and does not kick
     'G' a moon: a solid ball that pulls a moving ball toward it from about three cells away (a gravity well)
     'n' 's' 'e' 'w'  a current: a shallow channel that carries the ball north (toward the cup), south, east (right) or west, even from rest
   An optional `lift` list, the same shape as `rows`, raises the floor: '0'-'9' a flat floor that many levels up (a level is LEV in core.js),
   'a'-'d' a ramp rising 1-4 levels toward the cup from the cell below it, 'A'-'D' a ramp falling. A ball rolls off any edge that drops away,
   and a raised edge is a wall. Both end rows of a piece stay at level 0 so pieces still join
   d is difficulty from 0 to 1. Pieces are dealt in rising order of d across the nine holes. ===== */
var CHUNKS = {
  /* ---- Planet Nine: greens eleven cells wide, so a hole bends, forks and doubles back instead of running straight. The decks are `round`: every outside
     corner is swept into a curve, so keep things out of the corner cells. 'G' is a moon: solid, and it pulls a moving ball toward it. Nothing gives a straight putt.
     Launch Pad pieces use rolling ground and ponds; Capsule pieces use open hatches ('~'): a fast ball floats across one, a slow one drops in ---- */
  teeWide: { kind: 'tee', d: 0, rows: ['    ...    ', '   .....   ', '   ..T..   ', '   .....   '] },
  openWide: { d: 0, rows: ['    ...    ', ' ......... ', ' ......... ', ' ......... ', '    ...    '] },
  cupDish: { kind: 'cup', d: 0, rows: ['  .......  ', ' ......... ', ' ....U.... ', ' .m.....m. ', ' ....k.... ', '  .......  ', '    ...    '] },
  cupHook: { kind: 'cup', d: 0.3, rows: [' .....     ', ' ..O..     ', ' .....     ', ' ......... ', '       ... ', '    ...... ', '    ...    '] },
  cupMoon: { kind: 'cup', d: 0.45, rows: ['  .......  ', ' ..O...... ', ' ......... ', ' ....G.... ', ' ......... ', '  .......  ', '    ...    '] },
  cupIsle: { kind: 'cup', d: 0.6, rows: [' ......... ', ' .~~~.~~~. ', ' .~.....~. ', ' .~..O..~. ', ' .~.....~. ', ' .~~~~~~~. ', ' ......... ', '    ...    '] },
  chicane: { d: 0.1, rows: ['    ...    ', ' ......... ', '      .... ', ' ......... ', ' ....      ', ' ......... ', '    ...    '] },
  fork: { d: 0.18, rows: ['    ...    ', ' ......... ', ' ...   ... ', ' .m.   .u. ', ' ...   ... ', ' .k.   .t. ', ' ...   ... ', ' ......... ', '    ...    '] },
  field: { d: 0.26, rows: ['    ...    ', ' ......... ', ' .u..k..m. ', ' ......... ', ' ..k.u.k.. ', ' ......... ', ' .m..k..u. ', ' ......... ', '    ...    '] },
  moon: { d: 0.32, rows: ['    ...    ', '  .......  ', ' ......... ', ' ....G.... ', ' ......... ', '  .......  ', '    ...    '] },
  pocket: { d: 0.38, rows: ['    ...    ', ' ......    ', ' ...       ', ' ...   ... ', ' .......t. ', ' ...   ... ', ' ...       ', ' ......    ', '    ...    '] },
  causeway: { d: 0.44, rows: ['    ...    ', ' ......... ', ' ~~~~..~~~ ', ' ~~~~..~~~ ', ' ~~~..~~~~ ', ' ~~~..~~~~ ', ' ......... ', '    ...    '] },
  pinball: { d: 0.5, rows: ['    ...    ', ' ......... ', ' ..b...b.. ', ' ....k.... ', ' .b..u..b. ', ' ......... ', ' ...b.b... ', ' ......... ', '    ...    '] },
  switchback: { d: 0.56, rows: ['    ...    ', ' ......    ', ' ...       ', ' ...       ', ' ....t.... ', '       ... ', '       ... ', '    ...... ', '    ...    '] },
  binary: { d: 0.62, rows: ['    ...    ', ' ......... ', ' ..G...... ', ' ......... ', ' ....k.... ', ' ......... ', ' ......G.. ', ' ......... ', '    ...    '] },
  slit: { d: 0.7, rows: ['    ...    ', ' ......... ', ' ......... ', ' .. .   .. ', ' ......... ', ' ....m.... ', ' ......... ', '    ...    '] },
  bulkhead: { d: 0.1, rows: ['    ...    ', ' ......... ', '      .... ', ' ..k...... ', ' ....      ', ' ......... ', '    ...    '] },
  crossing: { d: 0.2, rows: ['    ...    ', ' ......    ', ' ...~~~    ', ' ...~~~    ', ' ....k.... ', '    ~~~... ', '    ~~~... ', '    ...... ', '    ...    '] },
  ringdeck: { d: 0.3, rows: ['    ...    ', ' ......... ', ' ......... ', ' ..~~~~~.. ', ' ..~~~~~.. ', ' ..~~~~~.. ', ' ......... ', ' ....k.... ', '    ...    '] },
  stepping: { d: 0.42, rows: ['    ...    ', ' ......... ', ' ~~~..~~~~ ', ' ....k.... ', ' ~~~~..~~~ ', ' ......... ', ' ~~..~~~~~ ', ' ......... ', '    ...    '] },
  spine: { d: 0.5, rows: ['    ...    ', ' ....k.... ', ' ...~~~... ', ' .k.~~~... ', ' ...~~~.k. ', ' ...~~~... ', ' ......... ', '    ...    '] },
  maze: { d: 0.6, rows: ['    ...    ', ' ......    ', ' ...       ', ' ...~~~... ', ' ...~~~... ', '       ... ', '    ...... ', '    ...    '] },
  vents: { d: 0.68, rows: ['    ...    ', ' ......... ', ' .~~...~~. ', ' ....k.... ', ' ..k...k.. ', ' .~~...~~. ', ' ......... ', '    ...    '] },
  /* ---- tee and cup pieces ---- */
  tee: { kind: 'tee', d: 0, rows: ['  ...  ', '  .T.  ', '  ...  '] },
  teeSide: { kind: 'tee', d: 0.2, rows: [' ..... ', ' .T... ', ' ..... '] },
  cupOpen: { kind: 'cup', d: 0, rows: ['  ...  ', '  .O.  ', '  ...  '] },
  cupFunnel: { kind: 'cup', d: 0.1, rows: [' >>v<< ', ' >>O<< ', ' >>^<< ', '  ...  '] },
  cupCorner: { kind: 'cup', d: 0.2, rows: [' ..... ', ' .O#.. ', ' ..#.. ', '  ...  '] },
  cupPins: { kind: 'cup', d: 0.3, rows: ['  i.i  ', '  .O.  ', ' i...i ', '  ...  '] },
  cupGuard: { kind: 'cup', d: 0.4, rows: ['  ...  ', ' b.O.b ', ' ..b.. ', '  ...  '] },
  cupBehind: { kind: 'cup', d: 0.45, rows: [' ..... ', ' .#O#. ', ' .###. ', ' ..... ', '  ...  '] },
  cupIsland: { kind: 'cup', d: 0.55, rows: [' ~...~ ', ' ~O..~ ', ' ~~~.~ ', '  ...  '] },
  cupRill: { kind: 'cup', d: 0.35, rows: [' ..... ', ' eeO.. ', ' n.#.. ', ' n.... ', '  ...  '] },
  cupMound: { kind: 'cup', d: 0.65, rows: [' <^^^> ', ' <<O>> ', ' <vvv> ', '  ...  '] },

  /* ---- middle pieces ---- */
  open: { d: 0, rows: ['  ...  ', '  ...  ', '  ...  '] },
  funnel: { d: 0.1, rows: ['   .   ', ' >>.<< ', ' >>.<< ', ' ..t.. '] },
  ricochet: { d: 0.2, rows: ['  ...  ', ' .t### ', ' ..... ', ' ###.. ', '  ...  '] },
  /* ---- the Back Lot: scenery that moves ---- */
  flat: { d: 0.2, rows: [' ..... ', ' ..S.. ', ' ..... ', ' .t#.. ', ' ..... '] },
  corral: { d: 0.3, rows: [' ..... ', ' :o:o: ', ' ::#:: ', ' :o:t: ', ' ..... '] },
  saloon: { d: 0.4, rows: ['  ...  ', ' ##.## ', ' ..S.. ', ' ..... ', ' .t#.. ', ' ..... '] },
  twoflats: { d: 0.5, rows: [' ..... ', ' ..S.. ', ' ..... ', ' ..S.. ', ' ..... ', ' ..#t. ', ' ..... '] },
  trough: { d: 0.6, rows: [' ..... ', ' .~.~. ', ' ..S.. ', ' ..... ', ' ~t#.~ ', ' ..... '] },
  needle: { d: 0.3, rows: ['  ...  ', ' ..t.. ', ' ###.# ', ' ~...~ ', '  ...  '] },
  sweeper: { d: 0.3, rows: ['  ...  ', ' .t... ', ' .+.## ', ' ..... ', '  ...  '] },
  hill: { d: 0.3, rows: ['  ...  ', ' ^^#^^ ', ' vv#vv ', ' vvvvv ', ' ..t.. ', '  ...  '] },
  sandtrap: { d: 0.3, rows: ['  ...  ', ' ..::: ', ' .:#:: ', ' .::t: ', ' ....: ', '  ...  '] },
  sbend: { d: 0.35, rows: ['  ...  ', '.....  ', '.t#### ', '.......', ' ####.t', '  .....'] },
  pipe: { d: 0.35, rows: ['  ...  ', ' ..2.. ', ' ##### ', ' ..... ', ' 1...t ', '  ...  '] },
  /* the Sun Deck: a liner at first light. The whole deck rolls with the swell (core.js ROLL), so every piece is played on a gentle, moving tilt */
  deckchairs: { d: 0.25, rows: ['  ...  ', ' ..#.. ', ' #.t.# ', ' ..#.. ', ' #...# ', ' ..... ', '  ...  '] },
  shuffle: { d: 0.3, rows: ['  ...  ', ' .===. ', ' .=#=. ', ' .===t ', ' ..... ', '  ...  '] },
  lido: { d: 0.4, rows: ['  ...  ', ' ..t.. ', ' ~~#.. ', ' ~~... ', ' ...#~ ', ' ...~~ ', '  ...  '] },
  /* the Glasshouse: a greenhouse at dawn. Shallow channels carry the ball (core.js FLOW_V), so every current must run out onto dry floor, never round in a loop */
  rill: { d: 0.25, rows: ['  ...  ', ' ..... ', ' .wwww ', ' ..#.. ', ' ..t.. ', '  ...  '] },
  millrace: { d: 0.35, rows: ['  ...  ', ' ..... ', ' n..t. ', ' n.##. ', ' n.... ', ' n.#.. ', ' ..... ', '  ...  '] },
  fountain: { d: 0.4, rows: ['  ...  ', ' ..... ', ' .eee. ', ' .n#s. ', ' .nww. ', ' ..t.. ', '  ...  '] },
  sluice: { d: 0.45, rows: ['  ...  ', ' ..t.. ', ' eeee. ', ' #.#.# ', ' .wwww ', ' ..... ', '  ...  '] },
  stream: { d: 0.55, rows: ['  ...  ', ' ..t.. ', ' n~~~~ ', ' n~#~~ ', ' n~~~. ', ' ..... ', '  ...  '] },
  gangway: { d: 0.5, rows: ['  ...  ', ' ~.t.~ ', ' ~.#.~ ', ' ~...~ ', ' ~~.~~ ', ' ..... ', '  ...  '] },
  pond: { d: 0.4, rows: ['  ...  ', ' ..... ', ' .~~~. ', ' .~~~t ', ' ..... ', '  ...  '] },
  split: { d: 0.4, rows: ['  ...  ', ' ..... ', ' :##.~ ', ' :##t~ ', ' :##.~ ', ' ..... ', '  ...  '] },
  bumpers: { d: 0.4, rows: ['  ...  ', ' .b.b. ', ' ..... ', ' t.b.t ', ' ..... ', '  ...  '] },
  island: { d: 0.5, rows: ['  ...  ', ' t.... ', ' ~~~.~ ', ' ~~~.~ ', ' J.... ', '  ...  '] },
  sideslope: { d: 0.55, rows: ['  ...  ', ' ..#.~ ', ' >>>>~ ', ' >>>>~ ', ' >>>>~ ', ' t...  ', '  ...  '] },
  gap: { d: 0.55, rows: ['  ...  ', ' t.... ', ' ~~~~~ ', ' ~~~~~ ', ' JJ... ', ' ..... ', '  ...  '] },
  twins: { d: 0.6, rows: ['  ...  ', ' ~.+.~ ', '  .t.  ', ' ~.+.~ ', '  ...  '] },
  /* height: ramps up, a raised deck, and a lip that throws the ball */
  mesa: { d: 0.4, rows: ['  ...  ', ' ..... ', ' .t#.. ', ' ..... ', ' ~...~ ', ' ~...~ ', ' ..... ', '  ...  '],
    lift: ['  000  ', ' 00000 ', ' 22222 ', ' 22222 ', ' 0aaa0 ', ' 0aaa0 ', ' 00000 ', '  000  '] },
  kicker: { d: 0.5, rows: ['  ...  ', ' t.... ', ' ..... ', ' ~~~~. ', ' ~~~~. ', ' ~.... ', ' ..... ', '  ...  '],
    lift: ['  000  ', ' 00000 ', ' 00000 ', ' 00000 ', ' 00000 ', ' 0bbb0 ', ' 00000 ', '  000  '] },   // jump the pond off the lip, or go the long way round the dry edge
  /* the rooftop: stepped terraces, a narrow bridge, planters and reflecting pools */
  terrace: { d: 0.3, rows: ['  ...  ', ' ..... ', ' .t... ', ' ..#.. ', ' ..... ', ' #...# ', ' #...# ', ' ..... ', '  ...  '],
    lift: ['  000  ', ' 00000 ', ' 11111 ', ' 22222 ', ' 22222 ', ' 0aaa0 ', ' 0aaa0 ', ' 00000 ', '  000  '] },
  cascade: { d: 0.4, rows: ['  ...  ', ' ..... ', ' .t... ', ' ...#. ', ' .#... ', ' ~...~ ', ' ~...~ ', ' ~...~ ', ' ..... ', '  ...  '],
    lift: ['  000  ', ' 00000 ', ' 11111 ', ' 22222 ', ' 33333 ', ' 0aaa0 ', ' 0aaa0 ', ' 0aaa0 ', ' 00000 ', '  000  '] },
  bridge: { d: 0.45, rows: ['  ...  ', ' ..... ', ' ..... ', ' ~...~ ', ' t.... ', ' ~...~ ', ' ..... ', ' ..... ', '  ...  '],
    lift: ['  000  ', ' 00000 ', ' 00A00 ', ' 00A00 ', ' 00220 ', ' 00020 ', ' 00220 ', ' 00a00 ', '  0a0  '] },
  planter: { d: 0.3, rows: ['  ...  ', ' :.t.: ', ' :#.#: ', ' ..... ', ' .:#:. ', ' ..... ', '  ...  '] },
  cupStep: { kind: 'cup', d: 0.5, rows: [' ..... ', ' ..O.. ', ' ..... ', ' ##.## ', ' ##.## ', ' ..... ', '  ...  '],
    lift: [' 22222 ', ' 22222 ', ' 22222 ', ' 22a22 ', ' 00a00 ', ' 00000 ', '  000  '] },
  /* the summit: open sky where other places have water. Leap it off a lip, cross on stepping stones, or go over the saddle */
  leap: { d: 0.45, rows: ['  ...  ', ' ..t.. ', ' ..... ', ' ~~~~. ', ' ~~~~. ', ' ..... ', ' ..... ', '  ...  '],
    lift: ['  000  ', ' 00000 ', ' 00000 ', ' 00000 ', ' 00000 ', ' bbbb0 ', ' 00000 ', '  000  '] },
  spires: { d: 0.35, rows: ['  ...  ', ' ..#.. ', ' .~.~. ', ' .~t~. ', ' .~.~. ', ' ..#.. ', '  ...  '] },
  saddle: { d: 0.3, rows: ['  ...  ', ' ..... ', ' ~...~ ', ' ~.#.~ ', ' ~...~ ', ' ..... ', '  ...  '],
    lift: ['  000  ', ' 00000 ', ' 0AAA0 ', ' 01110 ', ' 0aaa0 ', ' 00000 ', '  000  '] },
  ledges: { d: 0.5, rows: ['  ...  ', ' ..... ', ' ...~~ ', ' .t.~~ ', ' ~~... ', ' ~~... ', ' ..... ', '  ...  '] },
  /* the Skee-ball room behind Roadside's hidden cup: a short lane, a lip, and a board of ringed holes (the rings are set in core.js) */
  skeeLane: { d: 0, bonus: true, rows: ['  ...  ', '  ...  ', '  ...  ', '  ...  '], lift: ['  000  ', '  bbb  ', '  000  ', '  000  '] },
  skeeTop: { kind: 'cup', d: 0, bonus: true, rows: [' ..... ', ' ..O.. ', ' ..... ', ' ..... ', ' ..... ', ' ..... ', '  ...  '] },
  /* the other mini game rooms (one putt each; see bonusWorld in core.js) */
  pinLane: { d: 0, bonus: true, rows: ['  ===  ', '  ===  ', '  ...  '] },
  pinTop: { kind: 'cup', d: 0, bonus: true, rows: [' ..... ', ' ..O.. ', ' ..... ', ' ..... ', ' ..... ', ' ..... ', '  ...  '] },
  dropRamp: { d: 0, bonus: true, rows: ['  ...  '] },
  dropTop: { kind: 'cup', d: 0, bonus: true, rows: [' ::::: ', ' ::::: ', ' ::::: ', ' ::O:: ', ' ::::: ', ' ::::: ', ' ::::: ', ' ..... ', ' ..... '] },
  shufLane: { d: 0, bonus: true, rows: [' ..... ', ' ..... ', ' ..... ', ' ..... ', '  ...  '] },
  shufTop: { kind: 'cup', d: 0, bonus: true, rows: [' ~~O~~ ', ' ..... ', ' ..... ', ' ..... ', ' ..... ', ' ..... ', ' ..... '] },
  rapidsRun: { d: 0, bonus: true, rows: [' n#n#n ', ' n#n#n ', ' ..... ', ' ..... ', '  ...  '] },
  rapidsTop: { kind: 'cup', d: 0, bonus: true, rows: [' O#.#. ', ' n#n#n '] },
  jumpRun: { d: 0, bonus: true, rows: [' ::::: ', ' ~~~~~ ', ' ..... ', '  ...  '], lift: [' 00000 ', ' 00000 ', ' bbbbb ', '  000  '] },
  jumpTop: { kind: 'cup', d: 0, bonus: true, rows: [' ::O:: ', ' ::::: ', ' ::::: ', ' ::::: ', ' ::::: '] },
  /* the bowling alley */
  lane: { d: 0.25, rows: ['  ...  ', ' ..#.. ', ' ..I.. ', ' ~===~ ', ' ~===~ ', ' ~===~ ', '  ...  '] },
  pinwall: { d: 0.35, rows: ['  ...  ', ' ..t.. ', ' iiiii ', ' ..... ', '  ...  '] },
  seventen: { d: 0.45, rows: ['  ...  ', ' it#ti ', ' ..=.. ', ' ~.=.~ ', '  ...  '] },
  ballreturn: { d: 0.45, rows: ['  ...  ', ' .2..t ', ' ~~~~~ ', ' ..... ', ' ...1. ', '  ...  '] },
  oilbend: { d: 0.5, rows: ['  ...  ', ' .t#== ', ' ..#=~ ', ' ..=== ', '  ...  '] },
  doublerack: { d: 0.6, rows: ['  ...  ', ' .I.I. ', ' ~=~=~ ', ' ~=~=~ ', ' ..... ', '  ...  '] },
  /* the arcade */
  plinko: { d: 0.4, rows: ['  ...  ', ' o.o.o ', ' .o.o. ', ' o.t.o ', ' ..... ', '  ...  '] },
  drain: { d: 0.5, rows: ['  ...  ', ' b...b ', ' ..~.. ', ' tb~b. ', ' ..... ', '  ...  '] },
  flippers: { d: 0.55, rows: ['  ...  ', ' t.b.. ', ' #L.R# ', ' ~...~ ', '  ...  '] },
  warp: { d: 0.5, rows: ['  ...  ', ' 2...t ', ' ##### ', ' b...b ', ' ..1.. ', ' ..... ', '  ...  '], out: { 2: [1, -1] } },
  gauntlet: { d: 0.7, rows: ['  ...  ', ' #L.R# ', ' ..... ', ' o.b.o ', ' ..... ', ' #L.R# ', '  ...  '] }
};
/* which pieces each place deals from */
var DECKS = {
  cap: { round: true, tees: ['teeWide'], mids: ['bulkhead', 'crossing', 'moon', 'ringdeck', 'pocket', 'stepping', 'spine', 'binary', 'maze', 'vents'], cups: ['cupDish', 'cupHook', 'cupMoon', 'cupIsle'] },
  pad: { round: true, tees: ['teeWide'], mids: ['chicane', 'fork', 'field', 'moon', 'pocket', 'causeway', 'pinball', 'switchback', 'binary', 'slit'], cups: ['cupDish', 'cupHook', 'cupMoon', 'cupIsle'] },
  west: { mids: ['flat', 'funnel', 'corral', 'ricochet', 'saloon', 'sandtrap', 'sbend', 'twoflats', 'mesa', 'split', 'trough', 'needle', 'kicker', 'sideslope'], cups: ['cupOpen', 'cupFunnel', 'cupCorner', 'cupBehind', 'cupIsland', 'cupMound'] },
  road: { mids: ['funnel', 'ricochet', 'needle', 'sweeper', 'hill', 'sandtrap', 'sbend', 'pipe', 'mesa', 'pond', 'split', 'bumpers', 'kicker', 'island', 'sideslope'], cups: ['cupOpen', 'cupFunnel', 'cupCorner', 'cupBehind', 'cupIsland', 'cupMound'] },
  bowl: { mids: ['lane', 'ricochet', 'pinwall', 'needle', 'seventen', 'ballreturn', 'oilbend', 'split', 'sbend', 'doublerack', 'hill', 'funnel'], cups: ['cupOpen', 'cupPins', 'cupCorner', 'cupBehind', 'cupIsland', 'cupMound'] },
  roof: { mids: ['funnel', 'planter', 'terrace', 'ricochet', 'needle', 'mesa', 'sbend', 'cascade', 'bridge', 'pond', 'kicker', 'split', 'sideslope'], cups: ['cupOpen', 'cupFunnel', 'cupCorner', 'cupStep', 'cupBehind', 'cupIsland'] },
  summit: { mids: ['saddle', 'funnel', 'spires', 'terrace', 'ricochet', 'mesa', 'leap', 'ledges', 'gap', 'cascade', 'bridge', 'kicker', 'split', 'sideslope'], cups: ['cupOpen', 'cupFunnel', 'cupCorner', 'cupStep', 'cupBehind', 'cupIsland', 'cupMound'] },
  glass: { mids: ['rill', 'funnel', 'millrace', 'ricochet', 'fountain', 'needle', 'sluice', 'sbend', 'bumpers', 'stream', 'pond', 'split', 'sweeper'], cups: ['cupOpen', 'cupFunnel', 'cupCorner', 'cupRill', 'cupGuard', 'cupBehind', 'cupIsland'] },
  deck: { mids: ['funnel', 'deckchairs', 'shuffle', 'ricochet', 'lido', 'needle', 'sbend', 'bumpers', 'pond', 'gangway', 'split', 'sweeper', 'sideslope'], cups: ['cupOpen', 'cupFunnel', 'cupCorner', 'cupGuard', 'cupBehind', 'cupIsland'] },
  arcade: { mids: ['bumpers', 'plinko', 'needle', 'drain', 'warp', 'flippers', 'sideslope', 'gap', 'twins', 'sbend', 'gauntlet', 'split', 'sweeper'], cups: ['cupFunnel', 'cupGuard', 'cupCorner', 'cupBehind', 'cupIsland', 'cupMound'] }
};
/* how many middle pieces each of the nine holes gets, unless the course sets its own `counts` */
var PIECES = [1, 1, 2, 2, 2, 2, 3, 3, 4];

if (typeof module !== 'undefined') module.exports = { CHUNKS: CHUNKS, DECKS: DECKS, PIECES: PIECES };
