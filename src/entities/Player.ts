// TICK — a pocket watch with legs and a metronome pendulum that always swings on the beat.

import Phaser from 'phaser';
import { Acting, faceWarp } from '../rig/Acting';
import { INK, Ink, PAPER } from '../rig/Ink';
import { DrawnPart, type Deform } from '../rig/DrawnPart';
import type { PlayerTuning } from '../core/types';
import type { SolidWorld } from '../world/Solids';

export interface PlayerControls {
  dir: number; // -1, 0, 1
  jumpPressed: boolean;
  jumpHeld: boolean;
  dashPressed: boolean;
  /** Multiplier for this jump (on-beat bonus). */
  jumpMultiplier: number;
  /** Extra invulnerability for this dash (on-beat bonus). */
  dashBonusMs: number;
}

export interface PlayerEnv {
  world: SolidWorld;
  /** World px/s the camera scrolls (auto-run base speed). */
  baseSpeed: number;
  autoRun: boolean;
  minX: number;
  maxX: number;
  /** A second jump in the air becomes a forward somersault that hangs longer (the duels). */
  allowFlip?: boolean;
}

const BRASS = 0xc9a24a;
const CASE = 0xd8c17a;

export class Player {
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  readonly w = 40;
  readonly h = 100;
  onGround = false;
  /** 0 … 1 through a forward somersault (a jump in the air), or -1 */
  flip = -1;
  private flipUsed = false;
  facing = 1;
  private coyote = 0;
  private jumpBuffer = 0;
  private jumpCut = false;
  private dashTime = 0;
  private dashCooldown = 0;
  private airDashUsed = false;
  invulnerable = 0;
  private squash = 1;
  private runPhase = 0;
  private drawTimer = 0;
  private mouthOpen = 0;
  dead = false;
  /** Smear drawing at the start of a dash; accent pose on a PERFECT jump. */
  private smearT = 0;
  private accentT = 0;
  /** Blinks, glances, head turns and tilts (rig/Acting.ts). */
  readonly act = new Acting();
  private accentNow = false;
  /** Facing, eased: turning round passes through a front view. */
  private faceAnim = 1;
  /** Seconds standing around doing nothing (idle acting starts after a moment). */
  private idleTime = 0;
  /** Set by the level: where Tick should look (e.g. back at a charging boss). */
  lookBias: number | null = null;
  private startleT = 0;
  private dizzyT = 0;
  /** Fired when landing (for dust/sfx). */
  onLand?: (hard: boolean) => void;
  onJump?: () => void;

  /** Tick as a whole (move, scale, hide it); inside, the drawing in layers. */
  readonly gfx: Phaser.GameObjects.Container;
  private ink: Ink;
  /** behind the body (the far arm and leg, the pendulum), the body and face, in front (the near limbs) */
  private gBack: Phaser.GameObjects.Graphics;
  private gFace: Phaser.GameObjects.Graphics;
  private gFront: Phaser.GameObjects.Graphics;
  /** The hand-drawn pieces (`npm run art -- tick`), when there are pictures of them. */
  private skin: {
    body: Phaser.GameObjects.Image;
    crown: Phaser.GameObjects.Image;
    gloves: Phaser.GameObjects.Image[];
    shoes: Phaser.GameObjects.Image[];
  } | null = null;
  /**
   * The same pieces redrawn on every drawing from their outlines (`art/vector/`), bent and
   * wobbled each time like a cel drawn again by hand (rig/DrawnPart.ts). Null: plain pictures.
   */
  private drawn: {
    body: DrawnPart;
    crown: DrawnPart;
    gloves: Record<string, DrawnPart>[];
    shoes: DrawnPart[];
  } | null = null;
  /** Drawings made so far (picks each drawing's wobble). */
  private drawingNo = 0;
  /** 1 on landing, fading: the body wobbles like jelly for a moment. */
  private landJiggle = 0;
  /**
   * Dust and smoke drawn as outlines only, like the cartoons: a lumpy puff that breaks up into
   * little drops and is gone. In the world (they stay where they were kicked up), redrawn on twos.
   */
  private puffs: { x: number; y: number; vx: number; vy: number; r: number; age: number; life: number; seed: number }[] = [];
  private puffG: Phaser.GameObjects.Graphics;
  private lastStep = 0;

  /** A copy of a texture shrunk to `w` px wide in halving steps (smooth, no jagged edges). */
  static smooth(scene: Phaser.Scene, key: string, w: number): string {
    const k = `${key}@${w}`;
    if (scene.textures.exists(k)) return k;
    if (!scene.textures.exists(key)) return key;
    const src = scene.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    if (src.width <= w) return key;
    let cur: HTMLImageElement | HTMLCanvasElement = src;
    let cw = src.width;
    let ch = src.height;
    const step = (nw: number, nh: number): void => {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(nw));
      c.height = Math.max(1, Math.round(nh));
      const x = c.getContext('2d');
      if (!x) return;
      x.imageSmoothingEnabled = true;
      x.imageSmoothingQuality = 'high';
      x.drawImage(cur, 0, 0, c.width, c.height);
      cur = c;
      cw = c.width;
      ch = c.height;
    };
    while (cw / 2 >= w) step(cw / 2, ch / 2);
    step(w, (ch * w) / cw);
    scene.textures.addCanvas(k, cur as HTMLCanvasElement);
    return k;
  }

  constructor(scene: Phaser.Scene, x: number, y: number, private tune: PlayerTuning) {
    this.x = x;
    this.y = y;
    this.gBack = scene.add.graphics();
    this.gFace = scene.add.graphics();
    this.gFront = scene.add.graphics();
    this.ink = new Ink(this.gBack);
    const has = (k: string) => scene.textures.exists(`art:tex:${k}`);
    const layers: Phaser.GameObjects.GameObject[] = [this.gBack];
    if (has('tickBody') && has('tickCrown') && has('tickGloveOpen') && has('tickShoe')) {
      // (each part from a copy shrunk smoothly to about three times its size on screen: drawn
      // eight to twelve times smaller straight from the big picture, it came out jagged)
      const SIZE: Record<string, number> = { tickBody: 210, tickCrown: 66, tickShoe: 102, tickGloveOpen: 66, tickGloveFist: 66, tickGlovePoint: 66 };
      const img = (k: string, ox: number, oy: number) => scene.add.image(0, 0, Player.smooth(scene, `art:tex:${k}`, SIZE[k] ?? 128)).setOrigin(ox, oy);
      const bodyTex = scene.textures.get(Player.smooth(scene, 'art:tex:tickBody', SIZE.tickBody)).getSourceImage() as HTMLCanvasElement;
      // the case is a circle as wide as the picture, at its bottom (the knob for the crown on top)
      const body = img('tickBody', 0.5, (bodyTex.height - bodyTex.width / 2) / bodyTex.height);
      body.setScale(70 / bodyTex.width);
      const crown = img('tickCrown', 0.5, 1);
      crown.setScale(22 / crown.height);
      const gloves = [img('tickGloveOpen', 0.5, 0.82), img('tickGloveOpen', 0.5, 0.82)];
      const shoes = [img('tickShoe', 0.4, 0.92), img('tickShoe', 0.4, 0.92)];
      for (const s of shoes) s.setScale(34 / s.width);
      this.skin = { body, crown, gloves, shoes };
      const GL = ['tickGloveOpen', 'tickGloveFist', 'tickGlovePoint'];
      if (['tickBody', 'tickCrown', 'tickShoe', ...GL].every((n) => DrawnPart.has(n))) {
        // drawn at about twice their size on screen, with room round them for bulges and smears
        const dBody = new DrawnPart(scene, 'tickBody', 150, 0.6);
        const dCrown = new DrawnPart(scene, 'tickCrown', 48);
        const hand = () => Object.fromEntries(GL.map((n) => [n, new DrawnPart(scene, n, 48)]));
        const dShoes = [new DrawnPart(scene, 'tickShoe', 72), new DrawnPart(scene, 'tickShoe', 72)];
        this.drawn = { body: dBody, crown: dCrown, gloves: [hand(), hand()], shoes: dShoes };
        const bo = dBody.origin(dBody.w / 2, dBody.h - dBody.w / 2);
        body.setTexture(dBody.key).setOrigin(bo.x, bo.y).setScale(dBody.scaleFor(70));
        dBody.boilOnScreen(0.9, 70);
        const co = dCrown.origin(dCrown.w / 2, dCrown.h);
        crown.setTexture(dCrown.key).setOrigin(co.x, co.y).setScale(dCrown.scaleForH(22));
        dCrown.boilOnScreen(0.6, 22);
        shoes.forEach((sh, i) => {
          const d = dShoes[i];
          const o = d.origin(d.w * 0.4, d.h * 0.92);
          sh.setTexture(d.key).setOrigin(o.x, o.y).setScale(d.scaleFor(34));
          d.boilOnScreen(0.7, 34);
        });
        for (const h of this.drawn.gloves) for (const d of Object.values(h)) d.boilOnScreen(0.6, 22);
      }
      layers.push(shoes[0], gloves[0], crown, body);
    }
    layers.push(this.gFace, this.gFront);
    if (this.skin) layers.push(this.skin.shoes[1], this.skin.gloves[1]);
    this.gfx = scene.add.container(0, 0, layers).setDepth(50);
    this.puffG = scene.add.graphics().setDepth(49.5);
  }

  get isDashing(): boolean {
    return this.dashTime > 0;
  }

  get bounds(): { left: number; right: number; top: number; bottom: number } {
    return { left: this.x - this.w / 2, right: this.x + this.w / 2, top: this.y - this.h, bottom: this.y };
  }

  /** Smaller box used for getting hurt (forgiving). */
  get hurtbox(): { left: number; right: number; top: number; bottom: number } {
    return { left: this.x - 14, right: this.x + 14, top: this.y - 88, bottom: this.y - 6 };
  }

  /** Advance by `dt` seconds. Long frames (slow machines) are split into small steps,
   *  so Tick moves at real speed instead of in slow motion. */
  update(dt: number, c: PlayerControls, env: PlayerEnv): void {
    const n = Math.min(6, Math.max(1, Math.ceil(dt / (1 / 60) - 0.01)));
    const sub = dt / n;
    for (let i = 0; i < n; i++) this.step(sub, i === 0 ? c : { ...c, jumpPressed: false, dashPressed: false }, env);
  }

  private step(dt: number, c: PlayerControls, env: PlayerEnv): void {
    const T = this.tune;
    const ms = dt * 1000;
    this.coyote -= ms;
    this.jumpBuffer -= ms;
    this.dashCooldown -= ms;
    this.invulnerable -= ms;
    if (this.dashTime > 0) this.dashTime -= ms;

    if (c.jumpPressed) this.jumpBuffer = T.jumpBufferMs;
    // (running on his own, he always faces the way the world goes: ← only brakes, it never turns
    // him round to moonwalk backwards)
    if (env.autoRun) this.facing = env.baseSpeed >= 0 ? 1 : -1;
    else if (c.dir !== 0) this.facing = c.dir;
    this.idleTime = this.onGround && c.dir === 0 && Math.abs(this.vx) < 20 && !c.jumpPressed && !c.dashPressed ? this.idleTime + dt : 0;

    // dash
    // (once on the ground or once per jump: an air dash, as in the cartoons)
    if (c.dashPressed && this.dashCooldown <= 0 && (this.onGround || !this.airDashUsed)) {
      if (!this.onGround) this.airDashUsed = true;
      this.smearT = 0.1;
      this.drawTimer = 0;
      this.dashTime = T.dashMs;
      this.dashCooldown = T.dashCooldownMs;
      this.invulnerable = Math.max(this.invulnerable, T.dashMs + c.dashBonusMs);
      this.vy = Math.min(this.vy, 0) * 0.3;
      // a burst of smoke left behind where he shot off
      this.kick(-this.facing * 22, -8, 3, -this.facing * 170, -10, 12, 40, true);
    }

    // horizontal
    const base = env.autoRun ? env.baseSpeed : 0;
    if (this.dashTime > 0) {
      this.vx = base + this.facing * T.dashSpeed;
    } else {
      const target = base + c.dir * T.runSpeed;
      const acc = T.acceleration * (this.onGround ? 1 : T.airControl);
      if (this.vx < target) this.vx = Math.min(target, this.vx + acc * dt);
      else this.vx = Math.max(target, this.vx - acc * dt);
    }

    // jump
    if (this.jumpBuffer > 0 && (this.onGround || this.coyote > 0)) {
      this.vy = -T.jumpVelocity * c.jumpMultiplier;
      this.onGround = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.jumpCut = false;
      this.squash = 1.25;
      this.mouthOpen = 1;
      this.onJump?.();
    }
    else if (this.jumpBuffer > 0 && env.allowFlip && !this.onGround && !this.flipUsed && this.flip < 0) {
      // a jump in the air: a forward somersault, a new lift and a slower fall while it lasts
      this.flipUsed = true;
      this.flip = 0;
      this.vy = -T.jumpVelocity * 0.78;
      this.vx += this.facing * 90;
      this.jumpBuffer = 0;
      this.jumpCut = true;
      this.squash = 1.2;
      this.kick(0, 0, 3, 0, -40, 9, 40);
      this.onJump?.();
    }
    if (this.onGround) {
      this.airDashUsed = false;
      this.flipUsed = false;
      this.flip = -1;
    }
    if (this.flip >= 0) {
      this.flip += dt / 0.55;
      if (this.flip >= 1) this.flip = -1;
    }
    if (!c.jumpHeld && this.vy < 0 && !this.jumpCut) {
      this.vy *= T.jumpCutMultiplier;
      this.jumpCut = true;
    }

    // gravity (floaty during dash)
    if (this.dashTime <= 0) this.vy = Math.min(this.vy + T.gravity * (this.flip >= 0 ? 0.62 : 1) * dt, 1700);

    this.moveX(this.vx * dt, env);
    const wasGround = this.onGround;
    const fallSpeed = this.vy;
    this.moveY(this.vy * dt, env);
    if (!wasGround && this.onGround) {
      this.squash = fallSpeed > 900 ? 0.72 : 0.84;
      this.landJiggle = fallSpeed > 900 ? 1 : 0.7;
      this.kick(0, 0, fallSpeed > 900 ? 5 : 4, 0, -14, fallSpeed > 900 ? 12 : 9, 60);
      this.onLand?.(fallSpeed > 900);
    }
    if (wasGround && !this.onGround && this.vy >= 0) this.coyote = T.coyoteMs;

    // clamp to screen
    if (this.x < env.minX) {
      this.x = env.minX;
      if (this.vx < base) this.vx = base;
    }
    if (this.x > env.maxX) {
      this.x = env.maxX;
      if (this.vx > base) this.vx = base;
    }

    // animation state
    this.squash += (1 - this.squash) * Math.min(1, dt * 12);
    const relSpeed = Math.abs(this.vx - (env.autoRun ? 0 : 0));
    if (this.onGround) this.runPhase += dt * (6 + relSpeed / 45);
    this.mouthOpen = Math.max(0, this.mouthOpen - dt * 3);
  }

  private moveX(dx: number, env: PlayerEnv): void {
    this.x += dx;
    const b = this.bounds;
    for (const s of env.world.near(b.left, b.right)) {
      if (s.oneWay) continue;
      if (b.bottom > s.y + 2 && b.top < s.y + s.h) {
        if (dx > 0 && b.right > s.x && b.left < s.x) this.x = s.x - this.w / 2;
        else if (dx < 0 && b.left < s.x + s.w && b.right > s.x + s.w) this.x = s.x + s.w + this.w / 2;
      }
    }
  }

  private moveY(dy: number, env: PlayerEnv): void {
    const prevBottom = this.y;
    const prevTop = this.y - this.h;
    this.y += dy;
    this.onGround = false;
    const b = this.bounds;
    for (const s of env.world.near(b.left + 4, b.right - 4)) {
      if (dy >= 0) {
        if (prevBottom <= s.y + 1 && b.bottom >= s.y) {
          this.y = s.y;
          this.vy = 0;
          this.onGround = true;
          s.onLand?.();
        }
      } else if (!s.oneWay) {
        if (prevTop >= s.y + s.h - 1 && b.top <= s.y + s.h) {
          this.y = s.y + s.h + this.h;
          this.vy = 0;
        }
      }
    }
    // standing still on ground: probe slightly below
    if (!this.onGround && dy === 0) {
      for (const s of env.world.near(b.left + 4, b.right - 4)) if (Math.abs(this.y - s.y) < 1) this.onGround = true;
    }
  }

  /** A quick held "ta-da!" pose (called on PERFECT jumps). */
  /** Jump with fright: eyes pop, arms up. */
  startle(): void {
    this.startleT = 0.35;
    this.drawTimer = 0;
  }

  /** Stars spinning round his head after a hit. */
  dizzy(): void {
    this.dizzyT = 1.4;
  }

  accent(): void {
    this.accentNow = true;
    this.accentT = 0.16;
    this.drawTimer = 0;
  }

  /** Drive the drawing from recorded positions (the ghost of the previous try). */
  ghostStep(dt: number, x: number, y: number, onGround: boolean, facing: number): void {
    const moved = Math.abs(x - this.x);
    this.vx = 300; // the ghost replays a run: keep the legs going
    this.x = x;
    this.y = y;
    this.onGround = onGround;
    this.facing = facing;
    if (onGround) this.runPhase += dt * (6 + Math.min(600, moved / Math.max(dt, 1e-3)) / 45);
  }

  /** Dance in place to the music (title screen). */
  dance(beat: number): void {
    this.onGround = true;
    this.runPhase = beat * Math.PI;
    const ph = beat - Math.floor(beat);
    this.squash = 1 - Math.pow(1 - ph, 4) * 0.12;
  }

  /** Kick up `n` puffs at his feet (offset dx, dy), spreading `spread` px each way (or only behind). */
  private kick(dx: number, dy: number, n: number, vx: number, vy: number, r: number, spread: number, behind = false): void {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const side = behind ? -this.facing * t : t * 2 - 1;
      const rr = r * (0.75 + Math.random() * 0.5);
      this.puffs.push({
        x: this.x + dx + side * spread * 0.4,
        // (sitting on the ground, not half sunk into it)
        y: this.y + dy - rr * 0.7 - Math.random() * 3,
        vx: vx + side * spread * 2.2 + (Math.random() - 0.5) * 30,
        vy: vy - Math.random() * 40,
        r: rr,
        age: 0,
        life: 0.42 + Math.random() * 0.18,
        seed: Math.random() * 100,
      });
    }
    if (this.puffs.length > 40) this.puffs.splice(0, this.puffs.length - 40);
  }

  /** The puffs: a lumpy cloud outline, then (past half its life) little drops flying apart. */
  private paintPuffs(): void {
    const g = this.puffG;
    g.clear();
    for (const p of this.puffs) {
      const t = p.age / p.life;
      if (t < 0.5) {
        // the cloud: five lumps round a centre, swelling as it goes
        const R = p.r * (0.8 + t * 0.5);
        const lumps = 5;
        const pts: { x: number; y: number }[] = [];
        for (let i = 0; i < lumps * 4; i++) {
          const a = (i / (lumps * 4)) * Math.PI * 2 + p.seed;
          const bump = Math.abs(Math.sin((i / 4) * Math.PI)) * 0.28;
          pts.push({ x: p.x + Math.cos(a) * R * (0.82 + bump), y: p.y + Math.sin(a) * R * (0.7 + bump) });
        }
        g.fillStyle(PAPER, 1);
        g.fillPoints(pts, true);
        g.lineStyle(2.6, INK, 1);
        g.strokePoints(pts, true, true);
      } else {
        // breaking up: drops flying apart, shrinking to nothing
        const k = (t - 0.5) / 0.5;
        for (let i = 0; i < 4; i++) {
          const a = p.seed + i * 1.7;
          const d = p.r * (0.6 + k * 1.3);
          const rr = Math.max(0.6, p.r * 0.32 * (1 - k));
          const dx = p.x + Math.cos(a) * d;
          const dy = p.y + Math.sin(a) * d * 0.7 - k * 6;
          g.fillStyle(PAPER, 1);
          g.fillEllipse(dx, dy, rr * 2.2, rr * 1.7);
          g.lineStyle(2, INK, 1);
          g.strokeEllipse(dx, dy, rr * 2.2, rr * 1.7);
        }
      }
    }
  }

  /** Redraw at 12 fps ("on twos") for the hand-animated feel; position updates every frame. */
  draw(dt: number, time: number, beat: number, camX: number): void {
    this.gfx.setPosition(this.x - camX, this.y);
    this.puffG.setPosition(-camX, 0);
    for (const p of this.puffs) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - Math.min(1, dt * 5);
      p.vy *= 1 - Math.min(1, dt * 5);
    }
    this.puffs = this.puffs.filter((p) => p.age < p.life);
    // running: a little puff behind each foot as it lands
    if (this.onGround && Math.abs(this.vx) > 120 && !this.dead) {
      const step = Math.floor(this.runPhase / Math.PI);
      if (step !== this.lastStep) {
        this.lastStep = step;
        this.kick(-this.facing * 14, 0, 1, -this.facing * 70, -40, 8, 0);
      }
    }
    this.smearT = Math.max(0, this.smearT - dt);
    this.landJiggle = Math.max(0, this.landJiggle - dt * 2.6);
    this.accentT = Math.max(0, this.accentT - dt);
    // smear: stretched along the dash for a drawing or two; accent: tall and proud
    // turning round: the body narrows through a front view instead of flipping
    this.faceAnim += (this.facing - this.faceAnim) * Math.min(1, dt * 16);
    const turning = Math.abs(this.faceAnim) < 0.75;
    const accent = this.accentT > 0 && !turning;
    const sx = this.smearT > 0 ? 1.45 : accent ? 0.86 : 1;
    const sy = this.smearT > 0 ? 0.8 : accent ? 1.2 : 1;
    const fx = Math.sign(this.faceAnim || this.facing) * Math.max(0.35, Math.abs(this.faceAnim));
    // never thinner than 1 : 1.35 (stretches multiply: the jump, the ta-da and the drop shape)
    let bx = (2 - this.squash) ** 0.5 * sx;
    let by = this.squash * sy;
    if (by / bx > 1.35) {
      const m = Math.sqrt(bx * by);
      bx = m / Math.sqrt(1.35);
      by = m * Math.sqrt(1.35);
    }
    this.gfx.setScale(fx * bx, by);
    const idle = this.idleTime > 1.2 && !this.dead;
    this.startleT = Math.max(0, this.startleT - dt);
    this.dizzyT = Math.max(0, this.dizzyT - dt);
    const look = this.lookBias ?? (turning ? 0 : this.onGround ? 0.6 : 0.4);
    this.act.update(dt, beat, { look, singing: false, accent: this.accentNow, nervous: this.startleT > 0 ? 1 : 0, idle });
    this.accentNow = false;
    this.gfx.setRotation(idle || this.accentT > 0 ? this.act.tilt * 0.8 : 0);
    if (this.flip >= 0) {
      // the somersault (like a cartoon tuck): he curls up hugging his knees, goes round once,
      // fast in the middle of the turn, round the middle of his tucked body, and opens out to land
      const f = Phaser.Math.Clamp((this.flip - 0.06) / 0.8, 0, 1);
      const e = f * f * f * (f * (f * 6 - 15) + 10);
      const a = this.facing * e * Math.PI * 2;
      const u = this.tuck();
      const cy = -58;
      this.gfx.setRotation(a);
      this.gfx.setPosition(this.x - camX + cy * Math.sin(a), this.y + cy - Math.cos(a) * cy);
      // a ball: a touch wider and shorter when fully tucked
      this.gfx.setScale(this.gfx.scaleX * (1 + 0.05 * u), this.gfx.scaleY * (1 - 0.1 * u));
    }
    const flashing = this.invulnerable > 0 && Math.floor(time * 12) % 2 === 0;
    // (hurt or dashing: he blinks out every other drawing, like the old cartoons; see-through
    // would show every layer of him at once)
    this.gfx.setVisible(this.dead || !flashing);
    this.drawTimer -= dt;
    if (this.drawTimer > 0) return;
    // (the somersault is drawn twice as often: the curl and the opening out must be smooth)
    this.drawTimer = this.flip >= 0 ? 1 / 24 : 1 / 12;
    this.ink.seed = Math.floor(time * 12) % 3;
    this.paint(beat, time);
    this.paintPuffs();
  }

  /** How tucked he is during the somersault: curls up quickly, holds, opens out to land. */
  private tuck(): number {
    if (this.flip < 0) return 0;
    const t = this.flip;
    const u = t < 0.14 ? t / 0.14 : t > 0.8 ? 1 - (t - 0.8) / 0.2 : 1;
    const c = Phaser.Math.Clamp(u, 0, 1);
    return c * c * (3 - 2 * c);
  }

  private paint(beat: number, time: number): void {
    const k = this.ink;
    this.gBack.clear();
    this.gFace.clear();
    this.gFront.clear();
    k.g = this.gBack;
    let g = this.gBack;
    const skin = this.skin;
    const air = !this.onGround;
    const ph = this.runPhase;
    const bob = air ? 0 : -Math.abs(Math.sin(ph)) * 4;
    const bodyY = -64 + bob;
    const dashing = this.dashTime > 0;
    const tk = this.tuck();
    const drawn = this.drawn;
    const seed = ++this.drawingNo;
    // how each drawing is bent (u, v: -1 … 1 across the part, v down; he faces +u)
    const speed = Phaser.Math.Clamp(Math.abs(this.vx) / 520, 0, 1);
    const stepC = air || speed < 0.05 ? 0 : Math.max(0, Math.cos(ph * 2)); // 1 when a foot lands
    const rise = air ? Phaser.Math.Clamp(-this.vy / 900, -1, 1) : 0; // + going up, - falling
    const smear = dashing || this.smearT > 0 ? 1 : 0;
    const jig = this.landJiggle;
    const jigW = jig * Math.cos(seed * 2.4); // jelly: wider, taller, wider... drawing to drawing
    // (the container is mirrored by the eased facing: for a drawing or two after turning round it
    // still shows the old side, so the lean and the smear are flipped to match)
    const dirK = Math.sign(this.faceAnim || this.facing) === this.facing ? 1 : -1;
    const bodyDeform: Deform = (u0, v) => {
      const u = u0 * dirK;
      let x = u;
      let y = v;
      // running: leans into it, the top dragging ahead; a foot landing makes it heavy at the bottom
      x += speed * 0.16 * -(v - 0.6) + speed * 0.06 * (1 - v * v);
      x *= 1 + stepC * 0.07 * (v + 1) * 0.5;
      // up: pinched at the bottom like a drop going up; down: pinched at the top
      if (rise > 0) x *= 1 - rise * 0.08 * Math.max(0, v);
      else if (rise < 0) x *= 1 + rise * 0.07 * Math.max(0, -v);
      // the dash: the back half pulled out into a smear, thinning to a tail
      if (smear && u < 0) {
        x = u * (1 + 1.3 * smear) + speed * 0.1;
        y *= 1 - 0.35 * smear * Math.min(1, -u);
      }
      // landing: wobbles like jelly
      x *= 1 + jigW * 0.12;
      y *= 1 - jigW * 0.1;
      return { u: x * dirK, v: y };
    };
    // a point on the case (his own px, from the body's centre) moved with the drawing's bend, so
    // the face, the hour marks, the crown and where the limbs join stay on the case
    // (the case drawing: 279 x 301, the dial's centre 161.5 px down, shown 70 px wide)
    const CU = 35;
    const CV = 37.76;
    const V0 = 0.073;
    const onCase = (x: number, y: number): { x: number; y: number } => {
      if (!drawn) return { x, y };
      const d = bodyDeform(x / CU, (y - bodyY) / CV + V0);
      return { x: d.u * CU, y: bodyY + (d.v - V0) * CV };
    };
    // gloves and shoes: squashed a touch when they land or hit, stretched when they fly
    const limbDeform = (squashBy: number, bend: number): Deform => (u, v) => ({
      u: u * (1 + squashBy * 0.18) + bend * v * v * 0.25,
      v: v * (1 - squashBy * 0.18),
    });

    // legs
    const legs = [-1, 1].map((side) => {
      // the hips: under the case, behind it (side +1 is the leg nearer the way he faces)
      const hip = onCase(side * 7, bodyY + 30);
      const hipX = hip.x;
      const hipY = hip.y;
      let fx: number;
      let fy: number;
      if (this.dead) {
        fx = side * 26;
        fy = 0;
      } else if (air && dashing) {
        // shooting off: both legs trailing behind
        fx = side * 8 - 24;
        fy = -12 - side * 4;
      } else if (air) {
        // the front knee tucked up, the back leg stretched down and behind
        // (the raised foot stays forward and below the case: higher, it covered his chin)
        fx = side > 0 ? 26 : -16;
        fy = side > 0 ? (this.vy < 0 ? -16 : -10) : this.vy < 0 ? -6 : -1;
      } else if (Math.abs(this.vx) < 20) {
        // standing: feet planted; when idle, one foot taps on every beat
        fx = side * 12;
        const bph = beat - Math.floor(beat);
        fy = this.idleTime > 1.2 && side > 0 ? -Math.pow(1 - bph, 4) * 10 : 0;
      } else {
        const p = ph + (side > 0 ? Math.PI : 0);
        fx = side * 4 + Math.sin(p) * 15;
        fy = -Math.max(0, Math.cos(p)) * 14;
      }
      // the knee (the hose's bend): halfway, pushed forwards
      let kx = (hipX + fx) / 2 + 9;
      let ky = (hipY + fy) / 2;
      if (tk > 0) {
        // tucked: knees up at his chest, shins folded back, feet tucked under the case
        const tkx = hipX + 30 + side * 2;
        const tky = hipY - 22;
        const tfx = hipX + 12 + side * 3;
        const tfy = hipY + 8;
        kx += (tkx - kx) * tk;
        ky += (tky - ky) * tk;
        fx += (tfx - fx) * tk;
        fy += (tfy - fy) * tk;
      }
      return { side, hipX, hipY, fx, fy, kx, ky };
    });

    const drawLeg = (l: (typeof legs)[number], i: number): void => {
      // (the hose always behind the case: only the shoe of the near leg is in front)
      const kg = k.g;
      k.g = this.gBack;
      k.hose(l.hipX, l.hipY, l.kx, l.ky, l.fx, l.fy - 4, 7);
      k.g = kg;
      // tucked, the sole turns up under him
      if (skin) skin.shoes[i].setPosition(l.fx, l.fy + 1).setRotation(air ? -0.15 - tk * 2.4 : 0);
      if (drawn) {
        // the foot that is down squashes when it lands; in the air the toes point and stretch
        const down = !air && l.fy > -2;
        drawn.shoes[i].draw(seed * 7 + i, limbDeform(down ? stepC * 0.8 + jig * 0.6 : air ? -0.5 : 0, air ? -0.4 : 0));
      }
      else k.shoe(l.fx, l.fy, 16, 1);
    };

    // arms
    const arms = [-1, 1].map((side) => {
      // the shoulders: on the rim of the case (not on the dial)
      const sh = onCase(side * 32, bodyY + 2);
      const sx = sh.x;
      const sy = sh.y;
      let hx: number;
      let hy: number;
      if (this.dead) {
        hx = side * 40;
        hy = bodyY - 30;
      } else if (this.accentT > 0 || this.startleT > 0) {
        hx = side * (this.startleT > 0 ? 44 : 40);
        hy = bodyY - (this.startleT > 0 ? 54 : 46); // arms up: ta-da! (or yikes!)
      } else if (dashing) {
        // both fists thrown back, clear of the face
        hx = -44 + side * 4;
        hy = bodyY + 4 + side * 8;
      } else if (air) {
        hx = side * 34 + 4;
        hy = bodyY - 40;
      } else if (Math.abs(this.vx) < 20) {
        const hips = this.idleTime > 4;
        hx = hips ? side * 38 : sx + side * 6;
        hy = hips ? bodyY + 12 : sy + 24;
      } else {
        // swinging at his sides, outside the case (never across the face)
        const p = ph + (side > 0 ? 0 : Math.PI);
        hx = side * (38 + Math.sin(p) * 7);
        hy = sy + 18 + Math.cos(p) * 7;
      }
      if (tk > 0) {
        // tucked: both hands round the knees (fists gripping the shins)
        const thx = 34 + side * 3;
        const thy = bodyY + 20;
        hx += (thx - hx) * tk;
        hy += (thy - hy) * tk;
      }
      return { side, sx, sy, hx, hy };
    });
    const drawArm = (a: (typeof arms)[number], i: number): void => {
      // (tucked, the elbows bow out round the knees)
      const cx = (a.sx + a.hx) / 2 + a.side * 6 + tk * 10;
      const cy = (a.sy + a.hy) / 2 + 6 - tk * 8 * a.side;
      const kg = k.g;
      k.g = this.gBack;
      k.hose(a.sx, a.sy, cx, cy, a.hx, a.hy, 6);
      k.g = kg;
      const angle = Math.atan2(a.hy - cy, a.hx - cx);
      if (skin) {
        // a fist when dashing, a pointing finger on the ta-da, an open glove the rest of the time
        const kind = dashing || tk > 0.5 ? 'tickGloveFist' : this.accentT > 0 && i === 1 ? 'tickGlovePoint' : 'tickGloveOpen';
        const gl = skin.gloves[i];
        const dp = drawn?.gloves[i][kind];
        let key = Player.smooth(this.gfx.scene, `art:tex:${kind}`, 66);
        if (dp) {
          // drawn again: a fist squashes when it punches, a glove bends with the swing
          dp.draw(seed * 13 + i * 3, limbDeform(kind === 'tickGloveFist' ? 0.5 : this.accentT > 0 ? 0.6 : 0, Math.sin(ph + i * Math.PI) * speed));
          key = dp.key;
        }
        if (gl.texture.key !== key) {
          gl.setTexture(key);
          if (dp) {
            const o = dp.origin(dp.w * 0.5, dp.h * 0.82);
            gl.setOrigin(o.x, o.y);
          }
        }
        // the texture is a right hand seen from the palm (thumb on its right): his right hand (on
        // the left of the drawing, he faces us) wears it as drawn, his left one mirrored
        gl.setFlipX(i === 1);
        gl.setPosition(a.hx, a.hy).setRotation(angle + Math.PI / 2).setScale(dp ? dp.scaleForH(22) : 22 / gl.height);
      } else k.glove(a.hx, a.hy, 8, angle);
    };

    // smear: speed lines and afterimages trailing a dash
    if (this.smearT > 0 || (dashing && this.dashTime > 60)) {
      for (let i = 0; i < 3; i++) k.line(-46 - i * 6, bodyY - 20 + i * 18, -96 - i * 14, bodyY - 20 + i * 18, 3, 0x8a8478);
      g.fillStyle(CASE, 0.25).fillCircle(-30, bodyY, 30);
      g.fillStyle(CASE, 0.12).fillCircle(-58, bodyY, 28);
    }

    // the somersault's swoosh: arcs trailing the top of the ball as it goes round
    if (tk > 0.3) {
      for (let i = 0; i < 2; i++) {
        const r = 46 + i * 9;
        g.lineStyle(5 - i * 2, 0xffffff, (tk - 0.3) * (0.9 - i * 0.35));
        g.beginPath();
        g.arc(0, bodyY + 6, r, -Math.PI / 2 - 2.3, -Math.PI / 2 - 0.25, false);
        g.strokePath();
        g.lineStyle(2, INK, (tk - 0.3) * 0.6);
        g.beginPath();
        g.arc(0, bodyY + 6, r + 4, -Math.PI / 2 - 2.0, -Math.PI / 2 - 0.5, false);
        g.strokePath();
      }
    }

    drawArm(arms[0], 0);
    drawLeg(legs[0], 0);

    // metronome pendulum: extreme position exactly on every beat
    // (in the air it is drawn up short: hanging below the shoes it read as a third foot)
    const ang = Math.cos(Math.PI * beat) * 0.55;
    const plen = air ? 16 : 30;
    const pin = onCase(0, bodyY + 24);
    const px = pin.x + Math.sin(ang) * plen;
    const py = pin.y + Math.cos(ang) * plen;
    k.line(pin.x, pin.y, px, py, 3);
    k.circle(px, py, 6.5, BRASS, 3);

    // the body, the face and everything on it go on their own layer
    k.g = this.gFace;
    g = this.gFace;
    if (skin) {
      // the hand-drawn case (its blank dial centred on the body) and the crown on its knob
      skin.body.setPosition(0, bodyY);
      skin.crown.setPosition(0, bodyY - 37).setRotation(Math.sin(ph) * 0.06);
      if (drawn) {
        drawn.body.draw(seed, bodyDeform);
        drawn.crown.draw(seed * 3 + 1, limbDeform(jig * 0.5 - rise * 0.4, speed * 0.3));
        // the crown sits on the bent top of the case
        const top = onCase(0, bodyY - 37);
        skin.crown.setPosition(top.x, top.y);
      }
    } else {
      // crown + bow
      k.rrect(-6, bodyY - 42, 12, 10, 3, BRASS, 3);
      g.lineStyle(4, INK, 1);
      g.strokeCircle(0, bodyY - 48, 7);

      // case + dial
      k.circle(0, bodyY, 32, CASE, 4);
      k.circle(0, bodyY, 25, PAPER, 3);
    }
    g.fillStyle(INK, 1);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = i % 3 === 0 ? 2.4 : 1.2;
      const d = onCase(Math.cos(a) * 21, bodyY + Math.sin(a) * 21);
      g.fillCircle(d.x, d.y, r);
    }

    // face: features turn and nod with the head (fake 3D on the dial)
    const fw = faceWarp(this.act, 0, bodyY, 26, null);
    k.warp = drawn ? (x, y) => { const q = fw ? fw(x, y) : { x, y }; return onCase(q.x, q.y); } : fw;
    const lookX = this.dead ? 0 : Phaser.Math.Clamp(this.act.turn, -1, 1);
    const eyeY = bodyY - 7;
    if (this.dead) {
      for (const ex of [-8, 8]) {
        k.line(ex - 4, eyeY - 4, ex + 4, eyeY + 4, 3);
        k.line(ex + 4, eyeY - 4, ex - 4, eyeY + 4, 3);
      }
    } else {
      const pop = this.startleT > 0 ? 1.35 : 1;
      const shut = (this.act.blinking && pop === 1) || tk > 0.6;
      k.pieEye(-7, eyeY, 4.5 * pop, 7.5 * pop, lookX, air ? -0.5 : 0, shut);
      k.pieEye(8, eyeY, 4.5 * pop, 7.5 * pop, lookX, air ? -0.5 : 0, shut);
    }
    // clock hands as a little moustache that spins with time
    const minute = time * 1.2;
    k.line(0, bodyY + 4, Math.cos(minute) * 13, bodyY + 4 + Math.sin(minute) * 13, 2.5);
    k.line(0, bodyY + 4, Math.cos(minute / 12) * 8, bodyY + 4 + Math.sin(minute / 12) * 8, 3.5);
    g.fillStyle(INK, 1);
    g.fillCircle(0, bodyY + 4, 3);
    // mouth
    if (this.mouthOpen > 0.2 || this.dead) {
      k.ellipse(3, bodyY + 15, 6, 4 + this.mouthOpen * 3, INK, 0);
    } else {
      g.lineStyle(3, INK, 1);
      g.beginPath();
      g.arc(3, bodyY + 10, 7, 0.4, Math.PI - 0.4);
      g.strokePath();
    }

    k.warp = null;

    // dizzy: little stars circling his head
    if (this.dizzyT > 0) {
      for (let i = 0; i < 3; i++) {
        const a = time * 6 + (i / 3) * Math.PI * 2;
        const sx = Math.cos(a) * 30;
        const sy = bodyY - 52 + Math.sin(a) * 8;
        for (const r of [0, Math.PI / 2]) k.line(sx - Math.cos(r) * 6, sy - Math.sin(r) * 6, sx + Math.cos(r) * 6, sy + Math.sin(r) * 6, 3, BRASS);
      }
    }

    k.g = this.gFront;
    drawLeg(legs[1], 1);
    drawArm(arms[1], 1);
    k.g = this.gBack;
  }

  destroy(): void {
    this.puffG.destroy();
    this.gfx.destroy(); // the container takes its layers and pictures with it
    if (this.drawn) {
      const d = this.drawn;
      for (const p of [d.body, d.crown, ...d.shoes, ...d.gloves.flatMap((h) => Object.values(h))]) p.destroy();
      this.drawn = null;
    }
  }
}
