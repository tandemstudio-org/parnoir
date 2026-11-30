# Par Noir

Roguelike mini golf at night. Every hole has an angle.

Live at https://parnoir.club. Source: [tandemstudio-org/parnoir](https://github.com/tandemstudio-org/parnoir), a Tandem Studio game.

## How it is put together

The whole game is one file, `index.html`, built from `src/`. GitHub Pages serves it from the root of `main`, and `CNAME` points the site at parnoir.club.

| File | What it holds |
| --- | --- |
| `src/holes.js` | The hand-drawn set pieces every hole is stacked from, and which pieces each place deals |
| `src/core.js` | Rules with no graphics: stacking pieces into a hole, ball physics, the bot that sets par |
| `src/courses.js` | One entry per place: name, slugline, difficulty range, per-hole settings, wake-up lines |
| `src/upgrades.js` | The prizes found on the holes and the feats that unlock them |
| `src/render.js` | The picture: floors, lights, set dressing for each place |
| `src/audio.js` | Sound, all synthesized |
| `src/game.js` | The run, the HUD and the flow between holes |

## Commands

```
npm install          # once, for the tests
node build.js        # rebuild index.html after any change in src/
npm test             # check every set piece, then every hole of every course
python3 test/qa.py look              # screenshots of every screen and place into shots/
python3 test/qa.py run road          # a bot plays a full run (road, bowl or arcade)
python3 test/qa.py piece road tee hill pipe cupMound   # build and screenshot one exact stack
python3 test/audio.py                # record each place's track at three wake levels and measure it
node test/gen.js show bowl 7         # draw one hole as text
```

The screenshot tests need Python Playwright and Chrome. Set `CHROME` if Chrome is not at `/usr/bin/google-chrome`.

Always run `node build.js` and commit `index.html` with the source change. The site serves the built file, not `src/`.

## Home screen

`manifest.webmanifest`, `favicon.svg` and `icons/` make the site installable: on a phone, Share then Add to Home Screen gives it the Par Noir icon and opens it full screen. `sw.js` lets it open offline. The page is always fetched fresh when there is a connection, so a new build is never hidden behind a cached one. Bump `CACHE` in `sw.js` if the cached shell ever needs clearing.
