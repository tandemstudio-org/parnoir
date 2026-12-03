'use strict';
/* ===== courses: one entry per place. A course is nine holes in one closed place at night. ===== */
var HOLES = 9;
var COURSES = [
  {
    id: 'road', end: 'LAST CALL', name: 'Roadside Putt-Putt', slug: 'EXT. ROADSIDE PUTT-PUTT - NIGHT', indoor: false, ease: 2, d: [0, 0.5], counts: [1, 1, 1, 1, 2, 2, 2, 2, 3], plainFirst: true, need: null,
    blurb: 'Windmill sweepers, sand and a pond or two. The dinosaur watches.',
    open: 'The course closed at midnight. I let myself in.',
    lines: ['The rain kept time. I kept score.', 'Somewhere a lamp buzzed like it knew something.', 'Every hole in this town has an angle.', 'The fairway was wet and the odds were worse.',
      'I lined it up. The night leaned in to watch.', 'Nobody plays this late unless they have to.', 'The green looked honest. They always do.', 'Par was a number somebody else picked.'],
    stages: ['The lamps down the fairway buzzed awake. The OPEN sign went red.', 'The string lights came up slow, like a bad memory.', 'The dinosaur opened one eye. I pretended not to notice.', 'The rails lit up end to end. The whole lot was awake now.']
  },
  {
    id: 'bowl', end: 'FINAL FRAME', name: 'The Bowling Alley', slug: 'INT. BOWLING ALLEY - NIGHT', indoor: true, ease: 2, d: [0.15, 0.7], counts: [1, 1, 1, 2, 2, 2, 2, 3, 3], need: 'road',
    blurb: 'Oiled lanes run long. Gutters swallow. Pins pay.',
    open: 'The alley smelled like floor wax and old luck.',
    lines: ['The lanes were oiled. So was everybody who ever worked here.', 'Ten pins stood in the dark like a jury.', 'The gutter was patient. It could afford to be.', 'A ball rolls true on oil. Too true.',
      'Somewhere behind the wall, a machine was waiting for work.', 'I never bowled a day in my life. Tonight I had a putter.', 'The pins paid out. That made them the only honest ones here.', 'The scoring table had seen better frames.'],
    stages: ['The lights over the lanes came on, one pool at a time.', 'The BOWL sign hummed back to life.', 'Behind the wall, the pinsetter started to move.', 'The lane edges lit up. Somebody had left the party on.']
  },
  {
    id: 'arcade', end: 'GAME OVER', name: 'The Arcade', slug: 'INT. ARCADE - NIGHT', indoor: true, ease: 2, d: [0.25, 0.9], counts: [1, 1, 2, 2, 2, 2, 2, 3, 3], need: 'bowl',
    blurb: 'Flippers on a timer. Bumpers in packs. Drains that keep what they catch.',
    open: 'Forty machines, all of them asleep. I didn\'t bring quarters.',
    lines: ['The flippers moved on their own clock. I learned to wait.', 'Every machine in here was rigged. That was the charm.', 'The bumpers hit back. Most things do.', 'The carpet had a pattern nobody could prove.',
      'Somewhere a coin dropped. Nobody had put it in.', 'High scores on every screen, and not one name I knew.', 'The drain took what it wanted.', 'I played the angles. The angles played back.'],
    stages: ['The track lights clicked on overhead.', 'The cabinets booted, one screen at a time.', 'The GAME sign lit. One screen in the row glowed red.', 'The floor lit up under the rails. The arcade was open for nobody.']
  },
  {
    id: 'roof', end: 'TOP FLOOR', name: 'The Rooftop', slug: 'EXT. ROOFTOP - NIGHT', indoor: false, dry: true, fall: true, ease: 2, d: [0.1, 0.6], counts: [1, 1, 1, 2, 2, 2, 2, 3, 3], need: 'road',
    blurb: 'Terraces, ramps and ledges forty floors up. The pools are for looking at.',
    open: 'The elevator only went to forty. The stairs went one more.',
    lines: ['The towers stood around like they had all night. They did.', 'Up here the city was quiet enough to hear itself think.', 'Every terrace stepped down to somewhere.', 'The pool held the whole sky and wanted the ball too.',
      'Somebody built this roof to be looked at. I came to play it.', 'The stars were small and far and in no hurry.', 'A ledge is just a step that forgot to warn you.', 'The wind had gone home early.'],
    stages: ['The lamps along the deck came on, warm as a match.', 'A few windows across the way came on too.', 'Down by the parapet the searchlight woke and started looking.', 'The rails lit end to end. The roof was open for nobody.']
  },
  {
    id: 'deck', end: 'LAND HO', name: 'The Sun Deck', slug: 'EXT. SUN DECK - FIRST LIGHT', indoor: false, dry: true, roll: 1, ease: 2, d: [0.15, 0.65], counts: [1, 1, 1, 2, 2, 2, 2, 3, 3], need: 'roof',
    blurb: 'A liner at first light. The whole deck rolls with the swell, so time your putt with the sea.',
    open: 'The ship had been at sea all night. So had I.',
    lines: ['The deck leaned one way, thought about it, and leaned back.', 'Nobody was up yet but the gulls and me.', 'The pool kept its own small weather.', 'The sea was the colour of a promise nobody made.',
      'Shuffleboard is golf for people who stopped worrying.', 'Every chair faced the sunrise. I faced the cup.', 'The rail was cold and the sky was not.', 'You do not fight a swell. You wait for it.'],
    stages: ['The deck lamps came on, though the sky was already doing their job.', 'The portholes lit along the hull.', 'High on the mast the red ring caught the first sun.', 'The rails glowed end to end. The ship was open for nobody.']
  },
  {
    id: 'glass', end: 'IN BLOOM', name: 'The Glasshouse', slug: 'INT. GLASSHOUSE - DAWN', indoor: false, dry: false, ease: 2, d: [0.2, 0.7], counts: [1, 1, 2, 2, 2, 2, 3, 3, 3], need: 'deck',
    blurb: 'A greenhouse at dawn. Shallow channels carry the ball wherever the water is going.',
    open: 'The glass had fogged over in the night. Somebody left the sprinklers on.',
    lines: ['Everything in here was growing except my patience.', 'The water knew where it was going. I envied it.', 'A palm leaned over the green like it had money on the hole.', 'Rain tapped the roof and kept the count.',
      'The ferns did not care about par.', 'Steam came off the beds as the light came up.', 'I let the current do the talking.', 'Somewhere a pipe sighed and the channels filled again.'],
    stages: ['The hanging lamps came on, small and warm under the glass.', 'Light came through the panes in long pale bars.', 'In the middle bed the red flower opened.', 'The fountain ran and the whole house breathed out.']
  },
  {
    id: 'summit', end: 'FIRST LIGHT', name: 'The Summit', slug: 'EXT. SUMMIT - SUNRISE', indoor: false, dry: true, fall: true, ease: 2, d: [0.25, 0.75], counts: [1, 1, 2, 2, 2, 2, 3, 3, 3], need: 'glass',
    blurb: 'Islands of rock above the clouds at sunrise. Where the green ends there is only sky, so jump it.',
    open: 'The path ran out a long way below. The course did not.',
    lines: ['The clouds lay under me like a floor nobody trusted.', 'Up here the night was already yesterday.', 'A gap is only a question about speed.', 'The wind brought the smell of snow and nothing else.',
      'Every island hung there as if it had always meant to.', 'The sun came up without asking anyone.', 'I stopped looking down around the fourth hole.', 'The flags snapped once and went quiet.'],
    stages: ['The lamps came on, pale against the morning.', 'Light ran along the string of flags.', 'By the far edge the red tent caught the sun.', 'The rails glowed end to end. The mountain was open for nobody.']
  },
  {
    /* set two, Planet Nine: a cheap 1950s space picture shot overnight on the Back Lot. The rule for the whole set is that gravity pulls.
       The Launch Pad is scene one. Its idea is rolling ground: mounds and hollows ('m', 'u' in a piece) lean the ball, and the corners are cut */
    id: 'pad', isle: 2, end: 'LIFT OFF', name: 'The Launch Pad', slug: 'EXT. PLANET NINE, THE LAUNCH PAD - NIGHT', indoor: false, dry: true, ease: 2, d: [0.08, 0.66], counts: [1, 1, 2, 2, 2, 2, 3, 3, 3], need: 'summit',
    blurb: 'A plywood rocket on a pad that will not lie flat. The ground leans. Lean with it.',
    open: 'They built the rocket in a week. It looked like it knew.',
    lines: ['The countdown was on a loop and nobody had the heart to stop it.', 'The ground rolled like something under it was breathing.', 'Every hollow kept what fell into it.', 'The gantry was scaffolding with ambitions.',
      'Somebody had painted the rivets on, one at a time.', 'The stars were holes in a black cloth with a lamp behind.', 'Nothing here was square. Somebody had planed the corners off the night.', 'Ten, nine, eight. It never got to one.'],
    stages: ['A work light came on at the foot of the gantry.', 'The floodlights found the rocket.', 'Steam rolled out from under the pad.', 'The red lamp on the camera came on. Rolling.']
  },
  {
    /* scene two of Planet Nine: inside the ship. Nothing weighs anything: the ground leans the ball only half as hard (`grav`), and a ball that reaches
       an open hatch at speed floats across it (`float`, the speed it takes). Too slow and it drops in */
    id: 'cap', isle: 2, end: 'WEIGHTLESS', name: 'The Capsule', slug: 'INT. PLANET NINE, THE CAPSULE - NIGHT', indoor: true, dry: true, ease: 2, grav: 0.55, float: 2.4, d: [0.1, 0.66], counts: [1, 1, 2, 2, 2, 2, 3, 3, 3], need: 'pad',
    blurb: 'Inside the ship, nothing weighs a thing. Hit it hard enough and the ball floats over an open hatch.',
    open: 'The cabin was three walls and a promise. The fourth wall was a camera.',
    lines: ['Every dial on the board read the same. Somebody had painted them that way.', 'A hatch stood open on a great deal of nothing.', 'Out here a thing in motion stayed that way, until it met something that disagreed.', 'The planet filled the window and did not get any closer.',
      'The seats were bolted down. Nothing else had the sense to be.', 'A slow ball found out what the hatches were for.', 'The stars under the floor were the same ones as on the wall. I checked.', 'Somewhere a tape of an engine went round and round.'],
    stages: ['A lamp on the board came on, then its neighbour.', 'The window lit and the planet came up in it.', 'The whole board woke, row by row.', 'The red lamp on the camera came on. Rolling.']
  }
];
/* parked: built, not on the map. Dry Gulch is waiting for a western set of its own (Tanner, 2026-12-03). The ?test door still lists it */
var PARKED = [
  {
    /* the Back Lot's western street: an old film studio shut for the night. Every place is a different picture, and the sets move.
       Dry Gulch is the western street. Its idea is scenery flats on tracks that slide across the green ('S' in a piece) */
    id: 'west', isle: 2, end: "THAT'S A WRAP", name: 'Dry Gulch', slug: 'EXT. BACK LOT, WESTERN STREET - NIGHT', indoor: false, dry: true, ease: 2, d: [0.1, 0.6], counts: [1, 1, 1, 2, 2, 2, 2, 3, 3], need: 'summit',
    blurb: 'A western street built for the camera. The walls are on wheels and nobody told them to stop.',
    open: 'The town was one board thick and it still had more front than most.',
    lines: ['Every door on the street opened onto the same dark.', 'The saloon was painted on. The thirst was real.', 'Somebody had left the wall running.', 'The sunset was forty feet wide and held up with pipe.',
      'A town this quiet was either dead or waiting for its cue.', 'The dust was real. They trucked it in.', 'The flats rolled back and forth like they were learning their lines.', 'Nobody had called cut. Nobody was left to.'],
    stages: ['A work light came on somewhere up the street.', 'The big lamps warmed up on their stands.', 'The painted sunset took the light and gave it back.', 'The red lamp over the stage door came on. Rolling.']
  }
];
var COURSE_BY_ID = {}; COURSES.concat(PARKED).forEach(function (c) { COURSE_BY_ID[c.id] = c; });
/* the Underside: finishing the Summit opens every place again from the other side. Darker, harder, with one changed rule each.
   An Underside course is a copy of its place (`base`) under its own id, so stars, bests and a paused run are kept apart. It is not in COURSES,
   so the town map and the tests do not list it. They are played in order, each deeper than the last (`deep`, 1 to 7): darker to look at, lower and
   slower to hear, harder to play. Roadside: the streets are wet, so the ball runs on further (`slip`). The Crypt Lanes: stone pins that only a hard
   ball knocks down (`pinW`, the speed it takes). The Dead Channel: the bumpers are live and throw the ball much harder (`kick`). The Spires: gusts of wind
   push a moving ball one way, then the other (`wind`). The Ghost Ship: the deck rolls harder (`roll`).
   The Night Garden: the currents run faster (`rush`). The Black Sun: gravity is weak, so every jump carries further (`grav`) */
var UNDER_ON = false;   // Tanner dropped the Underside on 2026-12-02 ("it feels limiting"). The worlds stay in the code but nothing in the game leads to them
var UNDER = [{ base: 'road', deep: 1, name: 'Roadside, the Underside', slug: 'EXT. THE UNDERSIDE - NO HOUR', end: 'STILL DARK', slip: 0.72, up: 0.3 },
  { base: 'bowl', deep: 2, name: 'The Crypt Lanes', slug: 'INT. THE CRYPT LANES - NO HOUR', end: 'LAST RITES', pinW: 2.5, up: 0.3, prev: 'u_road' },
  { base: 'arcade', deep: 3, name: 'The Dead Channel', slug: 'INT. THE DEAD CHANNEL - NO HOUR', end: 'NO SIGNAL', kick: 1.7, up: 0.25, prev: 'u_bowl' },
  { base: 'roof', deep: 4, name: 'The Spires', slug: 'EXT. THE SPIRES - NO HOUR', end: 'LONG WAY DOWN', wind: 1.5, up: 0.25, prev: 'u_arcade' },
  { base: 'deck', deep: 5, name: 'The Ghost Ship', slug: 'EXT. THE GHOST SHIP - NO HOUR', end: 'ALL HANDS LOST', roll: 1.5, up: 0.25, prev: 'u_roof' },
  { base: 'glass', deep: 6, name: 'The Night Garden', slug: 'INT. THE NIGHT GARDEN - NO HOUR', end: 'STILL GROWING', rush: 1.5, up: 0.25, prev: 'u_deck' },
  { base: 'summit', deep: 7, name: 'The Black Sun', slug: 'EXT. THE BLACK SUN - NO HOUR', end: 'DAYBREAK', grav: 0.7, up: 0.2, prev: 'u_glass' }].map(function (u) {
  var b = COURSE_BY_ID[u.base], c = {}, k; for (k in b) c[k] = b[k]; for (k in u) c[k] = u[k];
  c.id = 'u_' + u.base; c.under = true; c.need = u.prev || 'summit'; c.dry = true; c.plainFirst = false; c.d = [Math.min(1, b.d[0] + u.up), Math.min(1, b.d[1] + u.up)]; COURSE_BY_ID[c.id] = c; return c;
});

/* what the generator is asked for on hole h (0-based) of a course */
// the playtest door (parnoir.club/?test): a hidden cup on every hole from 3 to 8, each under a beam of light. Tanner will close this before release
var TESTDOOR = typeof location !== 'undefined' && /[?&#]test\b/.test(location.search + location.hash);
function holeCfg(c, h, deck) {
  return { theme: c.base || c.id, under: !!c.under, back: !!c.back, slip: c.slip || 1, pinW: c.pinW || 0, kick: c.kick || 1, wind: c.wind || 0, rush: c.rush || 1, grav: c.grav || 1, float: c.float || 0, hole: h, d: c.d[0] + (c.d[1] - c.d[0]) * h / (HOLES - 1), big: h === HOLES - 1, tight: false, plain: !!c.plainFirst && h === 0, deck: deck, counts: c.counts, ease: c.ease || 1, cup2: h % 2 === 1 && h < HOLES - 1, cup3: (TESTDOOR && h >= 2 && h <= 7) || (typeof deck === 'number' && h === 2 + Math.abs(deck | 0) % 6), pick: h === 2 || h === 6, roll: c.roll || 0 };   // prizes: two cups on holes 2, 4, 6 and 8; one on the green on holes 3 and 7
}
function holeSeed(seed, h) { return (seed + h * 100003) | 0; }

if (typeof module !== 'undefined') module.exports = { PARKED: PARKED, UNDER: UNDER, COURSES: COURSES, COURSE_BY_ID: COURSE_BY_ID, HOLES: HOLES, holeCfg: holeCfg, holeSeed: holeSeed };
