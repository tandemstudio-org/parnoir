"""Sound check for Par Noir. Records each place's track at three wake levels inside headless Chrome and measures it.
  python3 test/audio.py            prints a table and writes shots/audio-<place>-<level>.wav to listen to
It cannot judge taste. It catches silence, clipping, a constant narrow buzz, and too much hiss."""
import sys, os, base64, subprocess, wave
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from play import run, ROOT

REC = """async ([id, p, secs]) => {
  SND.init(); SND.setRain(id === 'road' ? 1 : 0); SND.setTrack(id, 4242); SND.setPower(p);
  const d = SND._dbg(); await d.ac.resume();
  await new Promise(r => setTimeout(r, 2500));
  const dest = d.ac.createMediaStreamDestination(); d.out.connect(dest);
  const rec = new MediaRecorder(dest.stream), chunks = []; rec.ondataavailable = e => chunks.push(e.data);
  rec.start(); await new Promise(r => setTimeout(r, secs * 1000)); rec.stop(); await new Promise(r => rec.onstop = r);
  d.out.disconnect(dest);
  const buf = new Uint8Array(await new Blob(chunks).arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]);
  return btoa(s);
}"""
BANDS = [(20, 150), (150, 600), (600, 2500), (2500, 6000), (6000, 16000)]
rows, bad = [], []
def steps(pg, out):
    pg.wait_for_timeout(1200)
    for cid in ['road', 'bowl', 'arcade']:
        for p in [0, 0.5, 1]:
            b64 = pg.evaluate(REC, [cid, p, 9])
            webm = os.path.join(out, 'a.webm'); wav = os.path.join(out, 'audio-%s-%d.wav' % (cid, round(p * 4)))
            open(webm, 'wb').write(base64.b64decode(b64))
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', webm, '-ac', '1', '-ar', '44100', wav], check=True); os.remove(webm)
            w = wave.open(wav); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(float) / 32768
            S = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2; f = np.fft.rfftfreq(len(x), 1 / 44100); tot = S.sum() + 1e-12
            share = [S[(f >= a) & (f < b)].sum() / tot for a, b in BANDS]
            rms = np.sqrt((x ** 2).mean()); peak = np.abs(x).max()
            # how much the loudness moves from one 50 ms slice to the next: a steady buzz or hiss scores near 0, a beat scores high
            fr = x[:len(x) // 2205 * 2205].reshape(-1, 2205); e = np.sqrt((fr ** 2).mean(1)) + 1e-6; move = float(np.std(e) / np.mean(e))
            rows.append((cid, round(p * 4), rms, peak, move, share))
            if rms < 0.004: bad.append('%s level %d is close to silent' % (cid, round(p * 4)))
            if peak > 0.98: bad.append('%s level %d clips' % (cid, round(p * 4)))
            if share[3] + share[4] > 0.35: bad.append('%s level %d is hissy: %.0f%% of its energy is above 2.5 kHz' % (cid, round(p * 4), 100 * (share[3] + share[4])))
            if p >= 0.5 and share[0] > 0.7: bad.append('%s level %d is bass-heavy: %.0f%% of its energy is below 150 Hz, which a phone speaker cannot play' % (cid, round(p * 4), 100 * share[0]))
            if p >= 1 and share[2] + share[3] + share[4] < 0.06: bad.append('%s level %d is dull: almost nothing above 600 Hz' % (cid, round(p * 4)))
            if p >= 0.5 and move < 0.15: bad.append('%s level %d has no pulse (loudness barely moves)' % (cid, round(p * 4)))
errs = [e for e in run(steps) if 'ReadPixels' not in e and 'ERR_FAILED' not in e and 'GPU stall' not in e]
print('place   level   rms    peak   pulse   <150   150-600  600-2.5k  2.5-6k  6k+')
for r in rows: print('%-7s %d      %.3f  %.2f   %.2f    ' % r[:5] + '  '.join('%4.0f%%' % (100 * v) for v in r[5]))
for cid in ['road', 'bowl', 'arcade']:
    lv = [r[2] for r in rows if r[0] == cid]
    if not (lv[0] < lv[1] < lv[2]): bad.append('%s does not get louder as it wakes: %s' % (cid, ['%.3f' % v for v in lv]))
for e in errs: print('PAGE:', e)
for b in bad: print('FAIL:', b)
print('ok' if not bad and not errs else '%d problem(s)' % (len(bad) + len(errs)))
sys.exit(1 if bad or errs else 0)
