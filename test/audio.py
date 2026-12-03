"""Sound check for Par Noir. Records each place's track at three wake levels inside headless Chrome and measures it.
  python3 test/audio.py            prints a table and writes shots/audio-<place>-<level>.wav to listen to
It cannot judge taste. It catches silence, clipping, a constant narrow buzz, and too much hiss.
It also checks the play-along layer: hits snap to the grid, echoes die within three bars, and surface effects reset."""
import sys, os, base64, subprocess, wave
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from play import run, ROOT

REC = """async ([id, p, secs, lay]) => {
  SND.init(); SND.setRain(id === 'road' ? 1 : 0); SND.setTrack(id, 4242 + Math.round(p * 4) + (lay || 0)); SND.setPower(p); SND.layer(lay || 0); SND.setPace(lay ? 1 : 0);
  const d = SND._dbg(); await d.ac.resume();
  await new Promise(r => setTimeout(r, 2500));
  const dest = d.ac.createMediaStreamDestination(); d.out.connect(dest);
  const rec = new MediaRecorder(dest.stream), chunks = []; rec.ondataavailable = e => chunks.push(e.data);
  rec.start(); await new Promise(r => setTimeout(r, secs * 1000)); rec.stop(); await new Promise(r => rec.onstop = r);
  d.out.disconnect(dest);
  const buf = new Uint8Array(await new Blob(chunks).arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]);
  return btoa(s);
}"""
PLAY = """async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), out = {};
  SND.setRain(0); SND.setPace(0); SND.layer(0); SND.setTrack('arcade', 99); SND.setPower(0.5); const d = SND._dbg(), g = 60 / d.track.bpm / 8; await sleep(600);
  let wait = 0, off = 0;
  for (let i = 0; i < 300; i++) { const t = d.ac.currentTime + Math.random() * 0.5, q = d.snap(t), n = (q - d.next()) / g; wait = Math.max(wait, q - t); if (q < t - 1e-6) wait = 9; off = Math.max(off, Math.abs(n - Math.round(n))); }
  out.grid = g; out.maxWait = wait; out.offGrid = off;
  SND.play('putt', 0.8); let peak = 0;
  for (let i = 0; i < 40; i++) { SND.play('bank', 1 + Math.random() * 5); if (i % 5 === 0) SND.play('bumper'); if (i % 7 === 0) SND.play('pin'); peak = Math.max(peak, d.ghost().length); await sleep(45); }
  out.ghostPeak = peak; await sleep(7200); out.ghostAfter = d.ghost().length;
  const base = d.base(); out.base = base;
  SND.surface('sand', 0); await sleep(500); out.toneSand = d.tone.frequency.value; await sleep(2600); out.toneRest = d.tone.frequency.value;
  SND.aim(1); await sleep(300); out.tensionOn = d.tension(); SND.aim(null); await sleep(300); out.tensionOff = d.tension();
  SND.aim(0.7); await sleep(200); SND.play('putt', 0.5); out.tensionAfterPutt = d.tension();
  return out;
}"""
BANDS = [(20, 150), (150, 600), (600, 2500), (2500, 6000), (6000, 16000)]
rows, bad = [], []
def steps(pg, out):
    pg.wait_for_timeout(1200)
    for cid in ['title', 'road', 'bowl', 'arcade', 'roof', 'deck', 'glass', 'summit', 'west', 'pad', 'cap']:
        for p, lay in [(0, 0), (0.5, 0), (1, 0), (1, 5)]:   # the last row is the full mix plus every ticket layer, played quickly
            b64 = pg.evaluate(REC, [cid, p, 14 if p >= 1 else 9, lay])   # tracks vary from bar to bar now, so the full mix gets a longer listen
            webm = os.path.join(out, 'a.webm'); wav = os.path.join(out, 'audio-%s-%d.wav' % (cid, (round(p * 4) + lay)))
            open(webm, 'wb').write(base64.b64decode(b64))
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', webm, '-ac', '1', '-ar', '44100', wav], check=True); os.remove(webm)
            w = wave.open(wav); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(float) / 32768
            S = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2; f = np.fft.rfftfreq(len(x), 1 / 44100); tot = S.sum() + 1e-12
            share = [S[(f >= a) & (f < b)].sum() / tot for a, b in BANDS]
            rms = np.sqrt((x ** 2).mean()); peak = np.abs(x).max()
            # how much the loudness moves from one 50 ms slice to the next: a steady buzz or hiss scores near 0, a beat scores high
            fr = x[:len(x) // 2205 * 2205].reshape(-1, 2205); e = np.sqrt((fr ** 2).mean(1)) + 1e-6; move = float(np.std(e) / np.mean(e))
            rows.append((cid, (round(p * 4) + lay), rms, peak, move, share))
            if rms < 0.004: bad.append('%s level %d is close to silent' % (cid, (round(p * 4) + lay)))
            if peak > 0.98: bad.append('%s level %d clips' % (cid, (round(p * 4) + lay)))
            if share[3] + share[4] > 0.35: bad.append('%s level %d is hissy: %.0f%% of its energy is above 2.5 kHz' % (cid, (round(p * 4) + lay), 100 * (share[3] + share[4])))
            if p >= 0.5 and share[0] > 0.7: bad.append('%s level %d is bass-heavy: %.0f%% of its energy is below 150 Hz, which a phone speaker cannot play' % (cid, (round(p * 4) + lay), 100 * share[0]))
            # calm rule: the owner wants lo-fi that never pierces. Nearly all the energy has to sit below 1.2 kHz, and no single high tone may stand out
            hi = S[f >= 1200].sum() / tot; pk = f[np.argmax(S * (f >= 1200))]; pkshare = S[(f > pk * 0.97) & (f < pk * 1.03)].sum() / tot
            if hi > 0.08: bad.append('%s level %d is too bright: %.0f%% of its energy is above 1.2 kHz' % (cid, (round(p * 4) + lay), 100 * hi))
            if pkshare > 0.02: bad.append('%s level %d has a piercing tone near %d Hz' % (cid, (round(p * 4) + lay), pk))
            if p >= 0.5 and move < 0.15: bad.append('%s level %d has no pulse (loudness barely moves)' % (cid, (round(p * 4) + lay)))
play = {}
def steps2(pg, out):
    steps(pg, out); play.update(pg.evaluate(PLAY))
errs = [e for e in run(steps2) if 'ReadPixels' not in e and 'ERR_FAILED' not in e and 'GPU stall' not in e]
print('place   level   rms    peak   pulse   <150   150-600  600-2.5k  2.5-6k  6k+')
for r in rows: print('%-7s %d      %.3f  %.2f   %.2f    ' % r[:5] + '  '.join('%4.0f%%' % (100 * v) for v in r[5]))
if all(max(r[5]) > 0.95 for r in rows): bad.append('one band holds nearly all the energy at every level: a stuck tone. Check that osc() still sets type and frequency')
for cid in ['title', 'road', 'bowl', 'arcade', 'roof', 'deck', 'glass', 'summit', 'west', 'pad', 'cap']:
    lv = [r[2] for r in rows if r[0] == cid]
    # the pads swell and the drum crunch comes and goes by design, so the full mix only has to stay in the same range as the half mix
    if not (lv[0] < lv[1] and lv[2] > 0.75 * lv[1]): bad.append('%s does not get louder as it wakes: %s' % (cid, ['%.3f' % v for v in lv]))
print('\nplay-along: grid %.0f ms | longest wait for a hit %.0f ms | off-grid error %.4f | echoes peak %d, after 3 bars %d | filter on sand %.0f of %.0f Hz, back to %.0f' % (1000 * play['grid'], 1000 * play['maxWait'], play['offGrid'], play['ghostPeak'], play['ghostAfter'], play['toneSand'], play['base'], play['toneRest']))
if play['maxWait'] > play['grid'] + 0.006: bad.append('a played hit can wait longer than one thirty-second note for its grid line')
if play['offGrid'] > 0.01: bad.append('played hits are not landing on the grid')
if play['ghostPeak'] > 8: bad.append('more than 8 echoes were alive at once')
if play['ghostAfter'] != 0: bad.append('echoes of played hits were still alive after three bars')
if play['toneSand'] > 0.7 * play['base']: bad.append('sand did not muffle the mix')
if abs(play['toneRest'] - play['base']) > 0.06 * play['base']: bad.append('the mix did not return to normal after the surface calls stopped')
if not play['tensionOn'] or play['tensionOff'] or play['tensionAfterPutt']: bad.append('the aim tension note did not start and stop with the pull')
for e in errs: print('PAGE:', e)
for b in bad: print('FAIL:', b)
print('ok' if not bad and not errs else '%d problem(s)' % (len(bad) + len(errs)))
sys.exit(1 if bad or errs else 0)
