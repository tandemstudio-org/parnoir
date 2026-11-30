# Par Noir: working notes for Claude

Read this before changing anything. It carries the context from the session that built the game, so a new session can pick up without the owner repeating himself.

## What this is

Par Noir is a roguelike mini golf game for the phone browser. It is live at https://parnoir.club, served by GitHub Pages from the root of `main` in `tandemstudio-org/parnoir` (moved from `tannerspaulding/parnoir` on 2026-11-30; the old address redirects). The owner is Tanner. He plays and reviews on his phone, so keep replies short and lead with the result.

Three nine-hole courses, unlocked in order: Roadside Putt-Putt (`road`), The Bowling Alley (`bowl`), The Arcade (`arcade`).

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

## Decided

- 2026-11-30: a "world" is **the cup as a door plus two cups**. Each cup leads into a different next world. This makes real elevation (a height engine: ramps, jumps, drops) the next big piece of work. He liked jumps and camera perspective changes in a reference video.

## Open decisions (Tanner's to make)

1. Whether to drop the score word on the result flash and the prize-name toast as well.

## Housekeeping backlog

- Remove the "UNLOCK ALL (PLAYTEST)" button on the course screen before any public release.
- Tanner's three Par Noir skills (new hole, new course, QA) still describe the prize counter and the older text-heavy screens (QA still asks for `13-shop` screenshots and "takes a prize at most visits"). Update them to match the game. The brand guide was brought up to date on 2026-11-30.
- The run track still draws amber diamonds after holes 2, 4, 6 and 8, where the prize counter used to open. They no longer mean anything.
