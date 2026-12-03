# Par Noir: working notes for Claude

Read this before changing anything. It carries the context from the session that built the game, so a new session can pick up without the owner repeating himself.

## What this is

Par Noir is a roguelike mini golf game for the phone browser. It is live at https://parnoir.club, served by GitHub Pages from the root of `main` in `tandemstudio-org/parnoir` (moved from `tannerspaulding/parnoir` on 2026-11-30; the old address redirects). The owner is Tanner. He plays and reviews on his phone, so keep replies short and lead with the result.

Set two, Planet Nine, has two scenes so far: The Launch Pad (`pad`, unlocked by the Summit) and The Capsule (`cap`, unlocked by the Launch Pad). Set one is seven nine-hole places: Roadside Putt-Putt (`road`), The Bowling Alley (`bowl`), The Arcade (`arcade`), then the poster worlds The Rooftop (`roof`, unlocked by Roadside) The Sun Deck (`deck`, unlocked by the Rooftop) The Glasshouse (`glass`, unlocked by the Sun Deck) and The Summit (`summit`, unlocked by the Glasshouse). The direction for the App Store version (six worlds, midnight to sunrise, red/amber cups branch) is in Tanner's Claude Doc https://claude.ai/artifact/MkAxDU9dPckpwXfMQXcyBk. Playtest any hole with `parnoir.club/?test`.

## Layout

The game is one HTML file, `index.html`, built from `src/` by `node build.js`. Never edit `index.html` by hand.

| File | Holds |
|---|---|
| `src/holes.js` | The hand-drawn 7-column set pieces (`CHUNKS`), each place's `DECKS`, default piece counts |
| `src/core.js` | Hole generator, physics (fixed step 1/240), the par bot |
| `src/courses.js` | The three courses, per-hole settings, seeds |
| `src/upgrades.js` | The 20 prizes and how each is unlocked |
| `src/render.js` | three.js scene (`GFX`): flat shading, lamp pools, colour bloom, cameras |
| `src/audio.js` | Generative music and play-along sounds (`SND`) |
| `src/game.js` | Run and hole flow, HUD, save, screens |
| `src/index.template.html`, `src/style.css` | Page shell and styles |
| `test/` | `gen.js` (pieces and stats), `qa.py` (bot runs, screenshots), `audio.py` (records and measures the sound), `play.py` (browser helper) |
| `manifest.webmanifest`, `favicon.svg`, `icons/`, `sw.js` | Home-screen install and offline support |
| `CNAME`, `.nojekyll` | GitHub Pages settings. Do not remove |

three.js r128 loads from cdnjs. Fonts are Big Shoulders Display and Courier Prime from Google Fonts. The save is `localStorage` key `parnoir.save`, per device.

## Build, check, ship

```
npm install                      # once, for the tests' copy of three.js
node build.js
node test/gen.js pieces          # every set piece must end in ok
node test/gen.js                 # no line may contain FALLBACKS
python3 test/qa.py run road      # also bowl, arcade
python3 test/qa.py look          # screenshots into shots/
python3 test/audio.py            # after any sound change
```

The browser tests need Python Playwright and Chrome (`CHROME` env var if it is not at `/usr/bin/google-chrome`). If they cannot run, say so; do not claim they passed.

Tanner wants changes pushed straight to `main`. The site updates a minute or two after a push. After each push, also republish `index.html` to his Claude artifact (id deaaa8e4-1233-4081-965a-3e50d9bc4e41). The brand guide is a Design System artifact (id 7fc70506-fb0b-454d-8eda-f74c006c9b0d); keep it matching the game. The repo must stay public: a private repo on a free org loses Pages and the site goes down.

The headless tests cannot hear the music, see the real fonts, or feel the drag on a phone. Say that when reporting, and let Tanner be the judge of feel.

## House rules from the owner

These came from direct feedback. Do not undo them without asking.

**Look.** Noir, low-poly, flat shaded, with grit that never distracts. A wide belt of heavy grain across the screen was rejected; grain stays light and only the outer rim of lamp pools is stippled. Colour comes in gradually as a run goes on. Neighbouring holes are visible around the one being played, like a real putt-putt course. Water and every fall-in hazard must read at a glance: steel-blue water with a rim and ripples, dashed amber caution edges. One red thing per scene besides the flag.

**Text.** Bare minimum. No narration, labels or result chips. Hazards are explained with small picture tiles the first time they appear. The result of a hole is a brief flash over the camera dive, not a screen. Corner buttons are icons.

**Sound.** The generative track is the star and it must always be calming: slow lo-fi hip hop in a J Dilla feel (72, 80 and 86 bpm by course), never EDM. Hard limits: no note above about 1 kHz, a master low-pass at 3.4 kHz, no noise beds above 400 Hz, music from the first second. Drums sit forward and a little gritty at times; pads sit back and ebb. Banks, bumpers and surfaces play along as percussion, snapped to the grid, with short echoes that never pile up. Effects for holing out must not overpower the track. The track is different every time, even on the same hole, and changes land on a downbeat. Hole-to-hole transitions are smooth and in time.

**Play.** Holes should be fun and varied, not brutal. Difficulty ramps slowly. Every set piece blocks the straight middle line. Par is the bot's score plus one, plus one more on long holes. Five spare strokes to start. Moving sweepers push a resting ball at no stroke cost.

**Prizes.** There is no shop and no "take one or pass" counter; that idea was rejected. Prizes are found on the hole: one sitting on the green on some holes, and one behind a second, amber cup on others.

## Mistakes already made once

- `osc()` in `src/audio.js` must stay in its multi-line form. Twice a `//` comment appended to a one-line version commented out the rest of the statement and every note became a stuck 440 Hz tone. Never add comments to the middle of a line by string replacement, and always read the table `test/audio.py` prints.
- High electric-piano partials added to make the mix "less dull" produced piercing tones around 2 to 3 kHz. The calm limits above exist because of that.
- A phone can show a stale build. `sw.js` therefore fetches the page from the network first and only falls back to its saved copy offline. Keep it that way, and bump `CACHE` in `sw.js` if the saved shell ever needs clearing.

## Not yet seen or tested

- The amber cup may not be harder to reach than the red cup.
- With no shop, tickets are earned but never spent: a bot run ends with 35 to 48. Decide what tickets are for, or drop them.
- Indoor neighbour-hole layout (bowling looked right in a screenshot on 2026-11-30), the wireframe ending, the dive camera and the result flash have not been checked in a screenshot.
- Adding the site to a phone home screen has not been tested on a real phone.

## Height engine (started 2026-11-30)

- A piece can carry a `lift` list beside `rows` (legend in `src/holes.js`): flat levels `0`-`9`, ramps `a`-`d` up and `A`-`D` down. Both end rows stay at level 0.
- `core.js`: `world.lo`/`world.hi` per cell, `floorAt()`, `cellFloor()`. The ball has a real height `b.y`; `b.fly` is set when it leaves a ledge or a ramp lip, and it falls under `GRAV`. A raised edge more than `STEP` up is a wall. `bfs` only lets the ball roll down a step, and links a ramp lip to the cells it can land on. Jump pads and HOP still use the older fake `b.air` arc.
- `render.js`: everything a cell draws is raised with `GB.lift`; raised floors get a cliff face and a bone lip; ramps get treads and an arrow. Neighbour holes are still drawn flat.
- First pieces, Roadside only: `mesa` (ramp up to a deck with a block, drop off the far edge) and `kicker` (a lip that throws the ball over a pond, or the long way round the dry edge).
- Next: try it on a phone, then more height pieces, then the cup as a door into another world.

## Poster worlds and steered music (2026-12-01)

- Poster worlds use `MOOD[theme]` in `render.js` (sky, fog, grain, lamp strength) instead of the noir rain, moon and skyline. The Rooftop: buildings down to a street with crawling car lights, a hazy three-band skyline, one roof set piece per hole (`roofSet`), and a free fall between holes (`fall: true` on the course; `GFX.fallShot`). The Sun Deck: a liner deck over a pale sea, stepped coral clouds, a red life ring on the mast as its one red thing, and a deck that rolls (`roll: 1`; `rollAt()` and `ROLL_A` in `core.js` push a moving ball sideways, the camera leans with it, `SND.sway` bends the keys). A rip-cord icon (`b-steady`, saved as `S.flags.steady`) stops the camera lean for anyone who feels seasick; it glows the first time the deck appears. The drift on the ball stays.
- The track is steered by play: each ticket adds a layer for the rest of the hole (`SND.layer`), quick or slow shots lean the tempo up to 3 bpm and change the hats (`SND.setPace`), the amber cup sends the next hole into a brighter mode, air time opens the filter (`SND.air`). The full plan is a table in the direction doc.
- A back icon mid-run keeps the run in `S.paused[course]`; that place's card resumes it.
- The Glasshouse (2026-12-01, rebuilt from Tanner's photo references): the whole course and its garden sit INSIDE one enormous glass hall (Tanner was explicit). The hall: stone plinth, glazed side walls with arched bays, a curved glass vault on sage-green iron ribs, a ridge lantern, two rows of iron columns, glass gables with fan windows. The garden must be extremely dense, organic and look like real plants (Tanner rejected icosphere blobs on 2026-12-01: "more real", and planted "all the way up to the edge of each hole"). The planting engine in the glass branch builds real forms leaf by leaf (ferns, broad-leaf clumps, strap rosettes, bananas, feather and fan palms, tree ferns, bamboo, leafy shrubs, flower heads and spires, grasses, mossy rocks), each once in a detailed and a simple version (`protos`), drawn with `THREE.InstancedMesh` and `GARDEN_VS`. A 0.25 grid holds each spot's distance from the nearest green (`dist`, main hole and fly-over holes), and `BANDS` plants by that distance: edging hard against the rail, low clumps, shrubs, then trees. Drifts of one kind with others mixed in. No tall plants behind the tee (`corridor`) or along the fly-over (`flyway`). The floor is moss, not lawn or bare soil. About 21,000 plants and 900k triangles; if a phone runs under 40 fps the garden thins to 60% then 35% (`GQ`, `gq`). Its idea is currents: `n` `s` `e` `w` in a piece's rows are shallow channels (`world.flow`) that carry the ball at `FLOW_V`, even from rest; every current must run out onto dry floor, never in a loop. They draw with their own moving-ripple shader (`FLOW_FS`). The track is 84 bpm kalimba, and riding a current plays a plucked run up or down with the flow (`SND.flow`).
- A new run opens with a fly-over (`GFX.tourShot`): holes 4-9 are drawn behind the tee (`buildHole`'s `tour` list; the deck grows astern to hold them), and the camera flies from the last hole to the first. A tap skips it. Resumed runs skip it.

## The Summit (2026-12-01)

- Seventh place, `summit`, unlocked by the Glasshouse, `fall: true` like the Rooftop. Sunrise above the clouds, 70 bpm.
- Its idea is open sky: water cells are gaps clean through the island (nothing is drawn; the caution dashes stay). Pieces `leap`, `spires`, `saddle`, `ledges`, plus the height pieces.
- `island()` in `render.js` builds each hole's rock island from a cell grid, drawn as a faceted hull (Tanner found square steps too chunky, 2026-12-01): shore corners pulled into diagonals, the underside one skin of triangles hanging deepest in the middle, holes punched where the hole has gaps. Rims are thin so a gap shows the bright cloud sea. The `summit` dressing branch adds pines, boulders, flowers, a string of flags, a red tent, floating islets with waterfalls, the cloud sea, snow peaks and the sun. `camera.far` is 520 here, 160 elsewhere.
- `sky` in `buildHole` means the Rooftop or the Summit (next holes sit lower, for the free fall).

## Town map and opening (2026-12-01)

- The place picker is a town at night seen from above, not cards (Tanner asked for this). Keep it fine, not chunky (his feedback, 2026-12-01): thin bone outlines, small lamps, grids of small windows, a faceted mountain (`peak`), a faint street grid. `GFX.buildTown(list)` builds seven small models far off at x = -3000 (`TOWN_AT`), dark until a place is open; a newly opened place's lamps flick on once (`S.seenOpen`). Nine pips at each foot show stars per hole; a pale beacon marks a found hidden cup. Camera mode `town`; `townFocus`, `townPan`, `townPoints` (screen spots for the invisible tap targets in `#town-hits`). Tapping a place flies to it and shows `#town-cap` with the name and PLAY.
- The opening (`GFX.openShot`, first title of a visit): close on the demo hole's cup, a ball rolls in and drops, the title fades in, the camera lifts. Skipped under automation unless the address has `?open`.

## Character pass (2026-12-01, Tanner: "every level needs a little more character")

- Roadside: every hole has an old-school putt-putt landmark just past the cup, floodlit (`puttSet` in `render.js`, by hole number: windmill, lighthouse, castle, loop, wishing well, rocket, barn, big wheel, giant golf ball). `hole.spins` turns the sails and the wheel.
- Map: opens zoomed on the place you are up to (`here` on the list item in `courses()`); a bouncing white ball marks it and the next hole's pip has a pulsing ring. Tanner's rule: always show the least needed. Map models should look like the real place in small (the Roadside model has its nine greens and landmarks). The harbour is a natural bay, never a rectangle.
- The dive camera must never look dead straight down (it twitched).
- A hole in one is always three stars. The fly-over and neighbour holes are drawn in full by `ghostHole` (heights, ramps, hazard edges, bumpers, arms, tickets, cups), because the stripped-down ones read as made-up holes.
- Playtest door (`?test`, `TESTDOOR` in `courses.js`): a hidden cup on every hole 3 to 8 under a white marker pole (the ball rolls through it), and a MINI GAMES list of all six in the hole picker. Tanner wants this closed before release.
- The Bowling Alley is an old shut alley (from his photos): the course is laid over real lanes (boards, gutters, arrows) that run to pin decks under a faded teal masking unit; pink and mustard curtains and neon pins on the back wall; ball return, moulded seats, a bank under a dust sheet. No visible playtest button on the map (he said no); the door is the `?test` address only.
- The Arcade is late 80s into the 90s (from his photos): patterned carpet, ranks of upright cabinets with lit marquees and pixel screens facing the camera end, a pinball row on the tee side, two sit-down racers by the tee, a claw machine by the cup, skee-ball lanes, a booth, neon tubes and a pinball-art mural on the back wall. It glows from the first hole and brightens as the place wakes; the red screen is its one red thing.
- The Rooftop has a whole city under it (he asked for "a depth of city detail beneath it"): every lot between the avenues holds a lower building with bands of glass, some rooms lit, a shopfront or a tall sign, and a tank, vents, skylight, stair hut, billboard or mast on its roof; cross streets with traffic (`hole.cars` entries can move along x with `ax`), kerb lamps, crossings, small parks, and an elevated line with a train. The haze was thinned (`MOOD.roof` fog 26 to 170) so it can be seen; you see most of it in the fall between holes and the fly-over.
- Still to do: nothing from this pass. Open: whether mini games can be replayed from the map for tickets, and whether worlds unlock by stars.

## Stars and hidden cups (2026-12-01)

- Three stars per hole, saved as bits in `S.stars[course][hole]`: 1 holed out, 2 par or better, 4 every ticket on the green. Shown on the result flash (`#st-stars`) and as a count on each place card.
- One hole in every run (holes 3 to 8, picked from the run seed in `holeCfg`, `cup3`) hides a third cup: `world.cup3`, small, no ring or flag, tucked against a wall; its rim glints every few seconds (`hole.glint`). Sinking it sends a `sink` event with `hid`, pays 5 tickets and counts in `S.hidden[course]`. The par bot ignores it.
- Mini games (all six built 2026-12-01): every hidden cup opens one, `BONUS_OF` in `game.js`: Roadside Skee-ball (`skee`), Bowling Ten pins (`pins`), Rooftop Long drop (`drop`), Sun Deck Shuffleboard (`shuffle`), Glasshouse Rapids (`rapids`), Summit Long jump (`jump`); the Arcade opens any of them. `bonusWorld(kind)` in `core.js` builds the room from the `bonus: true` pieces and sets how it scores: `world.rings` (drop into a ring), `world.zones` (painted bands, where the ball rests), `world.bull` (rings round the cup), or pins down times ten with `topple()` knocking pins on. `bonusScore()` is the one place the score is worked out. One putt, a ticket per ten, best in `S.bonus[kind]`. Check a layout with a shot simulator at a 1/240 step (a 1/120 step makes steep ramps act as walls).
- Every room is drawn in theme `void`, "the other side" (Tanner: lots of depth, and it should feel like shooting off to another dimension and back): the lane hangs on a slab over a lit grid with pillars far below, drifting crystals, a gate behind the cup, a tunnel of turning rings and a ringed planet; an accent colour per game (`VACC`). `GFX.warpShot` flies in spinning with the lens pulled wide; the way back is a fall onto the next hole. In the sky places the camera goes straight from the cup into the warp.
- Planned (Tanner's ideas, same day): a mini game behind every hidden cup; finishing the Summit opens the Underside, every world mirrored and played from below; the place cards become a lit bird's-eye map with an opening sequence. See project memory.

## Tickets, endings, pins, the Underside (2026-12-01)

- Tickets have a job. `S.wallet` keeps every ticket earned across runs. On the map: a wallet chip (`#town-wal`) opens the ticket booth (`EGGS` in `game.js`: BIG BALL 25, COMET 40, NIGHT VISION 60; tap to buy, tap again to switch on or off), and a place whose hidden cup has been found shows a replay button for its mini game (`REPLAY` = 5 tickets). Tanner wants "a few really cool Easter eggs"; add more to `EGGS`.
- Each place ends on its own words (`end` on the course): LAST CALL, FINAL FRAME, GAME OVER, TOP FLOOR, LAND HO, IN BLOOM, FIRST LIGHT.
- Pins (Tanner: easier to knock down, scatter more, and move the music): a ball above speed 1.1 knocks a pin; `topple()` runs for every rack, not only Ten pins; a struck pin is thrown, skids and spins (`knockPin`); pins that fall together play one after another on the grid as woodblock plus kit, every second pin adds a track layer and a strike adds two.
- In a mini game room the pull is remapped (`0.7 + 0.3 * power` in `shoot`) so any putt reaches the far end. Tanner could not reach the pins before this.
- The Underside (started; Tanner: dark, mysterious, goth noir, underworld, Batman inspired, some worlds very dark and ethereal): `UNDER` in `courses.js` holds `u_road`, "Roadside, the Underside", opened by clearing the Summit, listed in `?test`. Theme `under` (`world.theme`; `world.base` is the place it mirrors): red sky, black torn clouds, pale moon, bats, deco towers with pinprick windows, brick walk-ups with fire escapes and one vertical HOTEL sign, an elevated line with a train, a wet street with red puddles. Its rule is a wet street (`slip: 0.72` lowers friction). Not done yet: the holes are new harder layouts, not true mirrors played cup to tee; no map entry; the other six worlds.

## The Underside arc (2026-12-02, Tanner: "continue with that for the remainder of worlds; an arc that builds and makes sense thematically, visually, sonically and difficulty")

- Seven Underside worlds played in order, each one deeper (`deep` 1 to 7 on the `UNDER` entry; `prev` chains the unlocks: Summit opens `u_road`, clearing each opens the next). Each has one changed rule.
- The plan: 1 Roadside, the Underside (wet streets, `slip`), 2 The Crypt Lanes (stone pins, `pinW`), 3 Arcade: The Dead Channel (static, green phosphor; bumpers kick twice as hard), 4 Rooftop: The Spires (gothic towers, lightning; wind gusts), 5 Sun Deck: The Ghost Ship (fog, black water, green lanterns; harder roll), 6 Glasshouse: The Night Garden (glowing plants; faster currents, because reversed ones could pin a ball against a wall), 7 Summit: The Black Sun (eclipse, stars below; low gravity; the last putt breaks the eclipse into the real sunrise).
- Look: red and black, then colder, then glowing, then one ring of light. Each still has exactly one red thing.
- Theme keys: `world.theme` is `under` for Roadside and `u_<base>` for the rest (`world.base` is the place it mirrors). Each needs `PAL`, `PALC`, `MOOD` and a dressing branch in `render.js` under that key.
- Sound: `SND.setTrack(id, seed, lift, bright, deep)`. In `audio.js`, `deep` lowers the key (`DROP`), turns every place minor and from 4 Phrygian, slows the tempo (1 + 1.5 per step), lengthens the echo and hall sends, takes the top off the mix, and from 3 removes players (`BAND`): lead, then arp, then chords or drums, until 7 is drone and bass plus whatever the ball rings. Sinking the last hole of 7 calls `SND.rise()`: every player comes back in.
- All seven are built (2026-12-02). The Crypt Lanes (`u_bowl`, indoor): lanes of black stone down a nave to racks of candles set up like pins, piers and pointed arches down both sides (nothing crosses over the green), tombs, iron candle stands, candles on the flags, lancet windows and a red rose window in the end wall. Pins need a ball above speed 2.5.
- The Dead Channel (`u_arcade`, indoor) reuses the Arcade branch with `dead` set: `nz()` turns every colour phosphor green, every screen shows static (glow mode 3 never settles), the mural is a wall of dead sets, the neon tubes are out, and the one red screen is the last channel on. Bumpers throw the ball 1.7 times harder (`kick`).
- Worlds 4 to 7 are "night skins": `buildHole` keeps `key = world.theme` for `PAL`, `PALC`, `MOOD` and `GRADE`, and sets `theme` back to the base place so its whole dressing branch runs; `night` is true. Afterwards everything the dressing drew into `st` (not the green, not neighbour holes, not glowing things) goes through `GRADE[key]`. Additions go under `if (night)` in the place's branch.
- The Spires (`u_roof`): the Rooftop city graded to black and violet so only the windows show, a steeple and four pinnacles on every tower, a storm (`MOOD.storm` turns lightning and thunder back on). Rule: wind (`wind`, `gustAt()` in `core.js`) pushes a moving ball sideways in gusts; pale streaks run across the green with each gust (`hole.gust`).
- The Ghost Ship (`u_deck`): the liner graded to grey-teal in thick pale fog (`fogNear` 5, `fogFar` 46), a small drowned moon in place of the sun, green lanterns down both rails with pools on the planks; the red life ring is still its one red thing. Rule: the deck rolls harder (`roll: 1.5`). The grade covers only the hull and sea (`gA` to `gB`) and the dressing (`gC` on), never bumpers, lamps or neighbour holes.
- The Night Garden (`u_glass`): the hall graded blue-black; the plants are turned in `GARDEN_VS` by the `uNight` uniform: every plant a dark blue shape, flowers keep their colour and glow, and about 45% of plants glow cyan to violet, more the taller they are. Currents glow cyan (`PAL.u_glass.flow`). Rule: currents run 1.5 times faster (`rush`).
- The Black Sun (`u_summit`): the islands graded to violet-black (the red tent is kept red), the cloud sea gone dark with stars scattered where it was, and the sun as a dark disc with a ring and streamers of light (`hole.eclipse`; its glow follows `sunrise`, so the win screen's sunrise fills the disc back in). Rule: weak gravity (`grav: 0.7`), so jumps carry further and ramps are easier to climb.
- The way in is on the map: once the Summit is cleared (or under `?test` / unlock all), each place's caption has a small moon button (`data-flip`, `townUnder` in `game.js`). It turns the caption over to that place's Underside: red name, its own stars and best, PLAY, or `CLEAR <the one before>` if locked.
- Not done: holes are harder layouts, not true mirrors played cup to tee. The map itself does not change when flipped. The eclipse is built but has NOT been seen in any screenshot: the cameras look down, the horizon sits at the top of the screen and the peaks hide the disc (it now sits at the old sun's spot, scale 1.6). It needs placing where the play camera sees it, or a camera move that looks up at it. None of it has been seen on a phone or heard by a person.

## Underside rethink, Roadside prototype (2026-12-02)

- Tanner on the seven Underside worlds: "too/so similar to the primary world", maybe "too boring for the player". He chose to try, on Roadside only, backwards plus looking up plus lit by the ball. The other six are unchanged until he has played it.
- `back: true` on the `u_road` entry in `UNDER`. `flipWorld()` in `core.js` turns the finished green end for end before the reach check: tee where the cup was, cup where the tee was, slopes, currents, ramps, pipes and bars turned with it. Layouts the ball cannot finish this way are thrown out by the usual checks.
- `render.js`, when `world.back`: the play camera sits at half height and looks up the hole, so the city fills the top of the screen. About two seconds after the hole is shown the lights go out (`uDark`, only inside the green's box `uBox`): the green is lit by the ball (`uBall`, radius 4.4), the cup light, glowing things (caution dashes, tickets, flags), and `GFX.flash(k)`, which `game.js` calls on every shot, bank, bumper, bar and splash.
- Not judged by a person yet: whether aiming from the low camera feels right (the drag angle is still the world angle), whether it is too dark on a phone, and whether flipped holes are fun. Weak gravity toward the sky was not tried.

## The continent map (2026-12-02)

- Tanner played the backwards, dark Roadside: "a bit dark and too difficult", and asked for "a completely different direction". `back: true` is off on `u_road` (the code for it stays: `flipWorld`, `uDark`, `GFX.flash`). Do not build more Underside until he says.
- New direction (his words): the places live on one "continent"; it should feel like moving on to a new place, with movement between them like Super Mario World; clean, easy to understand, still Par Noir. He asked what to call the places; proposed "haunts" and the map "The Long Way Round", not yet confirmed.
- First pass in `buildTown`: one long island in a steel-blue sea (`coastW`, `coastE`, `taper`, `inSea`), a thin bone coast line over a low cliff, the bay kept on the west side for the liner. The street grid is gone and the houses are thinned to a few, mostly trees. One road: lit bone line as far as the places that are open, dim dots beyond, a disc on the road at each open place and a dim ring at each locked one. The white ball sits on the road (`town.ballS`, `town.ballTo`, `town.pathAt`) and rolls along it to whichever open place is picked (`townFocus`).
- Not done: side roads to found mini games, a name on the map, any change to the place models, and a look at it on a phone.

## The Underside is dropped (2026-12-02)

- Tanner: "abandon the underside. It feels limiting." `UNDER_ON = false` in `courses.js` hides the moon button on the map and the Underside rows in `?test`. The seven worlds stay in the code; do not build on them or bring them back unless he asks.
- What he wants instead: "move on to the next island", to "really draw players in with a level of depth to the game and new visuals and sonic experiences". A second island with new places is the next piece of work; its theme is his to pick.

## Island two: The Back Lot (started 2026-12-02)

- Tanner picked it ("Run with it") from four directions: an old film studio shut for the night. Every place on the island is a different picture with its own look and score, and the idea that carries through is that the sets move.
- First place: Dry Gulch (`west`, `isle: 2`, opened by the Summit, ends on THAT'S A WRAP). A western street built for the camera: false fronts one board thick with braces behind (`front()` in the `west` branch, lining the whole street including the fly-over), a painted sunset on scaffolding far behind the cup (a glow mesh with no fog, wakes at 0.5), sound stages, the studio water tower, lamps on stands, a camera on a dolly, barrels, prop cactus. The red lamp over a stage door is its one red thing. The green is planks, sand is dust.
- Moving sets: `'S'` in a piece's rows is a scenery flat two cells wide on a track. It is a bar of kind `slide` (`amp` 1.5, `speed`, `phase`); `barState` returns its offset `dx` and speed `vx`, `hitBars` uses them, so it shoves a resting ball like a sweeper. Keep its row five cells of open floor so there is always a way past. Pieces: `flat`, `corral`, `saloon`, `twoflats`, `trough`.
- Track: `STYLES.west`, flavor `twang`: 74 bpm natural minor, a low plucked guitar on the chords layer and a hollow knock like hooves on the drums layer. It passed `test/audio.py`'s limits; nobody has heard it yet.
- Map: island two is a small island off the north-west shore (`TOWN_AT.west`), reached by a dashed lane across the water from the foot of the mountain; the ball crosses it.
- Superseded on 2026-12-03: Dry Gulch is parked and the island is now the sci-fi set Planet Nine (see below). He also said "we also need to change some game play basics" and has not yet said which.

## One storyline (Tanner's standing rule, 2026-12-02)

- Tanner: "Make sure all future levels/worlds/islands tie together in story line." Every new level, world and island must fit one storyline, including how island one connects to the Back Lot. Bring him a story outline before building the next place.
- For the Back Lot he agreed to keep a through line; the coordinator's pick was "one night of shooting" (the same crew gear, lamps and water tower in every place, moving through the lot from dusk to dawn). He did not name the option himself, so check before relying on it.
- Outline proposed to him on 2026-12-02 and NOT yet approved: every island is one night from dusk to dawn; in every shut place somebody has left one red light on and the player is following it (this is the existing "one red thing" rule given a meaning); island one is the town, ending at sunrise on the Summit with the Back Lot's lamps coming on across the water; the Back Lot is night two, where the red light is the camera's "rolling" lamp. Do not build Blind Alley, Planet Nine or Castle Dread until he answers.

## Set two is one sci-fi movie: Planet Nine (Tanner, 2026-12-03)

- Tanner: each set is one movie in one genre, and set two is a sci-fi movie. He also asked for a new layer of challenge or different gravity rules across the set, hole shapes with fewer right angles, and "some rolling ground and not all flat and ramps". He picked the plan on a decision card: "Yes, start with the Launch Pad", with Dry Gulch parked for a later western set. Blind Alley and Castle Dread are on hold.
- The plan he picked: "Planet Nine", a cheap 1950s space picture shot overnight on the Back Lot. The red light the player follows is the camera's "rolling" lamp. The rule for the whole set is that gravity pulls. Scenes: 1 The Launch Pad (rolling ground), 2 The Capsule (weak gravity), 3 The Crater Field (bowls), 4 The Rings (moons to slingshot round), 5 The Saucer (a floor that tilts toward a moving centre, ending at dawn). Only scene 1 is built.
- The Launch Pad (`pad`, `isle: 2`, opened by the Summit, ends on LIFT OFF) took Dry Gulch's spot on the map. Dry Gulch (`west`) is in `PARKED` in `courses.js`: still in `COURSE_BY_ID` and the `?test` list, not on the map.
- Rolling ground: `'m'` a mound, `'u'` a hollow, `'U'` the cup at the bottom of a shallow hollow. They go in `world.hills` as `{x, z, r, h}`. `hillAt()` and `hillGrad()` in `core.js`; `floorAt()` includes them, so the ball, tickets, flags and the aim line all follow the ground. A ball on a lean steeper than friction does not come to rest. A world with hills always has `lo`/`hi` arrays (zeros). Do not put hills in a piece that also has `lift`, or next to water or sand (those cells are not cut into facets).
- Cut corners: `'5' '6' '8' '9'` in a piece make a cell half solid with a 45 degree face (`world.diag`, 1 to 4: solid half top-left, top-right, bottom-left, bottom-right). Both solid sides must meet a wall, a block or the edge. `DECKS[theme].tees` can name the tee piece (`teeRound`).
- Drawing: `turfCell()` in `buildHole` cuts a cell near a hill into 4 by 4 facets, paler when high and darker when low, and draws a cut corner as a bone wedge. Dark contour rings mark every swell (whole on a mound, dashed in a hollow). Where a world has hills the lot floor is laid round the green, not under it (`pit`, `lot()`), because a hollow goes below it.
- Round pass (2026-12-03, Tanner on the first build: "Still too similar to the first movie. Too boxy. I do like the mounds and hollows", and hole 2 was "a single pull hole in one every time and too easy"). `DECKS.pad.round` makes `tryGen` sweep every outside corner of the green into a quarter circle (`world.fillets`, radius 2 cells where the room allows and 1 where not; `world.cut` marks the cells). The ball banks off the curve in `stepBall`. `filletArc()` in `render.js` covers the corner outside the curve in the ground colour and draws a curved rail; straight rails skip cut cells (`inr`). A round green is one tone, no checkerboard. `'k'` is a boulder (a bumper with `rock: true` that does not kick). Every pad piece is now a seven-wide round room with a neck at each end, built from boulders, mounds and hollows; none of the first movie's pieces are in the deck. Keep the two-by-two corner cells of a room empty. No piece or cup gives a straight putt at the cup (checked with 247 near-straight shots each); the bot needs 2 or more on every hole and the average par is about 40.
- Look (`pad` branch): a plywood rocket on a launch table with a scaffold gantry, a painted night sky with the ringed planet on a wall of canvas, floodlights, steam at stage 3, fuel drums, round tanks, prop moon rocks, the water tower and sound stages. The camera's red lamp is the one red thing.
- Track: `STYLES.pad`, flavor `radio`: 76 bpm Lydian, a 740 Hz radio beep on the drums layer, a countdown that steps down the scale once a bar on the chords layer, a theremin (two detuned sines) on the lead.
- The Capsule (`cap`, built 2026-12-03 on Tanner's "Build the capsule"; `indoor`, opened by the Launch Pad, ends on WEIGHTLESS). Rule: weightless. `grav: 0.55`, and `float: 2.4`: a ball that reaches an open hatch (the water cells, drawn black with stars) at speed 2.4 or more floats across (`b.flt`, friction times 0.12, drawn hovering with `b.hov`); slower and it falls in. `bfs` treats hatches as passable when `world.float` is set, and `test/gen.js` passes `float` for cap pieces. Rocks (`'k'`) draw as canisters here. Pieces: `hatch`, `airlock`, `shortcut`, `ledge`, `pods`, `bunk`, `reactor`, `vent`, `gauntlet`, `cupHatch`, plus round pad pieces. The bot can still ace `bunk` and `vent` with an angled float; no near-straight ace exists.
- Capsule look (`cap` branch): a nose bulkhead behind the cup with a round window on the planet, a control board that wakes row by row, two seats, ribbed hull walls with portholes and a pipe just outside the neighbour holes, deck-plate seams, lockers, air bottles, stools, studio lamps on stands (they cast the pools) and the camera with the red lamp. The glowing floor grid is hidden here. Track `STYLES.cap`, flavor `hum`: 72 bpm Dorian, a beating low hum on the chords layer, a 587 Hz echoing ping on the drums layer, the theremin lead.
- Wide pass (2026-12-03, Tanner on both scenes: "still way too basic feeling for a second set of worlds", "the layout of the holes especially", "too simple and easy"). Set two's greens are eleven cells wide: `tryGen` takes the width from the tee piece's rows (`cw`), so a piece can bend, fork and double back (`switchback`, `pocket`, `fork`, `chicane`, `maze`). Every pad and cap piece was redrawn at eleven wide and the old seven-wide ones were deleted (four of them had been silently overridden by same-named pieces further down `CHUNKS`: never reuse a piece name). Necks are columns 4 to 6. Tee `teeWide`, test filler `openWide`, cups `cupDish`, `cupHook`, `cupMoon`, `cupIsle`. `counts` are `[1,1,1,1,2,2,2,2,2]` because pieces are longer; average par about 45 to 46 and the bot needs about 40 strokes (it was 28).
- Moons: `'G'` is a gravity well. A solid ball (a bumper with `rock` and `moon`) plus an entry in `world.wells` (`WELL_R` 3.1, `WELL_G` 8.5 in `core.js`): a ball moving faster than 0.45 is pulled toward it, harder the closer it passes; a ball at rest is left alone. The aim line bends with it for free because it is drawn from `simShot`. Drawn as a faceted ball with three dashed rings on the floor; called GYRO in the Capsule. Hazard tile key `well`. It has no sound of its own yet.
- Hatch hint (2026-12-03, Tanner sent a screenshot of a hatch asking "What is this obstacle supposed to do?"): while aiming in a `float` world, `aimPreview` calls `GFX.floatHint(n)` from the simulated shot (`b.hatch === 2` floated, ball lost = would drop in): the hatch edges turn pale blue when the shot will float across and flicker amber when it will fall.
- Not done: scenes 3 to 5; the play camera does not widen for an eleven-wide green (the room by the tee can touch the screen edge); the map island's art and the game's wording have not been reworked to "sets" and "scenes"; nothing in set two has been played on a phone or heard by a person since the wide pass.

## Names: set, scene (Tanner, 2026-12-02)

- Tanner: call each setting with its holes a "scene", and "what if each island was actually a set". So island = set, place = scene; this replaces the unconfirmed "haunts". He asked for a loose plot line for each movie built from its scenes. Read as: each set is one movie. Plots proposed the same evening ("The Long Way Round" for the Town, "The Last Reel" for the Back Lot) and not yet approved. Code ids and the word "hole" are unchanged.

## Decided

- 2026-11-30: a "world" is **the cup as a door plus two cups**. Each cup leads into a different next world. This makes real elevation (a height engine: ramps, jumps, drops) the next big piece of work. He liked jumps and camera perspective changes in a reference video.

## Open decisions (Tanner's to make)

1. Whether to drop the score word on the result flash and the prize-name toast as well.

## Housekeeping backlog

- Keep the "UNLOCK ALL (PLAYTEST)" button for now (Tanner, 2026-11-30). Remove it only when he says.
- Tanner's three Par Noir skills (new hole, new course, QA) still describe the prize counter and the older text-heavy screens (QA still asks for `13-shop` screenshots and "takes a prize at most visits"). Update them to match the game. The brand guide was brought up to date on 2026-11-30.
- The run track still draws amber diamonds after holes 2, 4, 6 and 8, where the prize counter used to open. They no longer mean anything.
