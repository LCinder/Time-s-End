// Autopilot for the lighthouse tower (`?tower=lighthouse`): climbs by planning jumps between the
// platforms it reads from the scene (a search over what one jump, or a jump and a somersault, can
// reach), then fights in the dome (sends the beams back on their beat, jumps the foghorn and the
// barrels, steps away from the lantern). The audio clock is virtual (as in duel.cjs), so it runs as
// fast as the machine renders.
//
//   node tools/playtest/tower.cjs [--god] [--max 420] [--record DIR --fps 15 --rec-from 0 --rec-len 400]
//     --god     hits do not count (to film the whole level); the tide still does
//     --record  saves frames (JPEG) and timing.json for tools/clip/make_tower_clip.py
// Prints a JSON report: time to each floor, hits (hazard, floor), deaths, climb and fight time.

const fs = require('fs');
const { chromium } = require('playwright');
const { ensureServer, URL } = require('./server.cjs');

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i >= 0 ? process.argv[i + 1] : d;
};
const flag = (k) => process.argv.includes(`--${k}`);
const OPT = { god: flag('god'), max: Number(arg('max', 420)), record: arg('record', ''), fps: Number(arg('fps', 15)), recFrom: Number(arg('rec-from', 0)), recLen: Number(arg('rec-len', 400)) };

(async () => {
  const stop = await ensureServer();
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const desc = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime');
    window.__manual = false;
    window.__vt = 0;
    Object.defineProperty(BaseAudioContext.prototype, 'currentTime', {
      configurable: true,
      get() {
        const real = desc.get.call(this);
        if (!window.__manual) return real;
        if (this.__shift === undefined) this.__shift = window.__vt - real;
        return window.__vt - this.__shift;
      },
    });
  });
  await page.goto(`${URL}?tower=lighthouse`);
  await page.waitForFunction(() => window.game && window.game.scene.isActive('Tower'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate((O) => {
    const d = window.game.scene.getScene('Tower');
    const inp = d.input2;
    const isDown = inp.isDown.bind(inp);
    let goal = null;
    let holdUntil = 0;
    let plan = null; // { to: Solid, takeoff: x, land: x, flip: bool }
    let airGoal = null;
    let flipPending = false;
    const log = (window.__log = { hurts: [], deaths: [], floors: {}, domeAt: null, wonAt: null });
    const h0 = d.hurt.bind(d);
    d.hurt = () => {
      if (d.tick.invulnerable > 0 || d.state !== 'play') return;
      log.hurts.push({ beat: +d.beat.toFixed(1), y: Math.round(d.tick.y), dome: d.inDome });
      if (O.god) {
        d.tick.invulnerable = 600;
        return;
      }
      h0();
    };
    const l0 = d.lose.bind(d);
    d.lose = (why) => {
      log.deaths.push({ why, beat: +d.beat.toFixed(1), y: Math.round(d.tick.y) });
      l0(why);
    };
    inp.isDown = (a) => {
      if (a === 'jump' && window.__vt * 1000 < holdUntil) return true;
      if (goal !== null && (a === 'left' || a === 'right')) {
        const dx = goal - d.tick.x;
        if (Math.abs(dx) > 8) return a === (dx > 0 ? 'right' : 'left');
        return false;
      }
      return isDown(a);
    };
    const now = () => d.nowCtx();
    const press = (action) => {
      inp.pressed.set(action, now());
      if (action === 'jump') holdUntil = window.__vt * 1000 + 260;
    };
    // one jump: how high (px) and how far (px) Tick can reach, with or without a somersault
    const JUMP_H = 150;
    const FLIP_H = 240;
    const REACH = 210;
    const standing = () => {
      const t = d.tick;
      if (!t.onGround) return null;
      let best = null;
      for (const s of d.world.solids) {
        if (!s.active || Math.abs(s.y - t.y) > 4 || t.x < s.x - 22 || t.x > s.x + s.w + 22) continue;
        best = s;
      }
      return best;
    };
    const gap = (a, b) => Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w));
    const edges = (a) =>
      d.world.solids.filter((b) => {
        if (b === a || !b.active || b.w < 30) return false;
        // a shutter: only while it stays open long enough to land on (it shuts every two beats)
        const m = d.movers.find((q) => q.s === b);
        if (m && (m.kind === 'shutter' || m.kind === 'flip' || m.kind === 'light')) {
          const ph = d.beat / 2 + m.phase;
          if (Math.floor(ph) % 2 !== 0 || (1 - (ph % 1)) * 2 < 1) return false;
        }
        if (m && m.kind === 'sink' && m.sinkAt >= 0) return false;
        if (m && (m.kind === 'lift' || m.kind === 'trap')) return false;
        const up = a.y - b.y;
        if (up > FLIP_H || up < -400) return false;
        const gx = gap(a, b);
        const reach = up > JUMP_H ? REACH * 0.8 : REACH + Math.max(0, -up) * 0.4;
        if (gx > reach) return false;
        // stay inside the walls we are in (inside the tower or outside on the facade)
        return true;
      });
    const search = (start) => {
      // breadth-first over the platforms; the goal is the highest one reachable
      const prev = new Map([[start, null]]);
      const q = [start];
      let best = start;
      while (q.length) {
        const a = q.shift();
        if (a.y < best.y) best = a;
        for (const b of edges(a)) if (!prev.has(b)) {
          prev.set(b, a);
          q.push(b);
        }
        if (prev.size > 400) break;
      }
      let n = best;
      while (prev.get(n) && prev.get(n) !== start) n = prev.get(n);
      return n === start ? null : n;
    };
    d.events.on('preupdate', () => {
      const t = d.tick;
      if (d.state === 'dead') {
        inp.pressed.set('confirm', now());
        plan = null;
        return;
      }
      if (d.state !== 'play') return;
      const b = d.beat;
      const fl = Math.floor(-t.y / 360);
      if (log.floors[fl] === undefined) log.floors[fl] = +(window.__vt - window.__vt0).toFixed(1);
      if (d.inDome) {
        if (log.domeAt === null) log.domeAt = +(window.__vt - window.__vt0).toFixed(1);
        // the beams: C on their arrive beat
        for (const q of d.beams) if (q.state === 'fly' && !q.__p && b >= q.arrive - 0.02) {
          q.__p = true;
          inp.pressed.set('parry', now());
        }
        // the foghorn: be in the air on its beat; barrels: jump them
        for (const h of d.horns) if (!h.__j && b >= h.beat - 0.3) {
          h.__j = true;
          press('jump');
        }
        for (const q of d.barrels) if (!q.__j && b > q.beat && Math.abs(d.barrelX(q, b) - t.x) < 120 && Math.sign(t.x - d.barrelX(q, b)) === q.dir) {
          q.__j = true;
          press('jump');
        }
        // his charge: get up on a catwalk (under it, then jump) and stay there till he has passed
        const ch = d.charges.find((c) => b > c.start - 2.6 && b < c.start + 2.3);
        if (ch) {
          const cw = Math.abs(t.x - 380) < Math.abs(t.x - 900) ? 380 : 900;
          const up = t.y < d.topY - 100;
          goal = up ? cw : cw;
          if (!up && t.onGround && Math.abs(t.x - cw) < 40) press('jump');
          return;
        }
        // the lantern: step away from its target
        const l = d.lobs[0];
        goal = l ? (l.to.x < 640 ? l.to.x + 220 : l.to.x - 220) : 640 + Math.sin(b / 3) * 200;
        return;
      }
      // the foghorn: be in the air on its beat
      for (const q of d.booms) if (!q.__j && b >= q.beat - 0.3) {
        q.__j = true;
        press('jump');
      }
      // on a ladder: ↑ on every beat
      if (d.onLadder) {
        goal = null;
        if ((b % 1) < 0.08 && Math.floor(b) !== window.__lastUp) {
          window.__lastUp = Math.floor(b);
          inp.pressed.set('up', now());
        }
        return;
      }
      const on = standing();
      // a ladder up from where he stands, when no jump gets him higher
      const lad = on && d.ladders.find((L) => Math.abs(on.y - L.y0) < 6 && L.x > on.x - 30 && L.x < on.x + on.w + 30);
      if (on && lad && (!plan || plan.to.y >= on.y - 40) && !search(on)) {
        goal = lad.x;
        if (Math.abs(t.x - lad.x) < 14 && (b % 1) < 0.08) inp.pressed.set('up', now());
        return;
      }
      if (on) {
        flipPending = false;
        if (!plan || plan.from !== on || !plan.to.active) {
          const to = search(on);
          if (to) {
            const cx = to.x + to.w / 2;
            const takeoff = Math.max(on.x + 12, Math.min(on.x + on.w - 12, cx < on.x ? on.x + 12 : cx > on.x + on.w ? on.x + on.w - 12 : cx));
            plan = { from: on, to, takeoff, land: Math.max(to.x + 14, Math.min(to.x + to.w - 14, cx)), flip: on.y - to.y > JUMP_H - 10 };
          } else plan = null;
        }
        if (plan) {
          goal = plan.takeoff;
          if (Math.abs(t.x - plan.takeoff) < 16) {
            press('jump');
            airGoal = plan.land;
            flipPending = plan.flip;
            plan = null;
          }
        }
      } else {
        if (airGoal !== null) goal = airGoal;
        if (flipPending && t.vy > -60) {
          flipPending = false;
          press('jump');
        }
      }
    });
    window.game.loop.sleep();
    window.game.loop.smoothStep = false;
    window.__vt = performance.now() / 1000;
    window.__vt0 = window.__vt;
    window.__manual = true;
  }, OPT);
  const STEP = 1 / 30;
  const step = (sec, s = STEP, draw = false) =>
    page.evaluate(([sec, s, draw]) => {
      const n = Math.max(1, Math.round(sec / s));
      for (let i = 0; i < n; i++) {
        window.__vt += s;
        // (only the last step of a recorded frame is drawn: the rest update without rendering)
        if (draw && i === n - 1) window.game.loop.step(window.__vt * 1000);
        else window.game.headlessStep(window.__vt * 1000, s * 1000);
      }
      const d = window.game.scene.getScene('Tower');
      return { state: d.state, dome: d.inDome, lamp: d.lamp, y: d.tick.y, beat: d.beat, t0: d.t0 };
    }, [sec, s, draw]);

  if (OPT.record) fs.mkdirSync(OPT.record, { recursive: true });
  let last = null;
  let sec = 0;
  let frame = 0;
  let recStart = null;
  const t0 = Date.now();
  while (sec < OPT.max) {
    const rec = OPT.record && sec >= OPT.recFrom && sec < OPT.recFrom + OPT.recLen;
    const dt = rec ? 1 / OPT.fps : 0.5;
    last = await step(dt, STEP, !!rec);
    sec += dt;
    if (rec) {
      if (recStart === null) recStart = last.beat;
      await page.screenshot({ path: `${OPT.record}/f${String(frame++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 85 });
    }
    if (last.state === 'won') {
      if (OPT.record) for (let k = 0; k < OPT.fps * 7; k++) { await step(1 / OPT.fps, STEP, true); await page.screenshot({ path: `${OPT.record}/f${String(frame++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 85 }); }
      break;
    }
  }
  const log = await page.evaluate(() => window.__log);
  if (OPT.record) fs.writeFileSync(`${OPT.record}/timing.json`, JSON.stringify({ fps: OPT.fps, startBeat: recStart, frames: frame, bpm: 100 }));
  console.log(JSON.stringify({ result: last.state, dome: last.dome, lamp: +last.lamp.toFixed(2), gameSeconds: Math.round(sec), realSeconds: Math.round((Date.now() - t0) / 1000), floors: log.floors, domeAt: log.domeAt, hits: log.hurts.length, hurts: log.hurts.slice(0, 40), deaths: log.deaths, errors }, null, 1));
  await browser.close();
  stop();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
