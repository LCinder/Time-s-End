// Plays a CHASE level (Old Smokestack) in a real browser on a virtual clock (fast and
// repeatable) with an autopilot, and reports how it went as JSON. The chase twin of
// duel.cjs, used by the boss testing skills (.claude/skills/boss-playtest).
//
//   node tools/playtest/chase.cjs --mode perfect           every answer on its beat (or the timing that clears)
//   node tools/playtest/chase.cjs --mode human  --seed 1   ±35 ms, 5 % of reactions missed (a decent first-timer)
//   node tools/playtest/chase.cjs --mode sloppy --seed 1   ±70 ms, 15 % missed
//   options: --level smokestack  --diff normal|hard  --seed 7  --jitter 50  --miss 0.1
//            --from 180 (start at that beat, for looking at one bit)  --max 400 (seconds of game time)
//            --out dir (screenshots: start, every hit, death, the end)
//            --god (invincible: every hit is logged but costs nothing, to survey the whole song)
//            --dash (let the planner dash through what no jump clears)  --debug (a trace of every press)
//            --record dir --fps 30 --rec-len 9 --cam '[[0,2.2,"face"],[3,1,"mid"]]'
//              (frames for a clip, tools/clip/make_chase_clip.py; the camera zooms in the game itself, so a
//               close-up stays sharp: keyframes [seconds, zoom, target], target "face" | "tick" | "mid" | [x, y])
//
// How it plays (what each hazard needs, read from ChaseScene / hazards.ts / events.ts):
//   - Tick runs on his own at the anchor (screen x 440); the autopilot keeps him there.
//   - Fixed jumps on their beat: gaps and punched holes, the ticket check, the piano keys,
//     the roof run, the stepping words over the broken bridge, and the falling objects
//     (jump a beat before they land and come down on top of them).
//   - A planner for everything that moves or swings (whistle waves, hopping coal, smoke
//     rings, level-crossing barriers, cuckoos, the pendulum): it predicts their hit boxes
//     and Tick's jump arc and picks the jump closest to a whole beat that clears them all
//     (it reports every jump that had to be off the beat, and every hit it found no jump for).
//   - The red signal (fermata): hands off until it clears. The tunnel's "tick-tick": never
//     jump in a listening window. The charges (lunges): run right ahead of the nose, then back.
//   - With the spring low, extra on-beat jumps to wind it up (when nothing is coming).
//   Human/sloppy press at the planned time plus a gaussian error, and miss a share of the
//   reactions outright (a missed jump, a charge not run from, a fidget at the red signal or in
//   the tunnel); a missed reaction is not saved by a second try.
//
// It needs `npm run build` first (it serves dist/ with vite preview on :4173).

const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { ensureServer, URL } = require('./server.cjs');

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i >= 0 ? process.argv[i + 1] : d;
};
const MODE = arg('mode', 'perfect');
const PRESETS = { perfect: [0, 0], human: [35, 0.05], sloppy: [70, 0.15] };
const [J0, M0] = PRESETS[MODE] ?? PRESETS.perfect;
const root = path.resolve(__dirname, '..', '..');
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const OPT = {
  level: arg('level', 'smokestack'),
  diff: arg('diff', 'normal'),
  seed: Number(arg('seed', 1)),
  jitter: Number(arg('jitter', J0)),
  miss: Number(arg('miss', M0)),
  from: Number(arg('from', 0)),
  max: Number(arg('max', 400)),
  out: arg('out', ''),
  debug: process.argv.includes('--debug'),
  // the dash (invulnerable for a moment) as a last resort: off by default, the chase asks for jumps
  dash: process.argv.includes('--dash'),
  // invincible (the game's ?god=1): hits are logged but cost nothing, so one run surveys the whole song
  god: process.argv.includes('--god'),
  run: process.argv.includes('--run'),
  record: arg('record', ''),
  fps: Number(arg('fps', 30)),
  recLen: Number(arg('rec-len', 9)),
  cam: JSON.parse(arg('cam', '[[0,1,"mid"]]')),
  player: readJson('public/data/config/game.json').player,
};
OPT.spec = readJson('public/data/config/difficulty.json')[OPT.diff];

(async () => {
  const stop = await ensureServer();
  if (OPT.out) fs.mkdirSync(OPT.out, { recursive: true });
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // a virtual clock for the audio: the game runs as fast as the machine can render it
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
  const q = `?level=${OPT.level}&diff=${OPT.diff}${OPT.from ? `&beat=${OPT.from}` : ''}${OPT.god ? '&god=1' : ''}`;
  await page.goto(`${URL}${q}`);
  await page.waitForFunction(() => window.game && window.game.scene.isActive('Splash'), null, { timeout: 60000 });
  await page.keyboard.press('Space');
  // on the virtual clock from the moment the chase starts loading (a slow machine would
  // otherwise leave Tick behind his spot before the autopilot takes over)
  await page.waitForFunction(() => window.game.scene.isActive('Chase'), null, { timeout: 60000, polling: 5 });
  await page.evaluate(() => {
    window.game.loop.sleep();
    window.game.loop.smoothStep = false;
    // no drawing between screenshots (the software renderer is what makes a run slow):
    // the game itself (scene updates, tweens, hazards) runs exactly as when drawn
    window.game.loop.callback = window.game.headlessStep.bind(window.game);
    window.__vt = performance.now() / 1000;
    window.__manual = true;
  });
  for (let k = 0; k < 3000; k++) {
    const st = await page.evaluate(() => {
      window.__vt += 1 / 60;
      window.game.loop.step(window.__vt * 1000);
      return window.game.scene.getScene('Chase').state;
    });
    if (st === 'play') break;
    await page.waitForTimeout(10);
  }

  await page.evaluate((O) => {
    const d = window.game.scene.getScene('Chase');
    const inp = d.input2;
    const L = d.level;
    const ppb = L.chase.pixelsPerBeat;
    const ANCHOR = L.chase.anchorX;
    const P = O.player;
    const G = P.gravity;
    const goodMs = O.spec.hitWindowMs.good;
    const mult = O.spec.onBeatJumpMultiplier;
    const events = L.events.filter((e) => !e.only || e.only.includes(O.diff));
    const cues = events.filter((e) => e.type === 'cue').map((e) => e.beat).sort((a, b) => a - b);
    const SECTIONS = ['intro', 'verse1', 'chorus1', 'verse2', 'chorus2', 'tunnel', 'final'];
    const sectionOf = (b) => SECTIONS[Math.min(SECTIONS.length - 1, cues.filter((c) => b >= c).length)] ?? String(cues.filter((c) => b >= c).length);

    // a small seeded random, so a run can be repeated exactly
    let s = O.seed * 9301 + 49297;
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 0.5;
    const missRoll = () => O.miss > 0 && rnd() < O.miss;

    const log = (window.__log = { hurts: [], jumps: 0, onBeat: 0, perfect: 0, missed: [], offBeat: [], noAnswer: [], dashes: [], steps: [], deaths: [], swallowed: 0, windJumps: 0, beat: 0, trace: [] });
    window.__hurtFlag = 0;

    // ── the level's fixed answers
    const lyricInGap = (g) => events.some((o) => o.type === 'lyricObject' && o.beat >= g.beat - 2 && o.beat <= g.beat + Number(g.lengthBeats ?? 1));
    const pianoOver = (g) => events.some((o) => o.type === 'pianoKeys' && o.beat <= g.beat + 0.01 && o.beat + Number(o.lengthBeats ?? 0) >= g.beat + Number(g.lengthBeats ?? 1) - 0.01);
    // zones where the ground is made of things (keys, words, car roofs): the planner trusts the fixed jumps there
    const zones = [];
    const fixedSpec = []; // { t (beat for Tick at the anchor), kind, key, shift (moves with Tick's x) }
    const addFixed = (t, kind, shift = true) => fixedSpec.push({ t, kind, key: `${kind}@${t.toFixed(2)}`, shift });
    for (const e of events) {
      const len = Number(e.lengthBeats ?? 1);
      if (e.type === 'gap' || e.type === 'holePunch') {
        if (e.type === 'gap' && pianoOver(e)) { zones.push([e.beat - 0.5, e.beat + len + 1]); continue; }
        if (e.type === 'gap' && lyricInGap(e)) {
          zones.push([e.beat - 0.5, e.beat + len + 2]);
          for (let b = e.beat; b <= e.beat + len + 0.01; b += 2) addFixed(b, 'chasm');
          continue;
        }
        // plain gaps and punched holes: the planner jumps them (as close to their beat as it can)
      }
      if (e.type === 'ticketCheck') for (let i = 0; i < (e.count ?? 4); i++) addFixed(e.beat + i * (e.spacingBeats ?? 2), 'ticket', false);
      if (e.type === 'drop') addFixed(e.beat - 1, 'drop:' + e.object, false);
      if (e.type === 'pianoKeys') for (const p of e.presses ?? [e.beat]) addFixed(p, 'pianoKey');
      if (e.type === 'roofRun') {
        const n = e.count ?? 4; const car = e.carBeats ?? 2; const cp = e.couplingBeats ?? 1;
        for (let i = 0; i < n; i++) addFixed(i === 0 ? e.beat : e.beat + i * (car + cp) - cp, 'roofRun');
        zones.push([e.beat - 0.5, e.beat + n * (car + cp) + 1]);
      }
    }
    fixedSpec.sort((a, b) => a.t - b.t);
    // dedupe (a ticket jump that is also a gap jump)
    for (let i = fixedSpec.length - 1; i > 0; i--) if (Math.abs(fixedSpec[i].t - fixedSpec[i - 1].t) < 0.3) fixedSpec.splice(fixedSpec[i].kind === 'ticket' ? i : i - 1, 1);
    const listen = [];
    for (const e of events) if (e.type === 'tunnelListen') for (const b of e.listen ?? [e.beat]) listen.push([b - 0.1, b + (e.windowBeats ?? 0.9) + 0.05]);
    const inListen = (t) => listen.some(([a, b]) => t >= a && t < b);
    const inZone = (b) => zones.some(([a, z]) => b >= a && b < z);
    // every beat the level asks for something (so a jump just to wind the spring never gets in the way)
    const asks = [];
    for (const e of events) {
      const n = e.count ?? 1; const sp = e.spacingBeats ?? (e.type === 'coal' ? 1 : 2);
      if (['gap', 'holePunch', 'smokeRing', 'groundWave', 'bossLunge', 'drop', 'pendulum', 'redSignal', 'unwindKey'].includes(e.type)) asks.push(e.beat);
      if (['crossing', 'cuckoos'].includes(e.type)) for (let i = 0; i < n; i++) asks.push(e.beat + i * sp);
      if (e.type === 'coal') for (let i = 0; i < n; i++) asks.push(e.beat + i * sp + 3.5);
      if (e.type === 'tunnelListen') for (const b of e.listen ?? []) asks.push(b);
      if (e.type === 'pianoKeys' || e.type === 'roofRun') asks.push(e.beat, e.beat + 10);
    }
    for (const f of fixedSpec) asks.push(f.t);
    const quietAround = (k) => !asks.some((b) => b > k - 1 && b < k + 4);

    let goal = null;
    let stepGoal = null; // { x, until }: a stride aside
    const STEP_PX = 130;
    const STEP_BEATS = 1.4;
    const STAY = 1.0;
    let stayAfter = null; // after a running jump: stay put until this beat
    // ── live hazards → predicted hit boxes (screen coordinates) as functions of the beat
    const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const threats = () => {
      const out = [];
      const now = d.conductor.beat;
      for (const h of d.hazards) {
        if ('startX' in h && 'travel' in h && 'hitDone' in h) {
          if (h.hitDone) continue;
          out.push({ type: 'wave', id: h, box: (b) => { const f = (b - h.start) / h.travel; const x = h.startX + (ANCHOR - h.startX) * f; return x < 1400 ? [x - 22, x + 26, 530, 600] : null; } });
        } else if ('fromX' in h && 'toX' in h && 'fade' in h) {
          if (h.hit || h.landed) continue;
          out.push({ type: 'ring', id: h, box: (b) => {
            const f = (b - h.start) / h.travel; if (f > 1.0001) return null; const ff = Math.min(1, f); if (ff <= 0.4) return null;
            const wx = h.fromX + (h.toX - h.fromX) * ff; const y = h.fromY + (570 - h.fromY) * ff - Math.sin(ff * Math.PI) * 260; const sx = wx - b * ppb;
            return [sx - 40, sx + 40, y - 22, y + 22];
          } });
        } else if ('lumps' in h && 'hopPx' in h) {
          for (const l of h.lumps) {
            if (l.dead || l.hit) continue;
            const launch = l.landBeat - 1;
            const ch = d.boss.chimneyTop;
            const fromX = l.launched ? l.fromX : ch.x + launch * ppb;
            const fromY = l.launched ? l.fromY : ch.y;
            let deadFrom = Infinity;
            out.push({ type: 'coal', id: l, box: (b) => {
              if (b < launch || b >= deadFrom) return null;
              let wx; let y;
              if (b < l.landBeat) { const f = b - launch; wx = fromX + (l.toX - fromX) * f; y = fromY + (600 - fromY) * f - Math.sin(f * Math.PI) * 220; }
              else {
                const hops = Math.floor(b - l.landBeat); const f = b - l.landBeat - hops; wx = l.toX - hops * h.hopPx - h.hopPx * f;
                if (f < 0.1 && d.world.groundAt(wx, 595) === null) { deadFrom = b; return null; }
                y = 600 - Math.sin(f * Math.PI) * 70;
              }
              const sx = wx - b * ppb; if (sx < -80) return null;
              return [sx - 22, sx + 22, y - 50, y - 4];
            } });
          }
        } else if ('posts' in h) {
          for (const p of h.posts) {
            if (p.hit || p.broken >= 0) continue;
            out.push({ type: 'crossing', id: p, box: (b) => {
              const t = b - p.beat; const down = t < -1.5 ? 0 : t < -0.6 ? (t + 1.5) / 0.9 : t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.8);
              if (down <= 0.9) return null; const sx = p.x - b * ppb; return [sx + 8, sx + 84, 534, 560];
            } });
          }
        } else if ('clocks' in h) {
          for (const cl of h.clocks) {
            if (cl.hit) continue;
            out.push({ type: 'cuckoo', id: cl, box: (b) => {
              const t = b - cl.beat; const o = t < -0.4 ? 0 : t < -0.2 ? (t + 0.4) / 0.2 : t < 0.45 ? 1 : Math.max(0, 1 - (t - 0.45) / 0.3);
              if (o <= 0.8) return null; const sx = cl.x - b * ppb; return [sx + 54, sx + 70 + 66 * o, 520, 558];
            } });
          }
        } else if ('lastTick' in h && 'last' in h && h.e && h.e.type === 'pendulum') {
          if (h.hit) continue;
          const b0 = h.e.beat;
          const ampAt = (b) => 0.62 * clamp((b - (b0 - 3)) / 0.8, 0, 1) * (1 - clamp((b - (h.last + 1.5)) / 1.2, 0, 1));
          const swingAt = (b) => -Math.sin((b - b0 - 0.3) * Math.PI) * ampAt(b);
          // where the rod hangs from (the clock face), relative to the case: solved from the drawn bob
          if (!h.__fc) {
            const sx = h.x - now * ppb;
            if (h.bobImg && h.bobImg.visible) {
              const sw = swingAt(now);
              if (Math.abs(sw) > 0.3 && now > b0 - 2.8) {
                const cy = (h.bobImg.y - 560 * Math.cos(sw)) / (1 - Math.cos(sw));
                h.__fc = { dx: h.bobImg.x - Math.sin(sw) * (560 - cy) - sx, y: cy };
              }
            } else if (!h.caseImg) h.__fc = { dx: -345 * Math.sin(0.04), y: 600 - 345 * Math.cos(0.04) };
          }
          if (!h.__fc) continue;
          const fc = h.__fc;
          out.push({ type: 'pendulum', id: h, box: (b) => {
            if (!(ampAt(b) > 0.5 && b > b0 - 0.1 && b < h.last + 1)) return null;
            const sw = swingAt(b); const fx = h.x - b * ppb + fc.dx; const rod = 560 - fc.y;
            const bx = fx + Math.sin(sw) * rod; const by = fc.y + Math.cos(sw) * rod;
            return [bx - 24, bx + 24, by - 24, by + 24];
          } });
        }
      }
      return out;
    };

    // ── Tick's arc for a list of jump presses (beats), from his state now; first thing he'd hit
    const gaps = () => d.track.gaps;
    const hasGround = (wx, b) => {
      if (inZone(b)) return true;
      for (const g of gaps()) {
        if (wx - 16 >= g.x1 && wx + 16 <= g.x2) {
          if (g.reveal !== undefined && b < g.reveal) continue;
          return false;
        }
      }
      return true;
    };
    const spbNow = () => d.conductor.secondsPerBeat(Math.max(0, d.conductor.beat)) / Math.max(0.05, d.conductor.rate);
    const onBeatT = (t) => Math.abs(t - Math.round(t)) * d.conductor.secondsPerBeat(t) * 1000 <= goodMs;
    const simulate = (jumps, ths, horizon = 3.2) => {
      const p = d.player;
      const now = d.conductor.beat;
      const spb = spbNow();
      const dtb = 0.02;
      const dt = dtb * spb;
      let px = p.x - d.camX;
      let y = p.y; let vy = p.vy; let on = p.onGround;
      const lvl = on ? p.y : 600;
      // (a press due this very frame is still to come: it counts as now)
      const J = jumps.filter((j) => !j.dash && !j.step && j.t >= now - 0.3).map((j) => ({ ...j, t: Math.max(j.t, now) })).sort((a, b) => a.t - b.t);
      const D = jumps.filter((j) => j.dash && j.t >= now - 0.3).map((j) => ({ ...j, t: Math.max(j.t, now) })).sort((a, b) => a.t - b.t);
      let idx = 0; let buf = null; let di = 0; let dashLeft = 0; let airDash = !on && p.airDashUsed; let fallFrom = null; let stayUntil = stayAfter !== null && now < stayAfter ? stayAfter : -1; let cur = null; let jumpB = 0; let cut = false; let slide = Math.max(0, p.vx - d.conductor.secondsPerBeat(now) ** -1 * ppb - (goal !== null || Math.abs(ANCHOR - px) > HOME_DEAD ? P.runSpeed : 0));
      const homeBase = goal !== null ? Math.max(px, goal) : Math.max(ANCHOR, d.boss.noseX + 70);
      const steps = jumps.filter((j) => j.step);
      const stayNow = stayAfter !== null && now < stayAfter ? stayAfter : -1;
      const stepNow = stepGoal && now < stepGoal.until ? stepGoal : null;
      let home = stepNow ? stepNow.x : homeBase;
      const nose = d.boss.noseX + (d.mods.track > 0.1 || d.mods.away > 100 || d.mods.noCatch || d.bossFallBeat !== null ? -9999 : 0);
      let invUntil = now + Math.max(0, p.invulnerable) / 1000 / spb;
      if (p.isDashing) dashLeft = p.dashTime / 1000;
      for (let b = now; b < now + horizon; b += dtb) {
        while (idx < J.length && J[idx].t <= b) { buf = { j: J[idx], until: J[idx].t + 0.13 / spb }; idx++; }
        while (di < D.length && D[di].t <= b) {
          if (on || !airDash) { if (!on) airDash = true; dashLeft = P.dashMs / 1000; vy = Math.min(vy, 0) * 0.3; invUntil = Math.max(invUntil, b + (P.dashMs + (onBeatT(D[di].t) ? O.spec.onBeatDashBonusMs : 0)) / 1000 / spb); }
          di++;
        }
        if (buf && on) { vy = -P.jumpVelocity * (onBeatT(buf.j.t) ? mult : 1); on = false; cur = buf.j; jumpB = b; cut = false; buf = null; }
        else if (buf && b > buf.until) return { beat: b, type: 'swallowed', j: buf.j };
        if (!stepNow) { const st = steps.find((j) => b >= j.t && b < j.t + STEP_BEATS); home = st ? (st.x ?? px + STEP_PX) : homeBase; }
        if (b < stayUntil && goal === null) home = px;
        if (dashLeft > 0) { px += P.dashSpeed * dt; dashLeft -= dt; if (!on) y += vy * dt; if (dashLeft <= 0) slide = P.dashSpeed; }
        else if (slide > 0) {
          // after a dash he slows back down to the train's speed (and only then heads home)
          px += slide * dt; slide = Math.max(0, slide - P.acceleration * (on ? 1 : P.airControl) * dt);
          if (!on) { vy = Math.min(vy + G * dt, 1700); y += vy * dt; }
        } else {
          if (!on) {
            // a short hop: the button let go early cuts the rise; running left or right through the air
            if (cur && !cut && vy < 0 && (b - jumpB) * spb > (cur.hold ?? 0.45)) { vy *= P.jumpCutMultiplier; cut = true; }
            if (cur && cur.dir) px = Math.max(30, Math.min(1245, px + cur.dir * P.runSpeed * P.airControl * dt));
            vy = Math.min(vy + G * dt, 1700); y += vy * dt;
          } else if (Math.abs(home - px) > HOME_DEAD) px += Math.sign(home - px) * Math.min(Math.abs(home - px), P.runSpeed * dt);
        }
        if (on) airDash = false;
        const wx = b * ppb + px;
        if (on) { if (lvl >= 599 && !hasGround(wx, b)) { on = false; fallFrom = b; } }
        else if (vy >= 0 && y >= lvl && y < lvl + 30) {
          if (lvl < 599 || hasGround(wx, b)) { y = lvl; vy = 0; on = true; if (cur && cur.dir) stayUntil = b + STAY; cur = null; } else if (fallFrom === null) fallFrom = b;
        }
        if (y > 660) return { beat: fallFrom ?? b, type: 'fall' };
        if (b < invUntil) continue;
        if (px - 14 < nose - 12) return { beat: b, type: 'train' };
        const hb = [px - 14, px + 14, y - 88, y - 6];
        for (const th of ths) {
          const bx = th.box(b);
          if (bx && bx[0] < hb[1] && bx[1] > hb[0] && bx[2] < hb[3] && bx[3] > hb[2]) return { beat: b, type: th.type, id: th.id };
        }
      }
      return null;
    };

    // ── jumps: fixed ones (from the level), planned ones (from the planner), locked ones (about to be pressed)
    const locked = []; // { t, fireAt, kind, key, miss, fired, offMs }
    const lockedKeys = new Set();
    const blocked = []; // [from, to]: a missed reaction is not saved by a second try
    const LOCK = 0.3;
    const HOME_DEAD = 3;
    const fixedNow = () => {
      const now = d.conductor.beat;
      const px = d.player.x - d.camX;
      const shift = (px - ANCHOR) / ppb;
      const out = [];
      for (const f of fixedSpec) {
        if (lockedKeys.has(f.key)) continue;
        const t = f.shift ? f.t - shift : f.t;
        if (t < now - 0.05 || t > now + 4) continue;
        out.push({ t, kind: f.kind, key: f.key });
      }
      return out;
    };
    const OFFS = [0, -0.03, -0.06, -0.1, -0.14, -0.18, -0.21, 0.03, 0.06, 0.1, 0.14, 0.18];
    const candidates = (lo, hi, few) => {
      const out = [];
      const ok = (t) => t >= lo && t <= hi && !inListen(t) && !blocked.some(([a, b]) => t >= a && t <= b);
      // whole beats first (exactly on the beat, then a little early or late, latest beat first), then half beats, then anything
      for (const o of OFFS) for (let k = Math.floor(hi + 0.25); k >= Math.ceil(lo - 0.25); k--) if (ok(k + o)) out.push({ t: k + o, grid: 'beat' });
      for (const o of [0, -0.05, 0.05, -0.1, 0.1]) for (let k = Math.floor(hi); k >= Math.floor(lo) - 1; k--) if (ok(k + 0.5 + o)) out.push({ t: k + 0.5 + o, grid: 'half' });
      for (let t = hi; t >= lo; t -= few ? 0.08 : 0.04) if (ok(t)) out.push({ t, grid: 'free' });
      return few ? out.slice(0, few) : out;
    };
    let planned = [];
    let lastDashAt = null;
    let dashFrame = false;
    const noAnswerSeen = new Set();
    let budget = 0;
    // full jumps, then short hops (the button let go early); --run adds jumps running back or on through the air
    const VARIANTS = [{ hold: 0.45, dir: 0 }, { hold: 0.12, dir: 0 }, { hold: 0.45, dir: 1 }, ...(O.run ? [{ hold: 0.45, dir: -1 }] : [])];
    const mk = (c, col, dash, v = VARIANTS[0]) => ({ t: c.t, dash, hold: v.hold, dir: v.dir, kind: (dash ? 'dash:' : 'dodge:') + col.type + (dash ? '' : (v.hold < 0.3 ? '(short hop)' : '') + (v.dir ? (v.dir < 0 ? '(running back)' : '(running on)') : '')), key: `p${dash ? 'd' : ''}:${col.type}@${c.t.toFixed(2)}`, grid: c.grid });
    // the jumps (or a dash) that get Tick through everything in the next few beats, or null
    const solve = (base, ths, depth, now) => {
      if (budget-- <= 0) return null;
      const col = simulate(base, ths);
      if (!col) return [];
      if (col.type === 'swallowed' || depth >= 3) return null;
      const lo = now + 0.03;
      // first anything that clears it all at once, then the ones that get further (and look deeper)
      const tryList = (list, dash) => {
        const further = [];
        for (const v of dash ? [VARIANTS[0]] : VARIANTS) for (const c of list) {
          if (budget <= 0) break;
          if (dash && ((lastDashAt !== null && c.t - lastDashAt < 1.05) || base.some((b) => b.dash && Math.abs(b.t - c.t) < 1.05))) continue;
          const j = mk(c, col, dash, v);
          const r = simulate([...base, j], ths);
          budget--;
          if (!r) return [j];
          if (r.type !== 'swallowed' && r.beat > col.beat + 0.3) further.push(j);
        }
        for (const j of further.slice(0, depth ? 6 : 18)) {
          if (budget <= 0) return null;
          const sub = solve([...base, j], ths, depth + 1, now);
          if (sub) return [j, ...sub];
        }
        return null;
      };
      const few = depth > 0 ? 30 : 0;
      const stepTry = () => {
        if (col.type === 'fall' || col.type === 'train') return null;
        for (const t of [lo, lo + 0.25, lo + 0.5, lo + 0.75, lo + 1]) {
          if (t > col.beat || budget <= 0) break;
          const j = { t, step: true, x: (d.player.x - d.camX) + STEP_PX, kind: 'step:' + col.type, key: `ps:${col.type}@${t.toFixed(2)}` };
          const r = simulate([...base, j], ths);
          budget--;
          if (!r) return [j];
          if (r.type !== 'swallowed' && r.beat > col.beat + 0.3) { const sub = solve([...base, j], ths, depth + 1, now); if (sub) return [j, ...sub]; }
        }
        return null;
      };
      return tryList(candidates(lo, col.beat, few), false) ?? stepTry() ?? (O.dash && col.type !== 'fall' ? tryList(candidates(Math.max(lo, col.beat - 1.2), col.beat + 0.05, 30), true) : null);
    };
    const plan = () => {
      const now = d.conductor.beat;
      const ths = threats();
      const base = [...locked.filter((j) => !j.fired && !j.miss).map((j) => ({ t: j.fireAt, kind: j.kind, key: j.key, dash: j.dash, hold: j.hold, dir: j.dir, step: j.step, x: j.x })), ...fixedNow()];
      // the plan from the last frame, if it still gets him through
      const keep = planned.filter((j) => j.t > now + 0.02 && !lockedKeys.has(j.key));
      if (keep.length || planned.length) { if (!simulate([...base, ...keep], ths)) return keep; }
      else if (!simulate(base, ths)) return [];
      budget = 4000;
      const sol = solve(base, ths, 0, now);
      if (sol) return sol;
      // nothing gets him through everything: deal with what comes first, and say so
      const col = simulate(base, ths);
      if (col && col.beat - now < 1.2) {
        const k = `${col.type}@${col.beat.toFixed(1)}`;
        if (!noAnswerSeen.has(k)) { noAnswerSeen.add(k); log.noAnswer.push({ beat: +col.beat.toFixed(2), threat: col.type, at: +now.toFixed(2), px: Math.round(d.player.x - d.camX), plan: base.map((j) => `${j.kind}@${j.t.toFixed(2)}`), ...(col.j ? { swallowed: `${col.j.kind}@${col.j.t.toFixed(2)}` } : {}) }); }
      }
      const out = [];
      for (let it = 0; it < 4; it++) {
        const c0 = simulate([...base, ...out], ths);
        if (!c0 || c0.type === 'swallowed') break;
        let best = null; let bestR = -1;
        for (const c of candidates(now + 0.03, c0.beat, 60)) {
          const j = mk(c, c0, false);
          const r = simulate([...base, ...out, j], ths);
          const rb = r ? (r.type === 'swallowed' ? -1 : r.beat) : 99999;
          if (rb > bestR + 0.05) { best = j; bestR = rb; }
          if (!r) break;
        }
        if (!best || bestR <= c0.beat + 0.1) break;
        out.push(best);
      }
      return out;
    };

    // ── pressing
    const isDown = inp.isDown.bind(inp);
    let holdUntil = 0;
    let freeze = false;
    inp.isDown = (a) => {
      if (freeze) return false;
      if (a === 'jump' && window.__vt < holdUntil) return true;
      if (a === 'left' || a === 'right') {
        if (dashFrame) return a === 'right';
        if (airDir) {
          // running through the air for this jump, until he lands again
          if (!d.player.onGround) airDirLeft = true;
          else if (airDirLeft) { airDir = 0; stayAfter = d.conductor.beat + STAY; }
          if (airDir) return a === (airDir > 0 ? 'right' : 'left');
        }
        const px = d.player.x - d.camX;
        // running from a charge: get ahead of the nose and stay there (no stepping back yet)
        if (goal !== null) return a === 'right' && px < goal;
        if (stepGoal && d.conductor.beat < stepGoal.until) { const dx = stepGoal.x - px; return Math.abs(dx) > HOME_DEAD && a === (dx > 0 ? 'right' : 'left'); }
        if (!d.player.onGround) return false;
        if (stayAfter !== null && d.conductor.beat < stayAfter) return false;
        // home to his spot, never back into the engine's nose
        const g = Math.max(ANCHOR, d.boss.noseX + 70);
        const dx = g - px;
        if (Math.abs(dx) > HOME_DEAD) return a === (dx > 0 ? 'right' : 'left');
        return false;
      }
      return isDown(a);
    };
    // the audio-clock time that the game hears as `beat`
    const ctxOfBeat = (beat) => {
      const c = d.conductor;
      let t = c.ctxTimeOfBeat(beat);
      for (let k = 0; k < 3; k++) t -= (c.beatAtCtxTime(t, 0) - beat) * c.secondsPerBeat(beat) / Math.max(0.05, c.rate);
      return t;
    };
    let airDir = 0;
    let airDirLeft = false;
    const pressJump = (beat, why, hold = 0.45, dir = 0) => {
      inp.pressed.set('jump', ctxOfBeat(beat));
      holdUntil = window.__vt + hold;
      airDir = dir || 0;
      airDirLeft = false;
      lastWhy = why;
    };
    let lastWhy = '';
    const lastFired = [];
    const j0 = d.onPlayerJump.bind(d);
    d.onPlayerJump = () => {
      j0();
      log.jumps++;
      const lab = d.lastJump && d.lastJump.label;
      if (lab) log.onBeat++;
      if (lab === 'PERFECT!') log.perfect++;
      lastFired.push({ beat: +d.lastJump.beat.toFixed(2), why: lastWhy, label: lab || 'off' });
      if (lastFired.length > 4) lastFired.shift();
    };

    // ── hits
    const h0 = d.hurt.bind(d);
    d.hurt = (src, ign) => {
      const before = d.hurtCount;
      const pre = { px: Math.round(d.player.x - d.camX), y: Math.round(d.player.y), ground: d.player.onGround };
      h0(src, ign);
      if (d.hurtCount > before) {
        const b = d.conductor.beat;
        log.hurts.push({ src, beat: +b.toFixed(2), section: sectionOf(b), ...pre, hits: d.hits, spring: +d.spring.toFixed(2),
          lastJumps: lastFired.slice(-2), near: d.hazards.map((h) => Object.keys(h).includes('lumps') ? 'coal' : Object.keys(h).includes('posts') ? 'crossing' : Object.keys(h).includes('clocks') ? 'cuckoo' : 'startX' in h ? 'wave' : 'fade' in h ? 'ring' : 'peak' in h ? 'lunge' : 'cars' in h ? 'roofRun' : 'landBeat' in h && 'fallBeats' in h ? 'drop' : h.e ? h.e.type : '?').filter((x, i, a) => a.indexOf(x) === i) });
        window.__hurtFlag++;
        if (d.state === 'dead') log.deaths.push({ beat: +b.toFixed(2), section: sectionOf(b) });
      }
    };

    // ── the per-frame autopilot
    const lungeSeen = new Map(); // lunge → { miss, start }
    let redFidget = null;
    const listenFidget = new Map();
    d.events.on('preupdate', () => {
      if (d.state !== 'play') return;
      dashFrame = false;
      const now = d.conductor.beat;
      log.beat = now;
      log.section = sectionOf(now);
      const p = d.player;
      const px = p.x - d.camX;
      const spb = spbNow();
      // the red signal: nobody moves until the arm goes back up
      const red = d.hazards.find((h) => 'hold' in h && 'stopT' in h && 'caught' in h);
      freeze = !!(red && now >= red.e.beat - 1.2 && !red.done);
      if (red && redFidget === null) redFidget = missRoll();
      if (freeze) {
        if (redFidget && red.stopped && d.time.now / 1000 - red.stopT > 0.6 && !red.caught) { freeze = false; pressJump(now, 'fidget'); log.missed.push({ beat: +now.toFixed(2), what: 'redSignal' }); redFidget = false; }
        return;
      }
      if (d.conductor.rate < 0.99) return; // a fermata or a time stop: nothing moves
      // the tunnel: a fidget in a listening window (missed reaction)
      for (const w of listen) {
        if (now >= w[0] + 0.2 && now < w[1] - 0.3 && !listenFidget.has(w[0])) {
          const m = missRoll();
          listenFidget.set(w[0], m);
          if (m && p.onGround) { pressJump(now, 'fidget'); log.missed.push({ beat: +now.toFixed(2), what: 'tunnelListen' }); }
        }
      }
      // the charges: run right of where the nose will get to, then back to the spot
      goal = null;
      for (const h of d.hazards) {
        if (!('peak' in h && 'dist' in h && 'tele' in h)) continue;
        if (d.boss.lungeCancelled === h.peak) continue;
        if (!lungeSeen.has(h)) {
          const miss = missRoll();
          lungeSeen.set(h, { miss, react: h.peak - h.tele + (O.jitter ? (0.18 + Math.abs(gauss()) * O.jitter / 1000) / spb : 0) });
          if (miss) log.missed.push({ beat: h.peak, what: 'lunge' });
        }
        const ls = lungeSeen.get(h);
        if (ls.miss || now < ls.react) continue;
        const base = d.boss.screenX - d.boss.lunge;
        const lungeAt = (b) => (b < h.peak + 0.5 ? h.dist : b < h.peak + 2.5 ? h.dist * (1 - smooth((b - (h.peak + 0.5)) / 2)) : 0);
        const g = base + lungeAt(now + 0.5) + 40 + 75;
        if (g > ANCHOR && (goal === null || g > goal)) goal = g;
      }
      if (O.debug && Math.floor(now * 4) !== window.__lastQ) { window.__lastQ = Math.floor(now * 4); if (goal !== null || d.boss.lunge > 1) log.trace.push(`${now.toFixed(2)} px${Math.round(px)} goal${goal === null ? '-' : Math.round(goal)} nose${Math.round(d.boss.noseX)} lunge${Math.round(d.boss.lunge)} vx${Math.round(p.vx)}`); }
      // jumps: fixed + planned; lock the ones about to happen (with the player's error)
      planned = plan();
      for (const j of [...fixedNow(), ...planned]) {
        if (j.t - now > LOCK || lockedKeys.has(j.key)) continue;
        lockedKeys.add(j.key);
        const miss = missRoll();
        const jit = O.jitter ? (gauss() * O.jitter) / 1000 / spb : 0;
        const offMs = (j.t - Math.round(j.t)) * spb * 1000;
        locked.push({ t: j.t, fireAt: j.t + jit, kind: j.kind, key: j.key, miss, fired: false, dash: !!j.dash, hold: j.hold, dir: j.dir, step: !!j.step, x: j.x });
        if (O.debug) log.trace.push(`${now.toFixed(2)} lock ${j.kind}@${j.t.toFixed(2)} px${Math.round(px)} g${p.onGround ? 1 : 0}`);
        if (miss) { log.missed.push({ beat: +j.t.toFixed(2), what: j.kind }); blocked.push([j.t - 0.5, j.t + 0.7]); }
        if (j.step) { /* logged when it starts */ } else if (j.dash) log.dashes.push({ beat: +j.t.toFixed(2), for: j.kind.slice(5), offMs: Math.round(offMs) });
        else if (j.kind.startsWith('dodge:') && Math.abs(offMs) > 45) log.offBeat.push({ beat: +j.t.toFixed(2), for: j.kind.slice(6), offMs: Math.round(offMs), grid: j.grid });
      }
      for (const j of locked) {
        if (j.fired || now < j.fireAt) continue;
        j.fired = true;
        if (j.miss) continue;
        if (!p.onGround && j.fireAt - now < 0.02) log.swallowed += 0; // the game's buffer decides
        if (O.debug) log.trace.push(`${now.toFixed(2)} fire ${j.kind}@${j.fireAt.toFixed(2)} px${Math.round(px)} g${p.onGround ? 1 : 0} y${Math.round(p.y)}`);
        if (j.step) { stepGoal = { x: j.x ?? px + STEP_PX, until: now + STEP_BEATS }; log.steps.push({ beat: +now.toFixed(2), for: j.kind.slice(5) }); continue; }
        if (j.dash) { inp.pressed.set('dash', ctxOfBeat(j.fireAt)); dashFrame = true; lastDashAt = j.fireAt; }
        else pressJump(j.fireAt, j.kind, j.hold, j.dir);
      }
      // the spring: wind it with on-beat jumps when nothing is coming
      if (d.spring < 0.3 && p.onGround && !inZone(now)) {
        const k = Math.ceil(now + 0.2);
        const busy = locked.some((j) => !j.fired && Math.abs(j.fireAt - k) < 2.4) || [...fixedNow(), ...planned].some((j) => j.t > k - 0.5 && j.t < k + 2.4);
        const key = `wind@${k}`;
        if (!busy && quietAround(k) && !inListen(k) && !lockedKeys.has(key) && k - now <= LOCK + 0.5 && !simulate([{ t: k }], threats())) {
          lockedKeys.add(key);
          const jit = O.jitter ? (gauss() * O.jitter) / 1000 / spb : 0;
          locked.push({ t: k, fireAt: k + jit, kind: 'wind', key, miss: false, fired: false });
          log.windJumps++;
        }
      }
    });
  }, OPT);

  const STEP = 1 / 60;
  // runs up to `sec` of game time; stops early at a hit or when the state changes
  const step = (sec) =>
    page.evaluate(
      ([sec, STEP]) => {
        const d = window.game.scene.getScene('Chase');
        const st0 = d.state;
        const h0 = window.__hurtFlag;
        let n = 0;
        for (; n < Math.round(sec / STEP); n++) {
          window.__vt += STEP;
          window.game.loop.step(window.__vt * 1000);
          if (window.__hurtFlag !== h0 || d.state !== st0) { n++; break; }
        }
        return { state: d.state, beat: d.conductor.beat, hits: d.hits, len: d.level.song.lengthBeats, hurt: window.__hurtFlag !== h0, n };
      },
      [sec, STEP],
    );
  const shot = async (name) => {
    if (!OPT.out) return;
    await page.evaluate(() => { const g = window.game; g.renderer.preRender(); g.scene.render(g.renderer); g.renderer.postRender(); });
    await page.screenshot({ path: `${OPT.out}/${name}.png` });
  };

  if (OPT.record) {
    // a clip: the autopilot plays on, and every frame is drawn with the director's camera
    fs.mkdirSync(OPT.record, { recursive: true });
    const timing = [];
    const n = Math.round(OPT.recLen * OPT.fps);
    for (let k = 0; k < n; k++) {
      await step(1 / OPT.fps);
      const info = await page.evaluate(([tSec, cam]) => {
        const d = window.game.scene.getScene('Chase');
        // the camera keyframes, eased (zoom and the point it looks at)
        let a = cam[0];
        let b = cam[cam.length - 1];
        for (let i = 0; i < cam.length - 1; i++) if (tSec >= cam[i][0] && tSec <= cam[i + 1][0]) { a = cam[i]; b = cam[i + 1]; }
        const f0 = b[0] > a[0] ? Math.min(1, Math.max(0, (tSec - a[0]) / (b[0] - a[0]))) : 1;
        const f = f0 * f0 * (3 - 2 * f0);
        const pt = (tg) => {
          if (Array.isArray(tg)) return { x: tg[0], y: tg[1] };
          if (tg === 'face') return d.boss.eyesPos;
          if (tg === 'tick') return { x: d.player.x - d.camX, y: d.player.y - 60 };
          return { x: 640, y: 360 };
        };
        const pa = pt(a[2]);
        const pb = pt(b[2]);
        const z = a[1] + (b[1] - a[1]) * f;
        const cx = pa.x + (pb.x - pa.x) * f;
        const cy = pa.y + (pb.y - pa.y) * f;
        // (no sung subtitles in a clip: the words that are part of the game stay)
        const ly = d.lyricsUI;
        if (ly) for (const o of [ly.band, ly.ball, ly.ballShadow, ...ly.views.map((v) => v.container)]) o.setVisible(false);
        // (no debug labels in a clip)
        for (const o of d.children.list) if (o.type === 'Text' && /INVINCIBLE/.test(o.text)) o.setVisible(false);
        const c = window.game.scene.getScene('Chase').cameras.main;
        c.setZoom(z);
        // keep the view inside the screen (no black edges)
        const hw = 640 / z;
        const hh = 360 / z;
        c.centerOn(Math.min(1280 - hw, Math.max(hw, cx)), Math.min(720 - hh, Math.max(hh, cy)));
        const g = window.game;
        g.renderer.preRender();
        g.scene.render(g.renderer);
        g.renderer.postRender();
        return { songSec: d.conductor.songSec, beat: d.conductor.beat, rate: d.conductor.rate, state: d.state, vy: d.player.vy, ground: d.player.onGround, hits: d.hits };
      }, [k / OPT.fps, OPT.cam]);
      timing.push(info);
      await page.screenshot({ path: `${OPT.record}/f${String(k).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 92 });
      if (info.state !== 'play') break;
    }
    fs.writeFileSync(`${OPT.record}/timing.json`, JSON.stringify({ fps: OPT.fps, song: 'public/audio/smokestack/song.mp3', frames: timing }));
    console.log(JSON.stringify({ recorded: timing.length, from: timing[0], to: timing[timing.length - 1], errors }));
    await browser.close();
    stop();
    return;
  }
  await shot('start');
  const t0 = Date.now();
  let gameSec = 0;
  let last = null;
  let lastBeat = 0;
  let hurtN = 0;
  while (gameSec < OPT.max) {
    last = await step(1);
    gameSec += last.n * STEP;
    if (last.state === 'play') lastBeat = last.beat;
    if (last.hurt) {
      hurtN++;
      const h = await page.evaluate(() => window.__log.hurts[window.__log.hurts.length - 1]);
      await shot(`hurt${hurtN}_b${h ? h.beat.toFixed(1) : '?'}_${h ? h.src : ''}`);
      // and a moment later (the hit sinks in)
      const l2 = await step(0.12);
      gameSec += l2.n * STEP;
      await shot(`hurt${hurtN}_after`);
      last = l2;
    }
    if (last.state === 'dead') {
      await step(1.5);
      await shot('death');
      break;
    }
    if (last.state === 'won') {
      await step(3);
      await shot('end');
      break;
    }
  }
  const log = await page.evaluate(() => window.__log);
  const len = last.len;
  const report = {
    level: OPT.level,
    difficulty: OPT.diff,
    mode: MODE + (OPT.god ? ' (invincible survey)' : '') + (OPT.dash ? ' (+dash)' : ''),
    jitterMs: OPT.jitter,
    missRate: OPT.miss,
    seed: OPT.seed,
    from: OPT.from,
    result: last.state === 'won' ? 'victory' : last.state === 'dead' ? 'dead' : 'timeout',
    beatReached: +lastBeat.toFixed(1),
    sectionReached: last.state === 'won' ? 'end' : log.section,
    progress: last.state === 'won' ? 1 : +(lastBeat / len).toFixed(3),
    hitsTaken: log.hurts.length,
    hurts: log.hurts,
    deaths: log.deaths,
    jumps: log.jumps,
    onBeatJumps: log.onBeat,
    perfectJumps: log.perfect,
    windJumps: log.windJumps,
    missedOnPurpose: log.missed,
    offBeatDodges: log.offBeat,
    dashes: log.dashes,
    steps: log.steps,
    noAnswerFound: log.noAnswer,
    gameSeconds: Math.round(gameSec),
    realSeconds: Math.round((Date.now() - t0) / 1000),
    errors,
    trace: OPT.debug ? log.trace : undefined,
  };
  console.log(JSON.stringify(report, null, 1));
  await browser.close();
  stop();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
