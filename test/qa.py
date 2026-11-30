"""Headless QA for Par Noir.
  python3 test/qa.py look            screenshots of every screen and every course, asleep and awake -> shots/
  python3 test/qa.py run <course>    a bot plays one full run of a course and prints every hole
  python3 test/qa.py piece <course> <piece> [<piece> ...]   build one exact stack (bottom to top, tee first) and screenshot it
Exit code is 1 if the page logged an error."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from play import run

BOT = """() => {
  const G = AH.G, h = G.h, r = G.run;
  if (G.screen === 'play' && h.phase === 'aim') {
    const b = botBest(h.world, h.pos.x, h.pos.z, h.t, r.mods);
    AH.shoot(b.ang + (Math.random() - 0.5) * 0.12, Math.min(1, Math.max(0.05, b.power * (1 + (Math.random() - 0.5) * 0.24)))); return 'shot';
  }
  if (G.screen === 'stamp') { const s = 'hole ' + (r.hole + 1) + ' par ' + h.par + ' strokes ' + h.strokes + ' -> ' + document.getElementById('st-name').textContent + ' | spare ' + r.spare + ' tickets ' + r.tickets; AH.afterStamp(); return s; }
  if (G.screen === 'shop' && r.took < 0) {
    const c = [...document.querySelectorAll('#offers .card:not(.no)')];
    if (c.length && r.sel < 0) { c[0].click(); return ''; }
    const t = document.getElementById('b-take');
    if (!t.disabled) { t.click(); return 'took ' + UP_BY_ID[r.offers[r.took]].name + ' | power ' + Math.min(1, upgradeCount(r.owned) / WAKE_AT); }
    document.getElementById('b-pass').click(); return 'passed with ' + r.tickets + ' tickets';
  }
  if (G.screen === 'over' || G.screen === 'win') return 'END ' + G.screen + ' at hole ' + (r.hole + 1) + ' | strokes ' + r.strokes + ' | bag ' + JSON.stringify(r.owned) + ' | unlocked ' + JSON.stringify(AH.S.unlocked);
  return '';
}"""

def start(pg, course):
    pg.wait_for_timeout(800)
    pg.evaluate("AH.S.openAll = true")
    pg.click('#b-play'); pg.wait_for_timeout(300)
    pg.click('[data-course="%s"]' % course); pg.wait_for_timeout(1200)

def look(pg, out):
    pg.wait_for_timeout(2500); pg.screenshot(path=out + '/01-title.png')
    pg.click('#b-book'); pg.wait_for_timeout(400); pg.screenshot(path=out + '/02-book.png'); pg.click('#b-bagx')
    pg.click('#b-play'); pg.wait_for_timeout(600); pg.screenshot(path=out + '/03-courses.png'); pg.click('#b-back')
    first = True
    for c in ['road', 'bowl', 'arcade']:
        if first: start(pg, c)
        else:
            pg.evaluate("AH.G.speed = 1; AH.newRun('%s', null)" % c)
        pg.wait_for_timeout(3600); pg.screenshot(path=out + '/10-%s-asleep.png' % c)
        if first:
            pg.mouse.move(195, 500); pg.mouse.down(); pg.mouse.move(205, 640, steps=8); pg.wait_for_timeout(300); pg.screenshot(path=out + '/11-aim.png'); pg.mouse.up()
            pg.wait_for_timeout(4000)
            for i in range(40):
                if pg.evaluate("AH.G.screen") == 'stamp': break
                pg.evaluate(BOT); pg.wait_for_timeout(700)
            pg.wait_for_timeout(1500); pg.screenshot(path=out + '/12-stamp.png')
            pg.evaluate("AH.G.run.tickets = 16; AH.afterStamp()"); pg.wait_for_timeout(1500)
            for i in range(40):
                if pg.evaluate("AH.G.screen") in ('shop', 'over'): break
                pg.evaluate(BOT); pg.wait_for_timeout(700)
            pg.wait_for_timeout(1200); pg.screenshot(path=out + '/13-shop.png')
            pg.click('#offers .card'); pg.wait_for_timeout(300); pg.screenshot(path=out + '/14-shop-picked.png')
            first = False
        pg.evaluate("AH.G.run.hole = 5; AH.G.run.owned = {magnet: 2, wide: 1, brake: 1}; AH.G.screen = 'play'; AH.startHole()")
        pg.wait_for_timeout(3600); pg.screenshot(path=out + '/15-%s-awake.png' % c)
        pg.click('#b-map'); pg.wait_for_timeout(1800); pg.screenshot(path=out + '/16-%s-map.png' % c); pg.click('#b-map')
    pg.click('#b-bag'); pg.wait_for_timeout(300); pg.screenshot(path=out + '/17-bag.png')

def play(course):
    def s(pg, out):
        start(pg, course); pg.evaluate("AH.G.speed = 6")
        for i in range(1600):
            r = pg.evaluate(BOT)
            if r and r != 'shot': print(r)
            if r.startswith('END'): pg.wait_for_timeout(2500); pg.screenshot(path=out + '/20-end-%s.png' % course); break
            pg.wait_for_timeout(110)
        else: print('STUCK: the run never ended. screen =', pg.evaluate("AH.G.screen"))
    return s

def piece(course, names):
    def s(pg, out):
        pg.wait_for_timeout(800)
        pg.evaluate("AH.S.openAll = true; AH.G.pieces = %s; AH.newRun('%s', null); AH.G.run.owned = {magnet: 1, wide: 1, brake: 1, laser: 1}; AH.startHole()" % (repr(names), course))
        pg.wait_for_timeout(3600); pg.screenshot(path=out + '/30-piece-play.png')
        pg.click('#b-map'); pg.wait_for_timeout(1800); pg.screenshot(path=out + '/31-piece-map.png')
        print('par', pg.evaluate("AH.G.h.par"), 'pieces', pg.evaluate("AH.G.h.world.pieces.join(' > ')"))
    return s

if __name__ == '__main__':
    mode = sys.argv[1] if len(sys.argv) > 1 else 'look'
    errs = run(look if mode == 'look' else piece(sys.argv[2], sys.argv[3:]) if mode == 'piece' else play(sys.argv[2] if len(sys.argv) > 2 else 'road'))
    errs = [e for e in errs if 'ReadPixels' not in e and 'ERR_FAILED' not in e and 'GPU stall' not in e]
    for e in errs: print('PAGE:', e)
    sys.exit(1 if errs else 0)
