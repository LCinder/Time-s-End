// The Lighthouse Keeper's level (tower): the climb and the fight in the dome. `?tower=lighthouse`,
// or the test stage. Art: the sketches for now (art/lighthouse/sketches, cut into
// public/art/lighthouse-proto); music: a placeholder shanty played by the game until the song.
//
// Everything is on the beat of the song (a 6/8 shanty: two beats a bar, BPM below):
// - THE CLIMB (about 3 minutes). Phase 1 inside: 8 floors of spiral steps and landings, young at the
//   bottom and older going up (the same wall tiles repeated, the props changing), two ways up on
//   some floors, a dumbwaiter lift, trapdoors, sinking planks, bottles with letters in side niches.
//   Phase 2 outside in the storm: ledges, rings and shutters on the facade. Rest landings (the tide
//   draws back, a checkpoint).
// - THE TIDE: it breathes with the music (up on each bar), comes up hard when announced, faster if
//   Tick stops climbing; it never waits a screen below him. Touching it ends the try.
// - ENEMIES and SEA MONSTERS: crabs hopping on the landings, barrels rolling along the floor, calendar
//   pages flying like blades, jellyfish, burning oil dripping from the lamp, the kraken's tentacle
//   sweeping a floor, the sirens' song pulling Tick to their window, the leviathan's eye whose gaze
//   strikes where it looks; outside, gulls diving, the ghost ship's cannon, the kraken's great arm.
// - THE DOME: the keeper beside the great lens. The lens throws beams of light at Tick; sent back
//   with C on the beat they light the lamp a little more (his bar is the lamp filling with light).
//   He defends himself with his lantern, the foghorn and his barrels. Lit up: the ending.

import Phaser from 'phaser';
import { AudioEngine } from '../audio/AudioEngine';
import { sfx } from '../audio/Sfx';
import * as S from '../audio/Synth';
import { Game } from '../core/Game';
import { Input } from '../core/Input';
import { Player } from '../entities/Player';
import { addFilm } from '../fx/FilmPipeline';
import { Ink } from '../rig/Ink';
import { SolidWorld, type Solid } from '../world/Solids';
import { LyricsUI } from '../ui/LyricsUI';
import { FileSong } from '../audio/Songs';
import { expandLyrics, type ExpandedLine } from '../core/lyrics';
import { BREAK_BEATS, CLIMB, INTERLUDE_STORM, INTERLUDE_TOP, LINE_BEATS, MELODY, VERSE_BEATS, type SongEvent } from './towerSong';

// the song: Keep the Light On, Old Girl (public/data/lighthouse-song.json, tools/duel-song/tower_plan.py)
const BPM = 101.55;
const FH = 360; // a floor's height
const TX0 = 200; // the tower inside, left and right
const TX1 = 1080;
const FX0 = 360; // the facade outside
const FX1 = 920;
const ROW_H = 92;
const OUT_ROWS = 90;
const ROWS_PER = 18; // rows of the facade per verse of Part Two
const HOLE_W = 170;
const TEX = ['wallYoung', 'wallMid', 'wallOld', 'facadeMid', 'facadeOld', 'stepNew', 'stepOld', 'landNew', 'landOld', 'photo', 'photoOld', 'calendar', 'calendars', 'shelf', 'candle', 'stub', 'chair', 'porthole', 'wallLamp', 'ring', 'ledge', 'shutter', 'seaStrip', 'keeper', 'lantern', 'lamp', 'crab', 'crabHop', 'barrel', 'page', 'jelly', 'oil', 'gull', 'tentacle', 'siren', 'eyePort', 'ship', 'cannonball', 'bottle'];

// the painted set (art/lighthouse/sheets → public/art/lighthouse, toned to pure sepia)
const PAINTED = ['pBell', 'pLadder', 'kChairSit', 'pChair', 'pLightPlank', 'hSingA', 'hSingO', 'hSingE', 'hHum', 'hTalk', 'hSigh', 'hShout', 'hGrit', 'hScared', 'hSob', 'hDizzy', 'hDetermined', 'hCalm', 'hBlink', 'hSide', 'hHope', 'hLaugh', 'hSurprise', 'pPlanks', 'pStep', 'pStepBroken', 'pCatwalk', 'pLedge', 'pRing', 'pShutterH', 'kCoat', 'kBoot', 'kFist', 'kGloveOpen', 'kGloveOpen2', 'kLantern', 'kHorn', 'lampP', 'fxBeam', 'fxBubbles', 'fxBurst', 'fxDust', 'fxFlash', 'fxNotes', 'fxPuff', 'fxSmoke', 'fxSplash', 'fxSplash2', 'fxSun', 'fxTarget', 'fxWaves'];
// the climb's enemies, repainted in the same style (same names: they replace the sketches)
const REPAINTED = ['crab', 'crabHop', 'barrel', 'page', 'jelly', 'oil', 'gull', 'tentacle', 'siren', 'eyePort', 'ship', 'cannonball', 'bottle'];
const PAINTED_JPG = ['seaTex', 'facadeMidP', 'facadeOldP', 'domeRoom', 'wallYoungP', 'wallMidP', 'wallOldP', 'storm'];

type Extra = 'ladder' | 'light' | 'bells' | 'flip' | 'dark' | 'crab' | 'kraken' | 'lift' | 'trapdoor' | 'barrels' | 'sirens' | 'jelly' | 'pages' | 'sink' | 'eye' | 'oil' | 'bottle' | 'rest';
interface FloorSpec { age: 0 | 1 | 2; holes: (-1 | 1)[]; extras: Extra[]; sec: number }

/** The climb inside: six sections (one per verse of Part One), five floors each, the last one a rest
 *  landing. Each section brings the thing its verse sings about, and there is more and more of
 *  everything the higher Tick gets (and the song gets clearer). */
const IN_SECTIONS: [FloorSpec['age'], (-1 | 1)[], Extra[]][][] = [
  // "Keep the light on": the ladders, a single crab
  [[0, [1], []], [0, [-1], ['ladder']], [0, [1], ['crab']], [0, [-1, 1], ['ladder', 'bottle']], [0, [1], ['rest']]],
  // "Every step a year": planks of light that live on the beat
  [[0, [-1], ['light']], [0, [1], ['lift', 'crab']], [0, [-1, 1], ['light', 'barrels']], [1, [1], ['light', 'crab']], [1, [-1], ['rest', 'barrels']]],
  // "Hear the tide": the sea reaching in, the kraken's arms
  [[1, [1], ['sink', 'kraken']], [1, [-1], ['lift', 'crab']], [1, [-1, 1], ['trapdoor', 'kraken', 'bottle']], [1, [1], ['kraken', 'barrels', 'light']], [1, [-1], ['rest', 'crab', 'sink']]],
  // "The old boards fold": hinged planks, flying calendar pages
  [[1, [1], ['flip', 'pages']], [1, [-1], ['flip', 'crab', 'kraken']], [2, [-1, 1], ['pages', 'barrels', 'sink']], [2, [1], ['flip', 'pages', 'crab']], [2, [-1], ['rest', 'flip', 'kraken']]],
  // "The lamps went out": dark floors, lightning on the words, glowing jellyfish, the eye
  [[2, [1], ['dark', 'jelly']], [2, [-1], ['eye', 'oil', 'ladder']], [2, [-1, 1], ['dark', 'jelly', 'flip']], [2, [1], ['dark', 'jelly', 'oil', 'crab']], [2, [-1], ['rest', 'eye', 'kraken']]],
  // "She called from the gangway": the sirens, the bells, the foghorn answering him
  [[2, [1], ['sirens', 'bells']], [2, [-1], ['oil', 'flip', 'crab', 'pages']], [2, [-1, 1], ['sirens', 'bells', 'bottle', 'kraken']], [2, [1], ['light', 'barrels', 'jelly', 'crab']], [2, [-1], ['rest', 'eye', 'oil', 'pages']]],
];
const FLOORS: FloorSpec[] = IN_SECTIONS.flatMap((sec, si) => sec.map(([age, holes, extras]) => ({ age, holes, extras, sec: si })));
const IN_FLOORS = FLOORS.length;
/** The bottles: a letter he never sent, in each (the last goes to Elias' desk). */
const LETTERS = ['"Come aboard, my dear..." and I said tomorrow.', 'Every night I light it. Every night you do not come.', 'If you read this, I was too afraid. Forgive me, love.'];

interface Crab { x: number; y: number; lo: number; hi: number; dir: number; hop: number }
interface Arm { y: number; side: number; x0: number; x1: number; top: number; bottom: number; beat: number; judged: boolean; rearm: number }
interface Gull { beat: number; x: number; row: number; judged: boolean }
interface Barrel { y: number; x0: number; x1: number; dir: number; beat: number; judged: boolean }
interface Page { y: number; dir: number; beat: number; x0: number; x1: number; judged: boolean }
interface Jelly { x: number; y: number; phase: number }
interface Drop { x: number; y0: number; y1: number; beat: number; judged: boolean }
interface Gaze { floor: number; side: number; x: number; beat: number; judged: boolean }
interface Ball { y: number; dir: number; beat: number; judged: boolean }
interface Bottle { x: number; y: number; got: boolean; letter: number }
interface Mover { s: Solid; img?: Phaser.GameObjects.Image; kind: 'lift' | 'trap' | 'shutter' | 'sink' | 'flip' | 'light'; y0: number; y1: number; phase: number; sinkAt: number; back: number }
interface Beam { from: { x: number; y: number }; to: { x: number; y: number }; launch: number; arrive: number; state: 'fly' | 'back' | 'gone'; backAt: number; missD?: number }
/** A ladder: climbed a rung per beat (↑ on the beat: two rungs; off the beat: he slips one). */
interface Ladder { x: number; y0: number; y1: number }
/** A ship's bell hanging in the stairwell: land on it on the beat and it rings a note and bounces you. */
interface Bell { s: Solid; x: number; y: number; note: number; rang: number }
/** The song cut into the climb's pieces (see tools/duel-song/tower_plan.py). */
interface SongPiece { at: number; dur: number; beats: number }
interface SongPlan {
  file: string;
  loopFile: string;
  intro: SongPiece;
  verses: (SongPiece & { line2: number; words: [number, string][]; loopAt: number; loopDur: number })[];
  storm: SongPiece & { booms: number[] };
  dome: SongPiece;
  outro: { at: number };
}
interface Lob { from: { x: number; y: number }; to: { x: number; y: number }; launch: number; arrive: number; judged: boolean }

export class TowerScene extends Phaser.Scene {
  private world!: SolidWorld;
  private tick!: Player;
  private input2!: Input;
  private fx!: Phaser.GameObjects.Graphics;
  private ink!: Ink;
  private hud!: Phaser.GameObjects.Text;
  private card!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private t0 = 0;
  private beat = 0;
  private schedBeat = 0;
  private tide = 0;
  private tideBase = 0;
  private surgeKick = 0;
  private darkAmt = 0;
  private darkFx!: Phaser.GameObjects.Image;
  private flashFx!: Phaser.GameObjects.Rectangle;
  private gustSaid = false;
  private darkSaid = false;
  private seaBack!: Phaser.GameObjects.TileSprite;
  private seaFront!: Phaser.GameObjects.TileSprite;
  private seaDeep!: Phaser.GameObjects.Image;
  private seaAbyss!: Phaser.GameObjects.Rectangle;
  private seaMaskBack!: Phaser.GameObjects.Graphics;
  private seaMaskFront!: Phaser.GameObjects.Graphics;
  private seaFoam!: Phaser.GameObjects.Graphics;
  private lastClimb = 0;
  private climbRef = 0;
  private domePhase = 0;
  private best = 0;
  private rested = new Set<string>();
  private hits = 0;
  private tries = 0;
  private state: 'play' | 'dead' | 'won' = 'play';
  private checkpoint = { x: 640, y: 0, name: 'the bottom' };
  private crabs: Crab[] = [];
  private arms: Arm[] = [];
  private gulls: Gull[] = [];
  private barrelLanes: { y: number; x0: number; x1: number; next: number; dir: number; floor: number }[] = [];
  private barrels: Barrel[] = [];
  private pageLanes: { floor: number; ys: number[]; next: number }[] = [];
  private pages: Page[] = [];
  private jellies: Jelly[] = [];
  private oilFloors: number[] = [];
  private drops: Drop[] = [];
  private gazes: Gaze[] = [];
  private eyeFloors: { floor: number; side: number; next: number }[] = [];
  private sirenFloors: { floor: number; side: number }[] = [];
  private shipRows: number[] = [];
  private balls: Ball[] = [];
  private bottles: Bottle[] = [];
  private movers: Mover[] = [];
  private topY = 0;
  private outBase = 0;
  // the dome
  private inDome = false;
  private lamp = 0; // 0 … 1: the lamp lit
  private beams: Beam[] = [];
  private lobs: Lob[] = [];
  private horns: { beat: number; judged: boolean; kind?: 'horn' | 'stomp'; x?: number }[] = [];
  /** His charge: he runs the room from one side to the other (be up on a catwalk). */
  private charges: { start: number; from: number; to: number }[] = [];
  private attackN = 0;
  private keeperStagger = -99;
  private wonAt = -99;
  private wonCard = '';
  private lastPhase = 0;
  private nextBeam = 0;
  private nextAttack = 0;
  private parryFree = 0;
  private keeperX = 800;
  private sayT = 0;

  constructor() {
    super('Tower');
  }

  preload(): void {
    for (const k of TEX) if (!this.textures.exists(`lh:${k}`)) this.load.image(`lh:${k}`, `art/${REPAINTED.includes(k) ? 'lighthouse' : 'lighthouse-proto'}/${k}.png`);
    for (const k of PAINTED) if (!this.textures.exists(`lh:${k}`)) this.load.image(`lh:${k}`, `art/lighthouse/${k}.png`);
    for (const k of PAINTED_JPG) if (!this.textures.exists(`lh:${k}`)) this.load.image(`lh:${k}`, `art/lighthouse/${k}.jpg`);
    this.load.json('lh:song', 'data/lighthouse-song.json');
  }

  create(): void {
    this.world = new SolidWorld();
    this.ladders = [];
    this.bells = [];
    this.onLadder = null;
    this.ladderTipped = false;
    for (const k of ['crabs', 'arms', 'gulls', 'barrelLanes', 'barrels', 'pageLanes', 'pages', 'jellies', 'oilFloors', 'drops', 'gazes', 'eyeFloors', 'sirenFloors', 'shipRows', 'balls', 'bottles', 'movers', 'beams', 'lobs', 'horns'] as const) (this as unknown as Record<string, unknown[]>)[k] = [];
    this.rested = new Set();
    this.hits = 0;
    this.tries = 0;
    this.best = 0;
    this.state = 'play';
    this.inDome = false;
    this.lamp = 0;
    this.domeWalks = [];
    this.fxp = [];
    this.darkSaid = false;
    this.gustSaid = false;
    this.darkAmt = 0;
    this.attackN = 0;
    this.charges = [];
    this.checkpoint = { x: 640, y: 0, name: 'the bottom' };
    this.cameras.main.setBackgroundColor('#2a231c');
    this.buildInside();
    this.buildOutside();
    this.buildDome();
    this.secTops = [...IN_SECTIONS.map((_, k) => this.floorTop(k * 5 + 4)), ...[1, 2, 3, 4].map((k) => this.outBase - k * ROWS_PER * ROW_H - 40), this.topY];
    this.secPassed = 0;
    this.tick = new Player(this, 640, 0, Game.config.player);
    this.input2 = new Input(this, Game.controls);
    this.fx = this.add.graphics().setDepth(47); // shadows and warnings: under Tick
    this.ink = new Ink(this.fx);
    this.ink.amp = 0.6;
    // the keeper's rubber legs (behind his coat) and arms (in front of it, under his gloves)
    this.legsG = this.add.graphics().setDepth(46.1);
    this.armsG = this.add.graphics().setDepth(46.55);
    this.legsInk = new Ink(this.legsG);
    this.armsInk = new Ink(this.armsG);
    this.armsFrontG = this.add.graphics().setDepth(46.905);
    this.armsFrontInk = new Ink(this.armsFrontG);

    this.buildSea();
    const style = (size: number, font = 'Limelight') => ({ fontFamily: `${font}, Georgia, serif`, fontSize: `${size}px`, color: '#f4efe4', stroke: '#141414', strokeThickness: size > 30 ? 8 : 5, align: 'center' });
    this.hud = this.add.text(24, 690, '', style(24)).setOrigin(0, 1).setScrollFactor(0).setDepth(100);
    this.banner = this.add.text(640, 92, '', style(30, 'Rye')).setOrigin(0.5).setScrollFactor(0).setDepth(110).setAlpha(0);
    this.makeGlow();
    this.bannerShade = this.add.image(640, 92, 'lh:shade').setScrollFactor(0).setDepth(109).setAlpha(0);
    this.cardShade = this.add.image(640, 340, 'lh:shade').setScrollFactor(0).setDepth(119).setAlpha(0).setDisplaySize(1500, 700);
    this.card = this.add.text(640, 340, '', style(42, 'Rye')).setOrigin(0.5).setScrollFactor(0).setDepth(120);
    this.darkFx = this.add.image(640, 360, 'lh:dark').setScrollFactor(0).setDepth(62).setDisplaySize(1500, 1500).setAlpha(0);
    this.flashFx = this.add.rectangle(640, 360, 1280, 720, 0xfff6e0, 1).setScrollFactor(0).setDepth(62.5).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD);
    // rain in front of everything outside: drawn streaks that fall on the beat's tempo
    this.rain = this.add.tileSprite(640, 360, 1280, 720, 'lh:rain').setScrollFactor(0).setDepth(66).setAlpha(0).setBlendMode(Phaser.BlendModes.SCREEN);
    addFilm(this, 'sepia1930');
    this.t0 = AudioEngine.get().ctx.currentTime + 0.3;
    this.schedBeat = 0;
    this.songLines = [];
    this.songWords = [];
    this.songEvents = [];
    this.booms = [];
    this.foldAt = [];
    this.thunderAt = [];
    this.surges = [];
    this.gusts = [];
    this.introEnd = -99;
    const plan0 = this.cache.json.get('lh:song') as SongPlan | undefined;
    this.seg = { kind: 'intro', v: -1, start: 0, end: plan0 ? plan0.intro.beats : 4 };
    this.lyricsUI = new LyricsUI(this, this.songLines, 640, true);
    // (straight into the level from a link, the browser may hold the sound until a key is pressed)
    void AudioEngine.get().resume();
    const wake = () => void AudioEngine.get().resume();
    this.input.keyboard?.on('keydown', wake);
    this.input.on('pointerdown', wake);
    // the real song: decoded in the background; until then the placeholder band plays
    this.song = null;
    this.domeEnd = -1;
    const plan = this.cache.json.get('lh:song') as SongPlan | undefined;
    if (plan) {
      const need = [plan.file, plan.loopFile].filter((f) => !this.songBufs.has(f));
      Promise.all(need.map((f) => FileSong.load(f).then((buf) => this.songBufs.set(f, buf))))
        .then(() => {
          if (!this.scene.isActive()) return;
          this.song = plan;
          this.queueSegAudio(); // (the part already under way starts where it should be by now)
        })
        .catch(() => undefined);
    }
    this.events.once('shutdown', () => {
      for (const p of this.playing) p.src.stop();
      this.playing = [];
      AudioEngine.get().setDark(0);
      AudioEngine.get().setEcho(0);
    });
    this.respawn(false);
    this.say('CLIMB! THE TIDE IS COMING IN\nARROWS  move   ·   Z  jump (twice: somersault)   ·   SHIFT  dash', 4);
  }

  /** The sea: two layers of the painted water (the back one darker), each cut by its own rolling
   *  wave line, a cream foam rim inked along the crests, and the deep going dark below. */
  private buildSea(): void {
    if (!this.textures.exists('lh:deep')) {
      const c = this.textures.createCanvas('lh:deep', 8, 512);
      const ctx = c!.getContext();
      const gr = ctx.createLinearGradient(0, 0, 0, 512);
      gr.addColorStop(0, 'rgba(24,16,10,0)');
      gr.addColorStop(0.35, 'rgba(24,16,10,0.2)');
      gr.addColorStop(0.8, 'rgba(24,16,10,0.8)');
      gr.addColorStop(1, 'rgba(24,16,10,1)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, 8, 512);
      c!.refresh();
    }
    this.seaMaskBack = this.make.graphics({}, false);
    this.seaMaskFront = this.make.graphics({}, false);
    // (only the painting's surface band is used, once: below it the water goes deep and dark)
    this.seaBack = this.add.tileSprite(640, 0, 1400, 260, 'lh:seaTex').setOrigin(0.5, 0).setDepth(68.5).setTint(0x9a8870);
    this.seaBack.setMask(this.seaMaskBack.createGeometryMask());
    this.seaFront = this.add.tileSprite(640, 0, 1400, 260, 'lh:seaTex').setOrigin(0.5, 0).setDepth(70).setTint(0xe8dcc4);
    this.seaFront.setMask(this.seaMaskFront.createGeometryMask());
    this.seaDeep = this.add.image(640, 0, 'lh:deep').setOrigin(0.5, 0).setDepth(70.4).setDisplaySize(1400, 200);
    this.seaDeep.setMask(this.seaMaskFront.createGeometryMask());
    this.seaAbyss = this.add.rectangle(640, 0, 1400, 2400, 0x18100a).setOrigin(0.5, 0).setDepth(70.41);
    this.seaAbyss.setMask(this.seaMaskFront.createGeometryMask());
    this.seaFoam = this.add.graphics().setDepth(70.6);
  }

  /** The height of the sea's surface at x (two layers: 0 back, 1 front), rolling to the beat. */
  private seaY(x: number, layer: number, t: number, b: number): number {
    const swell = Math.pow(1 - (b % 1), 2) * 6; // the sea leans on each beat
    const amp = 1 + this.surgeKick * 2.2;
    const ph = layer ? 0 : 1.7;
    // (its rolling is counted in beats: one big roll every two bars, a chop on every beat)
    const r = (b / 8) * Math.PI * 2;
    void t;
    return this.tide - (layer ? 0 : 26) - swell
      + Math.sin(x / 150 + r * (layer ? 1 : 0.5) + ph) * 13 * amp
      + Math.sin(x / 61 - r * (layer ? 2 : 1.5) + ph * 2) * 6 * amp
      + Math.sin(x / 23 + b * Math.PI) * 2;
  }

  private drawSea(t: number, b: number, dt: number): void {
    this.surgeKick = Math.max(0, this.surgeKick - dt * 0.8);
    const visible = this.tide < this.cameras.main.scrollY + 900 && !this.inDome;
    for (const o of [this.seaBack, this.seaFront, this.seaDeep, this.seaAbyss, this.seaFoam]) o.setVisible(visible);
    if (!visible) return;
    const top = this.tide - 90;
    for (const [layer, g] of [[0, this.seaMaskBack], [1, this.seaMaskFront]] as const) {
      g.clear();
      g.fillStyle(0xffffff, 1);
      const pts: Phaser.Types.Math.Vector2Like[] = [];
      for (let x = -80; x <= 1360; x += 16) pts.push({ x, y: this.seaY(x, layer, t, b) });
      pts.push({ x: 1360, y: this.tide + 2400 }, { x: -80, y: this.tide + 2400 });
      g.fillPoints(pts, true);
    }
    this.seaBack.setY(top - 30);
    this.seaBack.tilePositionX = b * 11;
    this.seaFront.setY(top);
    this.seaFront.tilePositionX = -b * 20;
    this.seaDeep.setY(this.tide + 10);
    this.seaAbyss.setY(this.tide + 205);
    // the foam: a cream rim with an ink edge along each crest (the back one fainter), one stroke each
    this.seaFoam.clear();
    for (const layer of [0, 1]) {
      const pts: Phaser.Math.Vector2[] = [];
      for (let x = -80; x <= 1360; x += 12) pts.push(new Phaser.Math.Vector2(x, this.seaY(x, layer, t, b) - 2 + Math.sin(x / 9 + t * 4) * 1.2));
      // it swells at the crests, thins in the troughs and breaks into gaps here and there
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const c = pts[i];
        const crest = Phaser.Math.Clamp((this.tide - (a.y + c.y) / 2 + 14) / 28, 0, 1);
        const gapAt = Math.sin(a.x / 37 + t * 0.7 + layer) + Math.sin(a.x / 13 - t * 1.1);
        if (gapAt > 1.55) continue;
        const wdt = (layer ? 4 : 2.5) + crest * (layer ? 9 : 5);
        this.seaFoam.lineStyle(wdt + 4, 0x1a120b, layer ? 1 : 0.6).lineBetween(a.x, a.y, c.x, c.y);
      }
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const c = pts[i];
        const crest = Phaser.Math.Clamp((this.tide - (a.y + c.y) / 2 + 14) / 28, 0, 1);
        const gapAt = Math.sin(a.x / 37 + t * 0.7 + layer) + Math.sin(a.x / 13 - t * 1.1);
        if (gapAt > 1.55) continue;
        const wdt = (layer ? 4 : 2.5) + crest * (layer ? 9 : 5);
        this.seaFoam.lineStyle(wdt, layer ? 0xf1e6cc : 0xb9a47f, 1).lineBetween(a.x, a.y, c.x, c.y);
        // foam flecks thrown off the highest crests
        if (layer && crest > 0.8 && (i + Math.floor(t * 6)) % 9 === 0) this.seaFoam.fillStyle(0xf1e6cc, 1).fillCircle(c.x + Math.sin(t * 5 + i) * 6, c.y - 10 - ((t * 40 + i * 7) % 18), 3);
      }
    }
    // spray on the beat at the crests, and debris riding the swell
    if (Math.floor(b) !== Math.floor(b - dt / this.spb)) {
      for (let n = 0; n < 2 + Math.round(this.surgeKick * 6); n++) {
        const x = 80 + ((Math.floor(b) * 397 + n * 571) % 1120);
        this.puff(n % 2 ? 'fxSplash' : 'fxSplash2', x, this.seaY(x, 1, t, b) + 6, 50 + (n % 3) * 18 + this.surgeKick * 60, 0.45, { grow: 0.4, depth: 70.7 });
      }
    }
    for (const [key, x0, w, sp] of [['barrel', 260, 46, 0.6], ['bottle', 980, 26, 1.1], ['page', 640, 40, 0.8]] as const) {
      const x = ((x0 + b * 8 * sp) % 1400) - 60;
      const y = this.seaY(x, 1, t, b);
      const slope = (this.seaY(x + 10, 1, t, b) - this.seaY(x - 10, 1, t, b)) / 20;
      this.spr(key, x, y + w * 0.35, w, { oy: 1, rot: Math.atan(slope) + Math.sin(b * Math.PI * 0.5 + x0) * 0.15, depth: 69.8 });
    }
    // something waits below: two glowing eyes that follow Tick, and the light from above in shafts
    const ex = Phaser.Math.Clamp(this.tick.x, 200, 1080);
    const blink = (b % 8) > 7.75 ? 0.1 : 1; // (it blinks on the last eighth of the bar)
    for (const side of [-1, 1]) {
      this.spr('glow', ex + side * 40, this.tide + 170 + Math.sin(t) * 10, 90, { alpha: 0.75 * blink, depth: 70.5, add: true, sy: 0.55 });
      this.spr('glow', ex + side * 40, this.tide + 170 + Math.sin(t) * 10, 26, { alpha: 0.95 * blink, depth: 70.51, add: true, sy: 0.7 });
    }
    for (let n = 0; n < 3; n++) this.spr('fxBeam', 200 + n * 420 + Math.sin(t * 0.3 + n) * 40, this.tide + 120, 380, { rot: Math.PI * 0.5 + 0.9 + n * 0.1, alpha: 0.22, depth: 70.45, add: true });
    // the sea reaching for Tick: splashes when he is close to it
    if (this.tide - this.tick.y < 90 && Math.random() < dt * 4) this.puff('fxSplash', this.tick.x + (Math.random() - 0.5) * 120, this.tide - 4, 60, 0.4, { depth: 70.7 });
  }

  /** He is with you all the way up: the great lamp above throws his shadow down the tower, and it
   *  sings the verse (his painted faces as a silhouette, the mouth on the words), laughs when Tick
   *  is hit and sighs through the breaks. Inside it falls on the wall, swaying on the beat and
   *  brightening and fading as the beam goes round; outside it stands in the storm clouds, lit by
   *  the lightning. */
  private shadowHits = 0;
  private shadowLaughAt = -99;
  private drawKeeperShadow(t: number, b: number): void {
    const tk = this.tick;
    const inside = tk.y > this.outBase;
    if (this.hits > this.shadowHits) this.shadowLaughAt = b;
    this.shadowHits = this.hits;
    const m = LyricsUI.mouthAt(this.songLines, b);
    let head = 'hSigh';
    if (b - this.shadowLaughAt < 1.5) head = 'hLaugh';
    else if (m.index >= 0) head = m.shout ? 'hShout' : m.open > 0.75 ? 'hSingA' : m.open > 0.5 ? 'hSingO' : m.open > 0.3 ? 'hSingE' : 'hHum';
    else if (this.seg.kind === 'break') head = (b % 4) < 2 ? 'hSigh' : 'hCalm';
    // the beam going round: the shadow strengthens as it passes, a bar a turn
    const sweep = 0.55 + 0.45 * Math.pow(Math.sin(((b / 2) % 1) * Math.PI), 2);
    const sway = Math.sin(b * Math.PI) * 0.06;
    const cam = this.cameras.main;
    if (inside) {
      const side = Math.floor(this.secPassed) % 2 ? 1 : -1; // (he moves to the other wall each verse)
      this.spr(head, 640 + side * 230, cam.scrollY + 330 + Math.sin(b * Math.PI * 0.5) * 10, 560, { tint: 0x120c08, alpha: 0.42 * sweep, rot: sway, flip: side > 0, depth: 0.5 });
    } else {
      let flash = 0;
      for (const tb of this.thunderAt) if (b >= tb && b < tb + 0.6) flash = Math.max(flash, 1 - (b - tb) / 0.6);
      flash = Math.max(flash, Math.max(0, 1 - (b % 4) / 0.5) * 0.4);
      this.spr(head, 1060, 280 + Math.sin(b * Math.PI * 0.5) * 12, 520, { tint: 0x0c0806, alpha: 0.4 + flash * 0.5, rot: sway, flip: true, depth: -0.9, fixed: true });
    }
  }

  /** Floors with their lamps out (lightning on every downbeat shows the way for a moment) and
   *  the wind outside (it gusts on the bar: the rain leans and paper flies first). */
  private drawWeather(t: number, b: number, dt: number): void {
    const tk = this.tick;
    const inside = tk.y > this.outBase;
    const fl = Math.floor(-tk.y / FH - 0.05);
    const dark = inside && !this.inDome && fl >= 0 && fl < IN_FLOORS && FLOORS[fl].extras.includes('dark');
    if (dark && !this.darkSaid) {
      this.darkSaid = true;
      this.say('THE LAMPS ARE OUT\nwatch for the lightning on the beat', 3);
    }
    this.darkAmt += ((dark ? 1 : 0) - this.darkAmt) * Math.min(1, dt * 3);
    // the lightning: a great flash on the sung words ("out", "dark", "thunder", "way", "there") and a
    // faint one on each bar, so the stair can still be found between the words
    let flash = Math.max(0, 1 - (b % 2) / 0.3) * 0.45;
    for (const tb of this.thunderAt) if (b >= tb && b < tb + 0.6) flash = Math.max(flash, 1 - (b - tb) / 0.6);
    this.thunderAt = this.thunderAt.filter((tb) => tb > b - 1);
    const cam = this.cameras.main;
    this.darkFx.setPosition(tk.x - cam.scrollX, tk.y - 50 - cam.scrollY).setAlpha(this.darkAmt * (1 - flash * 0.92));
    this.flashFx.setAlpha(this.darkAmt * flash * 0.35);
    if (this.darkAmt > 0.5 && flash > 0.9) cam.shake(140, 0.004);
    // in the dark the jellyfish glow, so they can be dodged
    if (this.darkAmt > 0.05) for (const j of this.jellies) this.spr('glow', j.x, this.jellyY(j, b) + 10, 170, { alpha: this.darkAmt * 0.8, depth: 63, add: true });
    // the wind
    const g = this.gust(b);
    if (g.warn || g.push) {
      const k = g.push ? 1 : 0.45;
      for (let n = 0; n < 5; n++) {
        const f = ((t * (g.push ? 1.6 : 0.8) + n * 0.21) % 1);
        const x = g.dir > 0 ? -60 + f * 1400 : 1340 - f * 1400;
        this.spr(n % 2 ? 'page' : 'fxPuff', x, 120 + ((n * 137) % 480), n % 2 ? 34 : 60, { rot: t * 8 * g.dir + n, alpha: k * (n % 2 ? 1 : 0.5), fixed: true, depth: 65 });
      }
    }
    this.rain.tilePositionX -= g.push ? 14 * g.dir : g.warn ? 6 * g.dir : 0;
  }

  /** The gusts: outside above the sixth row, in the second half of each 8 beats: two beats of warning,
   *  then two beats that push Tick sideways (it changes sides every bar). */
  private gust(b: number): { warn: boolean; push: boolean; dir: number } {
    // (they blow on the words: "gale", "howling", "down", "drown"; two beats of warning first)
    const outside = this.tick.y < this.outBase && !this.inDome;
    const g = this.gusts.find((q) => b >= q.beat - 2 && b < q.beat + 2);
    if (!g || !outside) return { warn: false, push: false, dir: 1 };
    return { warn: b < g.beat, push: b >= g.beat, dir: g.dir };
  }

  /** A soft round glow and the rain streaks (light and weather, not drawings). */
  private makeGlow(): void {
    if (!this.textures.exists('lh:glow')) {
      const c = this.textures.createCanvas('lh:glow', 256, 256);
      const ctx = c!.getContext();
      const gr = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      gr.addColorStop(0, 'rgba(255,244,214,1)');
      gr.addColorStop(0.35, 'rgba(255,232,180,0.45)');
      gr.addColorStop(1, 'rgba(255,232,180,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, 256, 256);
      c!.refresh();
    }
    if (!this.textures.exists('lh:shade')) {
      const c = this.textures.createCanvas('lh:shade', 256, 256);
      const ctx = c!.getContext();
      const gr = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      gr.addColorStop(0, 'rgba(16,10,6,1)');
      gr.addColorStop(0.6, 'rgba(16,10,6,0.92)');
      gr.addColorStop(1, 'rgba(16,10,6,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, 256, 256);
      c!.refresh();
    }
    if (!this.textures.exists('lh:dark')) {
      // the dark of a floor with its lamps out: black, with a soft hole where Tick is
      const c = this.textures.createCanvas('lh:dark', 512, 512);
      const ctx = c!.getContext();
      const gr = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
      gr.addColorStop(0, 'rgba(8,5,3,0)');
      gr.addColorStop(0.12, 'rgba(8,5,3,0.05)');
      gr.addColorStop(0.42, 'rgba(8,5,3,0.97)');
      gr.addColorStop(1, 'rgba(8,5,3,1)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, 512, 512);
      c!.refresh();
    }
    if (!this.textures.exists('lh:rain')) {
      const c = this.textures.createCanvas('lh:rain', 256, 256);
      const ctx = c!.getContext();
      ctx.lineCap = 'round';
      for (let k = 0; k < 26; k++) {
        const x = (k * 89) % 256;
        const y = (k * 53) % 256;
        const l = 18 + (k % 4) * 8;
        ctx.strokeStyle = `rgba(236,224,200,${0.25 + (k % 3) * 0.15})`;
        ctx.lineWidth = 1 + (k % 2);
        for (const [ox, oy] of [[0, 0], [256, 0], [0, 256], [256, 256], [-256, 0], [0, -256]]) {
          ctx.beginPath();
          ctx.moveTo(x + ox, y + oy);
          ctx.lineTo(x + ox - l * 0.35, y + oy + l);
          ctx.stroke();
        }
      }
      c!.refresh();
    }
  }

  // ───────────────────────── the level ─────────────────────────

  private floorTop(i: number): number {
    return -(i + 1) * FH;
  }

  private img(key: string, x: number, y: number, w: number, depth = 5, ox = 0.5, oy = 1): Phaser.GameObjects.Image {
    const im = this.add.image(x, y, `lh:${key}`).setOrigin(ox, oy).setDepth(depth);
    im.setScale(w / im.width);
    return im;
  }

  private tile(key: string, x: number, y: number, w: number, h: number, scale: number, depth: number): Phaser.GameObjects.TileSprite {
    const t = this.add.tileSprite(x, y, w, h, `lh:${key}`).setOrigin(0.5, 0).setDepth(depth);
    t.setTileScale(scale / this.textures.get(`lh:${key}`).getSourceImage().height);
    return t;
  }

  private buildInside(): void {
    this.world.add({ x: TX0, y: 0, w: TX1 - TX0, h: 400, active: true });
    // the ground floor: boards on the rock, and under them the tower's foundations
    this.tile('pPlanks', 640, -8, TX1 - TX0, 40, 40, 6);
    this.add.tileSprite(640, 26, 1280, 300, 'lh:facadeOldP').setOrigin(0.5, 0).setDepth(1).setTint(0x5a4a3a).setTileScale(0.9);
    // the thick wall of the tower, cut away on both sides all the way up (painted stone in shadow)
    const wallH = IN_FLOORS * FH + 40;
    for (const [x, w] of [[0, TX0 - 20], [TX1 + 20, 1280 - TX1 - 20]]) {
      this.add.tileSprite(x, -wallH, w, wallH + 26, 'lh:facadeMidP').setOrigin(0, 0).setDepth(2).setTint(0x6a5a48).setTileScale(0.7);
    }
    FLOORS.forEach((F, i) => {
      const top = this.floorTop(i);
      const bottom = top + FH;
      // the painted wall of its age: each floor a different slice of the painting, every other one
      // mirrored, so the same wall never shows twice in a row
      const wallKey = ['wallYoungP', 'wallMidP', 'wallOldP'][F.age];
      const src = this.textures.get(`lh:${wallKey}`).getSourceImage();
      const sc = (TX1 - TX0) / src.width;
      const wall = this.add.tileSprite((TX0 + TX1) / 2, top, TX1 - TX0, FH, `lh:${wallKey}`).setOrigin(0.5, 0).setDepth(0);
      wall.setTileScale(sc);
      wall.tilePositionY = ((i * 0.37) % 1) * Math.max(0, src.height - FH / sc);
      wall.setFlipX(i % 2 === 1);
      this.add.rectangle(TX0 - 20, top, 40, FH, 0x241d17).setOrigin(0.5, 0).setDepth(2);
      this.add.rectangle(TX1 + 20, top, 40, FH, 0x241d17).setOrigin(0.5, 0).setDepth(2);
      // the landing at the top, with the hole(s) the stairs come up through
      const segs: [number, number][] = [];
      let x = TX0;
      for (const h of [...F.holes].sort()) {
        const hx = h < 0 ? TX0 + 60 : TX1 - 60 - HOLE_W;
        if (hx > x) segs.push([x, hx]);
        x = hx + HOLE_W;
      }
      if (x < TX1) segs.push([x, TX1]);
      const trapSeg = F.extras.includes('trapdoor') ? segs.reduce((p, c) => (c[1] - c[0] > p[1] - p[0] ? c : p)) : null;
      for (const [x0, x1] of segs) {
        if (trapSeg && x0 === trapSeg[0]) {
          // a trapdoor in the middle of this landing: open two beats, shut two
          const mid = (x0 + x1) / 2;
          this.landing(x0, mid - 60, top, F.age);
          this.landing(mid + 60, x1, top, F.age);
          const s = this.world.add({ x: mid - 60, y: top, w: 120, h: 18, oneWay: true, active: true });
          const im = this.img('pPlanks', mid, top - 8, 120, 6, 0.5, 0);
          this.movers.push({ s, img: im, kind: 'trap', y0: top, y1: top, phase: 0, sinkAt: -1, back: -1 });
        } else this.landing(x0, x1, top, F.age);
      }
      // the steps up to each hole: a zigzag of planks (sinking planks on some floors); on a ladder
      // floor the first hole has a ladder instead, and on a bell floor the planks are ship's bells
      for (const h of F.holes) {
        if (F.extras.includes('ladder') && h === F.holes[0]) {
          const lx = h < 0 ? TX0 + 60 + HOLE_W + 34 : TX1 - 60 - HOLE_W - 34;
          this.ladders.push({ x: lx, y0: bottom, y1: top });
          const lad = this.add.tileSprite(lx, top - 34, 70, FH + 34, 'lh:pLadder').setOrigin(0.5, 0).setDepth(5.5);
          lad.setTileScale(70 / this.textures.get('lh:pLadder').getSourceImage().width);
          continue;
        }
        const hx = h < 0 ? TX0 + 60 + HOLE_W / 2 : TX1 - 60 - HOLE_W / 2;
        const both = F.holes.length > 1;
        const startX = both ? 640 : h < 0 ? TX1 - 220 : TX0 + 220;
        const n = 4;
        for (let k = 1; k <= n; k++) {
          const f = k / (n + 1);
          const sx = startX + (hx - startX) * f + (k % 2 ? 60 : -60) * (both ? 0.5 : 1);
          const sy = bottom - (FH * k) / (n + 1);
          if (F.extras.includes('bells') && k % 2 === 1) {
            // a bell on its rope from the landing above (the notes climb the minor scale)
            const s = this.world.add({ x: sx - 34, y: sy, w: 68, h: 12, oneWay: true, active: true });
            this.bells.push({ s, x: sx, y: sy, note: [62, 65, 69, 74][(k + i) % 4], rang: -9 });
            continue;
          }
          const s = this.world.add({ x: sx - 55, y: sy, w: 110, h: 14, oneWay: true, active: true });
          if (F.extras.includes('light') && k % 2 === 0) {
            // a plank of light: it is there while the beam is on it (two beats), gone for two
            this.movers.push({ s, kind: 'light', y0: sy, y1: sy, phase: (k / 2) % 2, sinkAt: -1, back: -1 });
            continue;
          }
          const im = this.img(F.age < 2 ? 'pStep' : 'pStepBroken', sx, sy + 26, 130, 6, 0.5, 0.42);
          if (F.extras.includes('sink') && k % 2 === 0) this.movers.push({ s, img: im, kind: 'sink', y0: sy, y1: sy, phase: 0, sinkAt: -1, back: -1 });
          else if (F.extras.includes('flip')) this.movers.push({ s, img: im, kind: 'flip', y0: sy, y1: sy, phase: k % 2, sinkAt: -1, back: -1 });
        }
      }
      // the dumbwaiter: a lift at the side going up and down a whole floor (two beats each way)
      if (F.extras.includes('lift')) {
        const lx = F.holes[0] < 0 ? TX1 - 110 : TX0 + 110;
        const s = this.world.add({ x: lx - 60, y: bottom - 20, w: 120, h: 14, oneWay: true, active: true });
        const im = this.img('pCatwalk', lx, bottom - 28, 130, 7, 0.5, 0.86);
        this.movers.push({ s, img: im, kind: 'lift', y0: bottom - 20, y1: top - 4, phase: 0, sinkAt: -1, back: -1 });
        this.add.rectangle(lx, top, 4, FH, 0x6b5a46).setOrigin(0.5, 0).setDepth(3);
      }
      // the props: what makes each floor its own year
      // (the photographs, lamps and shelves are in the painted wall; what stands on the floor stays)
      if (F.age === 2 && i % 2 === 0) this.img('chair', TX0 + 120 + (i % 3) * 200, top + FH - 2, 110, 3);
      if (F.age === 1 && i % 2 === 1) this.img('calendars', TX1 - 140, top + FH - 2, 80, 3);
      // what lives on this floor
      const big = segs.reduce((p, c) => (c[1] - c[0] > p[1] - p[0] ? c : p));
      if (F.extras.includes('crab')) this.crabs.push({ x: (big[0] + big[1]) / 2, y: top, lo: big[0] + 30, hi: big[1] - 30, dir: 1, hop: -1 });
      const side = F.holes[0] < 0 ? 1 : -1;
      if (F.extras.includes('kraken')) this.arms.push({ y: bottom - 50, side, x0: TX0, x1: TX1, top, bottom, beat: -1, judged: false, rearm: 0 });
      if (F.extras.includes('barrels')) this.barrelLanes.push({ y: bottom, x0: TX0 + 10, x1: TX1 - 10, next: -1, dir: side, floor: i });
      if (F.extras.includes('pages')) this.pageLanes.push({ floor: i, ys: [bottom - 40, top + FH * 0.45], next: -1 });
      if (F.extras.includes('jelly')) for (const jx of [460, 820]) this.jellies.push({ x: jx, y: top + FH * 0.55, phase: jx / 300 });
      if (F.extras.includes('oil')) this.oilFloors.push(i);
      if (F.extras.includes('eye')) {
        this.eyeFloors.push({ floor: i, side: -side, next: -1 });
        this.img('porthole', -side < 0 ? TX0 + 70 : TX1 - 70, top + 170, 120, 3);
      }
      if (F.extras.includes('sirens')) {
        this.sirenFloors.push({ floor: i, side });
        this.img('porthole', side < 0 ? TX0 + 70 : TX1 - 70, top + 200, 120, 3);
      }
      if (F.extras.includes('bottle')) {
        // in a niche at the side wall, up a little: a short detour to reach
        const bx = side < 0 ? TX0 + 40 : TX1 - 40;
        const by = top + FH * 0.42;
        this.world.add({ x: bx - 40, y: by, w: 80, h: 14, oneWay: true, active: true });
        this.img(F.age < 2 ? 'pStep' : 'pStepBroken', bx, by + 26, 100, 6, 0.5, 0.42);
        this.addBottle(bx, by - 6);
      }
    });
  }

  private landing(x0: number, x1: number, y: number, age: number): void {
    if (x1 - x0 < 10) return;
    this.world.add({ x: x0, y, w: x1 - x0, h: 18, oneWay: true, active: true });
    const t = this.tile('pPlanks', (x0 + x1) / 2, y - 8, x1 - x0, 36, 36, 6);
    if (age === 2) t.setTint(0xb9a68c);
  }

  private addBottle(x: number, y: number): void {
    // (drawn live in drawFx: a little bottle with a rolled letter inside)
    this.bottles.push({ x, y, got: false, letter: this.bottles.length });
  }

  private buildOutside(): void {
    this.outBase = this.floorTop(IN_FLOORS - 1);
    const H = OUT_ROWS * ROW_H + 260;
    const yTop = this.outBase - H;
    this.storm = this.add.image(640, 360, 'lh:storm').setScrollFactor(0).setDepth(-1).setDisplaySize(1280, 720);
    this.farSea = this.add.tileSprite(640, 560, 1280, 160, 'lh:seaTex').setOrigin(0.5, 0).setScrollFactor(0).setDepth(-0.95);
    // the painted outside wall (its tile is the painting and its mirror, so it never shows a seam)
    const mid = this.add.tileSprite((FX0 + FX1) / 2, yTop, FX1 - FX0, H, 'lh:facadeMidP').setOrigin(0.5, 0).setDepth(1);
    mid.setTileScale((FX1 - FX0) / this.textures.get('lh:facadeMidP').getSourceImage().width);
    const old = this.add.tileSprite((FX0 + FX1) / 2, yTop, FX1 - FX0, H * 0.55, 'lh:facadeOldP').setOrigin(0.5, 0).setDepth(1);
    old.setTileScale((FX1 - FX0) / this.textures.get('lh:facadeOldP').getSourceImage().width);
    // the cornice: the stone ledge round the tower where the inside ends (it hides the join)
    this.add.tileSprite(640, this.outBase - 22, 1280, 46, 'lh:facadeOldP').setOrigin(0.5, 0).setDepth(7).setTint(0x8a7a64).setTileScale(0.5);
    this.add.tileSprite(640, this.outBase - 30, 1280, 14, 'lh:pPlanks').setOrigin(0.5, 0).setDepth(7.1).setTileScale(0.3);
    // the window he climbs out of
    this.img('porthole', 640, this.outBase - 30, 140, 3);
    for (let r = 1; r <= OUT_ROWS; r++) {
      const y = this.outBase - r * ROW_H;
      const side = r % 2 ? -1 : 1;
      const x = 640 + side * (50 + ((r * 53) % 80));
      const sec = Math.floor((r - 1) / ROWS_PER); // which verse of Part Two (0-4)
      const inSec = ((r - 1) % ROWS_PER) + 1;
      if (sec === 4 && inSec % 6 === 3) {
        // the last verse: ship's bells hung out over the drop (ring them on the beat to fly)
        const s = this.world.add({ x: x - 34, y, w: 68, h: 12, oneWay: true, active: true });
        this.bells.push({ s, x, y, note: [62, 65, 69][inSec % 3], rang: -9 });
      } else if (r % 5 === 0) {
        const s = this.world.add({ x: x - 55, y, w: 110, h: 14, oneWay: true, active: true });
        const im = this.img('pShutterH', x, y - 4, 112, 6, 0.5, 0);
        this.movers.push({ s, img: im, kind: 'shutter', y0: y, y1: y, phase: r % 2, sinkAt: -1, back: -1 });
      } else if (r % 3 === 0) {
        this.world.add({ x: x - 34, y, w: 68, h: 14, oneWay: true, active: true });
        this.img('pRing', x, y - 4, 74, 6, 0.5, 0);
      } else {
        this.world.add({ x: x - 60, y, w: 120, h: 14, oneWay: true, active: true });
        this.img('pStep', x, y + 26, 130, 6, 0.5, 0.42);
      }
      if (inSec === ROWS_PER && r < OUT_ROWS) {
        // the rest ledge at the end of each verse
        this.world.add({ x: FX0, y: y - 40, w: FX1 - FX0, h: 14, oneWay: true, active: true });
        this.tile('pPlanks', 640, y - 48, FX1 - FX0, 36, 36, 6);
      }
      if (r === 62) {
        // the brave way: a ring far out in the storm, with the third bottle
        this.world.add({ x: FX1 + 60, y, w: 60, h: 14, oneWay: true, active: true });
        this.img('pRing', FX1 + 90, y - 4, 74, 6, 0.5, 0);
        this.addBottle(FX1 + 90, y - 6);
      }
      // more of everything the higher he gets: gulls from the fourth verse on, more of them in the last;
      // ships out at sea in the last verse (and on the words of the third); the kraken from the second
      if ((sec === 3 && inSec % 6 === 2) || (sec === 4 && inSec % 4 === 2)) this.gulls.push({ beat: -1, x: 0, row: r, judged: false });
      if (sec === 4 && (inSec === 5 || inSec === 13)) this.shipRows.push(r);
      if ((sec >= 1 && inSec === 9) || (sec >= 3 && inSec === 15)) this.arms.push({ y: y - 50, side: sec % 2 ? -1 : 1, x0: FX0 - 120, x1: FX1 + 120, top: y - ROW_H * 2, bottom: y + ROW_H, beat: -1, judged: false, rearm: 0 });
    }
  }

  private buildDome(): void {
    this.topY = this.outBase - (OUT_ROWS + 1) * ROW_H;
    // inside the dome: the painted lamp room (glass panes in brass, the storm and the sea beyond);
    // the camera holds still here with the floor at 640 px down the screen
    // (it fades in as Tick comes up through the floor; until then the storm is above the facade)
    this.domeRoom = this.add.image(640, this.topY - 640, 'lh:domeRoom').setOrigin(0.5, 0).setDepth(2).setDisplaySize(1280, 720).setAlpha(0);
    // the floor round the lamp (you come up through it), and two catwalks hanging on their chains
    this.world.add({ x: 140, y: this.topY, w: 1000, h: 20, oneWay: true, active: true });
    for (const cx of [380, 900]) {
      this.world.add({ x: cx - 80, y: this.topY - 150, w: 160, h: 14, oneWay: true, active: true });
      this.domeWalks.push(this.img('pCatwalk', cx, this.topY - 158, 190, 4, 0.5, 0.86).setAlpha(0));
    }
  }

  // ───────────────────────── the song (placeholder) and its beat ─────────────────────────

  private get spb(): number {
    return 60 / BPM;
  }

  /** The song as the climb goes: a verse while Tick climbs its section, then its instrumental break,
   *  looping until he is up on the rest landing; the next verse starts on the next bar. The parts are
   *  planned a few beats ahead so that every word's event can be announced in time. */
  private planSong(b: number): void {
    if (this.inDome) {
      // the lamp room: the song plays on to its end, then the last bars of its music go round
      if (this.song && this.domeEnd > 0 && b > this.domeEnd - 6) {
        const at = this.domeEnd;
        const P = this.song.dome;
        const spbFile = P.dur / P.beats;
        this.playPiece(this.song.loopFile, this.t0 + at * this.spb, P.at + P.dur - 16 * spbFile, 16 * this.spb, spbFile / this.spb);
        this.domeEnd = at + 16;
      }
      return;
    }
    while (this.seg.end - b < 6) {
      const s = this.seg;
      const at = s.end;
      if (s.kind === 'interlude' && s.v >= CLIMB.length) return; // (the top: the lamp room's music is playing)
      if (s.kind === 'intro') this.startVerse(0, at);
      // (if he is already past this verse's landing, the next verse follows at once, no break)
      else if (s.kind === 'verse' && !(this.secPassed > s.v + 1 && s.v + 1 < CLIMB.length && s.v + 1 !== 6)) this.startBreak(s.v, at);
      else if (s.kind === 'verse') this.startVerse(s.v + 1, at);
      else if (s.kind === 'interlude') this.startVerse(s.v, at);
      else if (this.secPassed > s.v && s.v + 1 < CLIMB.length) {
        // up on the landing: on to the next verse (the storm comes between the two parts)
        if (s.v + 1 === 6) this.startInterlude(6, at, INTERLUDE_STORM.line, INTERLUDE_STORM.booms);
        else this.startVerse(s.v + 1, at);
      } else if (this.secPassed > s.v && s.v + 1 >= CLIMB.length) this.startInterlude(CLIMB.length, at, INTERLUDE_TOP.line, []);
      else this.startBreak(s.v, at); // still climbing: the break goes round again
    }
  }

  private startVerse(v: number, at: number): void {
    const V = CLIMB[v];
    const R = this.song?.verses[v];
    this.seg = { kind: 'verse', v, start: at, end: at + (R ? R.beats : VERSE_BEATS) };
    let lines: ExpandedLine[];
    if (R) {
      // the words where he really sings them
      const mk = (ws: [number, string][]) => ({ beat: at + ws[0][0], text: ws.map((w) => w[1]).join(' '), at: ws.map((w) => w[0] - ws[0][0]) });
      lines = expandLyrics([mk(R.words.slice(0, R.line2)), mk(R.words.slice(R.line2))] as never);
    } else
      lines = expandLyrics([
        { beat: at, text: V.lines[0], length: LINE_BEATS },
        { beat: at + 8, text: V.lines[1], length: LINE_BEATS },
      ] as never);
    this.songLines.push(...lines);
    let n = 0;
    for (const l of lines)
      for (const w of l.words) {
        this.songWords.push({ beat: w.beat, end: w.end, shout: w.shout, n: n++ });
        const key = w.text.toLowerCase().replace(/[^a-z]/g, '');
        const ev = V.on[key];
        if (ev) this.songEvents.push({ beat: Math.round(w.beat * 2) / 2, kind: ev });
      }
    this.queueSegAudio();
  }

  private startBreak(v: number, at: number): void {
    this.seg = { kind: 'break', v, start: at, end: at + BREAK_BEATS };
    this.queueSegAudio();
    for (const [k, ev] of Object.entries(CLIMB[v].breakOn ?? {})) this.songEvents.push({ beat: at + Number(k), kind: ev });
  }

  private startInterlude(v: number, at: number, line: string, booms: number[]): void {
    const top = v >= CLIMB.length;
    const len = this.song ? (top ? this.song.dome.beats : this.song.storm.beats) : 8;
    this.seg = { kind: 'interlude', v, start: at, end: at + len };
    if (top && this.song) this.domeEnd = at + len;
    this.songLines.push(...expandLyrics([{ beat: at, text: line, length: 6 }] as never));
    for (const k of booms) this.songEvents.push({ beat: at + k, kind: 'boom' });
    this.queueSegAudio();
  }

  /** The audio of the part being planned: a sung verse or an interlude from the song, a break from
   *  the instrumental (each piece played at the speed that puts its beats on the game's). */
  private queueSegAudio(): void {
    const S = this.song;
    if (!S) return;
    const g = this.seg;
    let file = S.file;
    let P: SongPiece | null = null;
    let offset = 0;
    let beats = 0;
    if (g.kind === 'intro') P = S.intro;
    else if (g.kind === 'verse') P = S.verses[g.v];
    else if (g.kind === 'interlude') P = g.v >= CLIMB.length ? S.dome : S.storm;
    if (P) {
      offset = P.at;
      beats = g.kind === 'intro' ? g.end - g.start : P.beats;
    } else if (g.kind === 'break') {
      const V = S.verses[g.v];
      file = S.loopFile;
      offset = V.loopAt;
      beats = 8;
      P = { at: V.loopAt, dur: V.loopDur, beats: 8 };
    }
    if (!P) return;
    const spbFile = P.dur / P.beats;
    this.playPiece(file, this.t0 + g.start * this.spb, offset, beats * this.spb, spbFile / this.spb);
  }

  /** Play `dur` seconds of a file from `offset` at ctx time `when` (faded at both ends so the pieces
   *  join without a click; started late, it starts where it would be by now). */
  private playPiece(file: string, when: number, offset: number, dur: number, rate: number): void {
    const buf = this.songBufs.get(file);
    if (!buf || dur <= 0) return;
    const e = AudioEngine.get();
    const ctx = e.ctx;
    const late = ctx.currentTime - when;
    if (late > 0) {
      when += late;
      offset += late * rate;
      dur -= late;
      if (dur <= 0.02) return;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    const fade = 0.008;
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(1, when + fade);
    g.gain.setValueAtTime(1, when + dur);
    g.gain.linearRampToValueAtTime(0, when + dur + fade);
    src.connect(g);
    g.connect(e.music);
    src.start(when, Math.max(0, offset));
    src.stop(when + dur + fade + 0.01);
    const item = { src, g };
    this.playing.push(item);
    src.onended = () => {
      g.disconnect();
      this.playing = this.playing.filter((q) => q !== item);
    };
  }

  /** Each word's event is set up the moment it is planned (so it gets its warning beats). */
  private takeSongEvents(b: number): void {
    const tk = this.tick;
    const outside = tk.y < this.outBase;
    for (const e of this.songEvents) {
      const beat = e.beat;
      switch (e.kind) {
        case 'surge': this.surges.push(beat); break;
        case 'rise': this.surges.push(beat); this.surges.push(beat + 1); break;
        case 'fold': this.foldAt.push(beat); break;
        case 'thunder': this.thunderAt.push(beat); break;
        case 'boom': if (!outside) this.booms.push({ beat, judged: false }); break;
        case 'gust': if (outside) this.gusts.push({ beat, dir: Math.floor(beat / 8) % 2 ? 1 : -1 }); break;
        case 'fire': if (outside) this.balls.push({ y: tk.y - 50, dir: Math.floor(beat) % 2 ? 1 : -1, beat, judged: false }); break;
        case 'gulls': if (outside) this.gulls.push({ beat, x: tk.x, row: -999, judged: false }); break;
        case 'kraken': {
          const a = this.arms.find((q) => q.beat < 0 && tk.y < q.bottom - 4 && tk.y > q.top);
          if (a) {
            a.beat = beat;
            a.judged = false;
          }
          break;
        }
        case 'bell': this.thunderAt.push(beat); break;
      }
    }
    void b;
    this.songEvents = [];
  }

  private scheduleMusic(): void {
    const e = AudioEngine.get();
    // (a minor-key lament: D minor, A minor, B flat, A)
    const prog = this.inDome ? [50, 50, 55, 57, 50, 53, 55, 57] : [50, 50, 57, 57, 50, 50, 58, 57];
    while (this.t0 + this.schedBeat * this.spb < e.ctx.currentTime + 0.25) {
      const b = this.schedBeat++;
      const t = this.t0 + b * this.spb;
      if (this.song) {
        // (the real song is playing: only the foghorn's answers are added)
        for (const q of this.booms) if (q.beat >= b && q.beat < b + 1) S.tuba(e.music, this.t0 + q.beat * this.spb, 33, this.spb * 1.4, 0.9);
        continue;
      }
      const root = prog[Math.floor(b / 2) % prog.length];
      const minor = root === 50 || root === 55 || root === 57;
      const third = minor ? 3 : 4;
      const verse = this.seg.kind === 'verse' && b >= this.seg.start && b < this.seg.end;
      // the band: a slow tuba, the accordion (organ) on the off-beats, a tolling bell on the bar
      S.tuba(e.music, t, root - 12, this.spb * 0.6, b % 2 ? 0.4 : 0.55);
      for (const iv of [0, third, 7]) S.organ(e.music, t + this.spb / 3, root + 12 + iv, this.spb * 0.3, verse ? 0.07 : 0.09);
      for (const iv of [0, third, 7]) S.organ(e.music, t + (2 * this.spb) / 3, root + 12 + iv, this.spb * 0.3, verse ? 0.05 : 0.07);
      if (b % 4 === 0) S.ding(e.music, t, 74);
      // the break: a lonely clarinet line in place of his voice
      if (!verse && !this.inDome && b % 2 === 0) S.clarinet(e.music, t, root + 12 + (b % 4 === 0 ? 7 : third), this.spb * 1.6, 0.18);
      // his voice (placeholder): one note a word, on the melody
      for (const w of this.songWords) if (w.beat >= b && w.beat < b + 1) S.wahVoice(e.voice, this.t0 + w.beat * this.spb, MELODY[w.n % MELODY.length] - 12, Math.max(0.15, (w.end - w.beat) * this.spb), w.shout);
      // the foghorn's answer, and the storm's two booms
      for (const q of this.booms) if (q.beat >= b && q.beat < b + 1) S.tuba(e.music, this.t0 + q.beat * this.spb, 33, this.spb * 1.4, 0.9);
    }
    this.songWords = this.songWords.filter((w) => w.beat > this.schedBeat - 2);
  }

  // ───────────────────────── update ─────────────────────────

  update(time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 1 / 20);
    const t = time / 1000;
    const i = this.input2;
    i.update();
    if (i.consume('pause') !== null) {
      this.scene.start('Test');
      return;
    }
    const e = AudioEngine.get();
    const prev = this.beat;
    this.beat = (e.ctx.currentTime - e.outputLatency() - this.t0) / this.spb;
    const b = this.beat;
    this.planSong(b);
    this.takeSongEvents(b);
    this.scheduleMusic();
    // far down the tower the song is an echo; it comes clear as he climbs
    const hgt = this.inDome ? 1 : Phaser.Math.Clamp(-this.tick.y / -this.topY, 0, 1);
    e.setDark((1 - hgt) * 0.5);
    e.setEcho((1 - hgt) * 0.45);
    this.lyricsUI.setHidden(this.inDome || this.state !== 'play');
    this.lyricsUI.update(b, t);
    if (this.state !== 'play') {
      if (i.consume('confirm') !== null) {
        if (this.state === 'won') this.scene.restart();
        else this.respawn(true);
      }
      this.drawFx(t, dt);
      return;
    }
    const inside = this.tick.y > this.outBase;
    const jump = i.consume('jump');
    const parry = i.consume('parry') ?? i.consume('shoot');
    // lifts, trapdoors, shutters and sinking planks move before Tick does (he rides the lift)
    this.updateMovers(b, dt);
    this.tick.update(
      dt,
      { dir: this.onLadder ? 0 : (i.isDown('right') ? 1 : 0) - (i.isDown('left') ? 1 : 0), jumpPressed: jump !== null && !this.onLadder, jumpHeld: i.isDown('jump'), dashPressed: i.consume('dash') !== null, jumpMultiplier: jump !== null && this.onBeat(jump, 1) ? 1.22 : 1, dashBonusMs: 0 },
      { world: this.world, baseSpeed: 0, autoRun: false, minX: this.inDome ? 160 : inside ? TX0 + 20 : FX0 - 140, maxX: this.inDome ? 1120 : inside ? TX1 - 20 : FX1 + 160, allowFlip: true },
    );
    if (jump !== null) sfx('jump');
    this.updateRhythm(b, jump, i, dt);
    this.tick.draw(dt, t, b, 0);
    if (this.inDome) this.updateDome(b, prev, parry);
    else {
      this.updateClimb(b, prev);
      this.updateTide(b, prev, dt);
      this.updateHazards(b, prev, dt);
    }
    const cam = this.cameras.main;
    const want = this.inDome ? this.topY - 640 : Math.min(this.tick.y - 430, -560);
    cam.scrollY += (want - cam.scrollY) * Math.min(1, dt * 4);
    this.updateHud(inside);
    this.drawFx(t, dt);
  }

  private updateHud(inside: boolean): void {
    // as in the old cartoons' games: only what you need, small, in a corner
    const got = this.bottles.filter((q) => q.got).length;
    this.hud.setText(`HP ${3 - this.hits}${got ? `    ✉ ${got}` : ''}`);
    this.rain.setAlpha(!inside && !this.inDome ? 0.55 : 0);
    this.rain.tilePositionX -= 3;
    this.rain.tilePositionY -= 14;
    this.storm.setVisible(!inside || this.inDome);
    this.farSea.setVisible(!inside && !this.inDome);
    this.farSea.tilePositionX = this.beat * 7;
    this.farSea.setY(560 + Math.sin((this.beat / 4) * Math.PI) * 4);
  }

  /** Climbing: new heights, rest landings (checkpoints, the tide draws back), bottles, the dome. */
  private updateClimb(b: number, _prev: number): void {
    const tk = this.tick;
    const height = -tk.y / FH;
    if (height > this.best + 0.25) this.best = height;
    // climbing again after a fall counts too: any rise of 90 px since the lowest point
    if (tk.y > this.climbRef) this.climbRef = tk.y;
    if (tk.y < this.climbRef - 90) {
      this.climbRef = tk.y;
      this.lastClimb = b;
    }
    // the rest landing at the top of each verse's section: a checkpoint, the tide draws back, and
    // the song may go on to the next verse
    this.secTops.forEach((y, k) => {
      const name = `sec${k}`;
      if (k < this.secTops.length - 1 && !this.rested.has(name) && tk.onGround && tk.y <= y + 6) {
        this.rested.add(name);
        this.tideBase = Math.max(this.tideBase, tk.y + 420);
        this.checkpoint = { x: tk.x, y, name };
        this.say('A REST LANDING  ·  THE TIDE DRAWS BACK', 2);
        sfx('bell');
      }
      if (tk.onGround && tk.y <= y + 6) this.secPassed = Math.max(this.secPassed, k + 1);
    });
    for (const q of this.bottles) {
      if (!q.got && Math.abs(tk.x - q.x) < 40 && tk.y > q.y - 60 && tk.y < q.y + 50) {
        q.got = true;
        sfx('bell');
        this.say(`A LETTER: ${LETTERS[q.letter]}`, 4);
      }
    }
    if (tk.onGround && tk.y <= this.topY + 2) this.enterDome();
  }

  private updateMovers(b: number, _dt: number): void {
    const tk = this.tick;
    for (const m of this.movers) {
      const on = tk.onGround && Math.abs(tk.y - m.s.y) < 4 && tk.x > m.s.x - 6 && tk.x < m.s.x + m.s.w + 6 && m.s.active;
      if (m.kind === 'lift') {
        // up for two beats, a beat at the top, down for two, a beat at the bottom
        const c = ((b % 6) + 6) % 6;
        const f = c < 2 ? c / 2 : c < 3 ? 1 : c < 5 ? 1 - (c - 3) / 2 : 0;
        const ease = f * f * (3 - 2 * f);
        const y = m.y0 + (m.y1 - m.y0) * ease;
        const dy = y - m.s.y;
        m.s.y = y;
        if (on) tk.y += dy;
        m.img?.setY(y - 8);
      } else if (m.kind === 'light') {
        m.s.active = Math.floor(b / 2 + m.phase) % 2 === 0;
      } else if (m.kind === 'trap' || m.kind === 'shutter') {
        const open = Math.floor(b / 2 + m.phase) % 2 === 0;
        m.s.active = m.kind === 'shutter' ? open : !open;
        const shut = m.s.active;
        m.img?.setAlpha(shut ? 1 : 0.3);
      } else if (m.kind === 'flip') {
        // a plank on a hinge: up for two beats, folded down for two, the pairs taking turns (it
        // shivers the half beat before it folds); it swings, it does not blink
        const ph = b / 2 + m.phase;
        const folding = this.foldAt.some((fb) => b >= fb && b < fb + 1);
        const warn = this.foldAt.some((fb) => b >= fb - 1 && b < fb);
        const up = Math.floor(ph) % 2 === 0 && !folding;
        m.s.active = up;
        const into = folding ? Math.min(0.92, (b % 1) * 0.9) : warn && Math.floor(ph) % 2 === 0 ? 0.8 : ph % 1;
        const ang = up ? (into > 0.75 ? Math.sin(b * 60) * 0.06 : 0) : Math.min(1, into * 10) * 0.95 * (1 - Math.max(0, (into - 0.93) * 14));
        if (m.img) {
          m.img.setRotation(ang * (m.s.x > 640 ? -1 : 1));
          if (!up && into < 0.05 && !(m as Mover & { clacked?: boolean }).clacked) {
            (m as Mover & { clacked?: boolean }).clacked = true;
            this.puff('fxDust', m.s.x + m.s.w / 2, m.s.y + 6, 50, 0.35, { vy: 30, grow: 0.6 });
          }
          if (up) (m as Mover & { clacked?: boolean }).clacked = false;
        }
      } else if (m.kind === 'sink') {
        if (on && m.sinkAt < 0) m.sinkAt = b;
        if (m.sinkAt >= 0 && b > m.sinkAt + 1 && m.s.active) {
          m.s.active = false;
          m.back = b + 4;
          sfx('hop');
        }
        if (!m.s.active && b > m.back) {
          m.s.active = true;
          m.sinkAt = -1;
        }
        const drop = m.s.active ? (m.sinkAt >= 0 ? Math.sin(b * 40) * 2 : 0) : Math.min(80, (b - (m.back - 4)) * 120);
        m.img?.setY(m.y0 + 26 + drop).setAlpha(m.s.active ? 1 : Math.max(0, 1 - drop / 80));
      }
    }
  }

  /** The tide breathes with the music: up on each bar, back a little after, harder when
   *  announced, faster when he stops climbing, never far below him. */
  private updateTide(b: number, prev: number, dt: number): void {
    if (b < 4) return;
    // (its surges come on the words of the song: "tide", "drag", "rising, rising", "tomb")
    for (const sb of this.surges) if (prev < sb - 1.5 && b >= sb - 1.5) this.say('MIND THE TIDE!', 1.4);
    const waiting = b - this.lastClimb > 8;
    if (Math.floor(prev) !== Math.floor(b)) {
      if (Math.floor(b) % 2 === 0) this.tideBase -= waiting ? 60 : 34;
      if (this.surges.some((sb) => Math.abs(Math.floor(b) - sb) < 0.5)) {
        this.tideBase -= 80;
        this.surgeKick = 1;
        sfx('dash');
        this.cameras.main.shake(150, 0.004);
      }
    }
    this.surges = this.surges.filter((sb) => sb > b - 2);
    this.tideBase = Math.min(this.tideBase, this.tick.y + 560);
    const swell = Math.sin((b % 2) * Math.PI) * 10;
    this.tide += (this.tideBase - swell - this.tide) * Math.min(1, dt * 3);
    if (this.tick.y - 40 > this.tide) this.lose('THE TIDE GOT YOU');
  }

  private touches(x: number, y: number, rx: number, ry: number): boolean {
    const tk = this.tick;
    return Math.abs(tk.x - x) < rx + 18 && y > tk.y - 100 - ry && y < tk.y + ry;
  }

  private floorOf(y: number): number {
    return Math.floor(-y / FH);
  }

  private updateHazards(b: number, prev: number, dt: number): void {
    const newBeat = Math.floor(prev) !== Math.floor(b);
    const tk = this.tick;
    const here = this.floorOf(tk.y - 1);
    // crabs: a hop of 50 px on each beat, turning at the ends of their landing
    for (const c of this.crabs) {
      if (newBeat) {
        if (c.hop >= 0) c.x += c.dir * 50;
        if (c.x + c.dir * 50 > c.hi || c.x + c.dir * 50 < c.lo) c.dir = -c.dir;
        c.hop = b;
      }
      if (this.touches(this.crabX(c, b), c.y - 16, 22, 16)) this.hurt();
    }
    // the kraken's arm: when Tick comes in, two beats of warning, then it sweeps through on the
    // beat; it comes again every 12 beats while he stays (no waiting it out)
    for (const a of this.arms) {
      const inBand = tk.y < a.bottom - 4 && tk.y > a.top;
      if (a.beat < 0 && inBand && b > a.rearm) {
        a.beat = Math.ceil(b) + 2;
        a.judged = false;
        sfx('boing');
      }
      if (a.beat > 0 && !a.judged && b >= a.beat) {
        a.judged = true;
        sfx('crash');
        this.cameras.main.shake(180, 0.005);
        this.puff('fxSplash', a.side < 0 ? a.x0 + 40 : a.x1 - 40, a.y + 30, 130, 0.5, { grow: 0.5 });
        if (tk.y > a.y - 35 && tk.y - 90 < a.y + 35 && tk.x > a.x0 && tk.x < a.x1) this.hurt();
      }
      if (a.beat > 0 && a.judged && b > a.beat + 1.5) {
        a.rearm = b + 10;
        a.beat = -1;
      }
    }
    // barrels: one every 4 beats rolls along the floor from the hole above (a beat to see it fall)
    for (const L of this.barrelLanes) {
      if (here !== L.floor) continue;
      if (L.next < 0) L.next = Math.ceil(b) + 2;
      if (b >= L.next - 2 && L.next > 0) {
        this.barrels.push({ y: L.y, x0: L.dir > 0 ? L.x0 : L.x1, x1: L.dir > 0 ? L.x1 : L.x0, dir: L.dir, beat: L.next, judged: false });
        L.next += 4;
      }
    }
    this.barrels = this.barrels.filter((q) => b < q.beat + 4.2);
    for (const q of this.barrels) {
      const x = this.barrelX(q, b);
      if (b >= q.beat && this.touches(x, q.y - 26, 24, 20)) this.hurt();
    }
    // calendar pages: every 2 beats one flies across the floor, low or high (a beat of flutter first)
    for (const L of this.pageLanes) {
      if (here !== L.floor) continue;
      if (L.next < 0) L.next = Math.ceil(b) + 2;
      if (b >= L.next - 2 && L.next > 0) {
        const k = Math.round(L.next / 2) % 2;
        this.pages.push({ y: L.ys[k], dir: k ? 1 : -1, beat: L.next, x0: TX0, x1: TX1, judged: false });
        L.next += 2;
      }
    }
    this.pages = this.pages.filter((p) => b < p.beat + 1.6);
    for (const p of this.pages) if (b >= p.beat && this.touches(this.pageX(p, b), p.y, 22, 10)) this.hurt();
    // jellyfish: bob up and down a floor's third on the beat
    for (const j of this.jellies) if (this.touches(j.x, this.jellyY(j, b), 26, 26)) this.hurt();
    // burning oil: a drop every 2 beats on the floors under the lamp, where Tick is (its shadow a beat first)
    for (const f of this.oilFloors) {
      if (here !== f || !newBeat || Math.floor(b) % 2) continue;
      this.drops.push({ x: tk.x, y0: this.floorTop(f) + 10, y1: this.floorTop(f) + FH, beat: Math.floor(b) + 2, judged: false });
    }
    for (const d of this.drops) {
      if (!d.judged && b >= d.beat) {
        d.judged = true;
        if (Math.abs(tk.x - d.x) < 34 && tk.y > d.y1 - 120) this.hurt();
      }
    }
    this.drops = this.drops.filter((d) => b < d.beat + 0.6);
    // the leviathan's eye: every 4 beats it looks where Tick is (locked a beat and a half before)
    // and its gaze strikes that column of the floor on the beat
    for (const E of this.eyeFloors) {
      if (here !== E.floor) continue;
      if (E.next < 0) E.next = Math.ceil(b) + 3;
      if (b >= E.next - 3 && !this.gazes.some((g) => g.beat === E.next)) this.gazes.push({ floor: E.floor, side: E.side, x: tk.x, beat: E.next, judged: false });
      if (b >= E.next) E.next += 4;
    }
    for (const g of this.gazes) {
      if (b < g.beat - 1.5) g.x = tk.x;
      if (!g.judged && b >= g.beat) {
        g.judged = true;
        sfx('punch');
        if (Math.abs(tk.x - g.x) < 60 && this.floorOf(tk.y - 1) === g.floor) this.hurt();
      }
    }
    this.gazes = this.gazes.filter((g) => b < g.beat + 0.8);
    // the sirens: their song pulls Tick towards their window, eight beats of every sixteen
    for (const s of this.sirenFloors) {
      if (here !== s.floor) continue;
      if (Math.floor(b / 8) % 2 === 0) {
        const nx = tk.x + s.side * 90 * dt;
        if (this.world.solids.every((q) => !q.active || q.oneWay || nx < q.x || nx > q.x + q.w || tk.y <= q.y || tk.y - 100 >= q.y + q.h)) tk.x = Phaser.Math.Clamp(nx, TX0 + 20, TX1 - 20);
      }
    }
    // outside: gulls dive on the beat where Tick was a beat and a half before
    for (const g of this.gulls) {
      const gy = this.outBase - g.row * ROW_H;
      if (g.beat < 0 && tk.y < gy + 150 && tk.y > gy - 250) {
        g.beat = Math.ceil(b) + 2;
        g.x = tk.x;
      }
      if (g.beat > 0 && b < g.beat - 1.5) g.x = tk.x;
      if (g.beat > 0 && !g.judged && b >= g.beat) {
        g.judged = true;
        sfx('pop');
        if (Math.abs(tk.x - g.x) < 46) this.hurt();
      }
    }
    // the wind pushes
    const gu = this.gust(b);
    if (gu.push) {
      tk.x = Phaser.Math.Clamp(tk.x + gu.dir * 110 * dt, FX0 - 140, FX1 + 140);
      if (!this.gustSaid) {
        this.gustSaid = true;
        this.say('THE WIND!', 1.4);
      }
    }
    // the ghost ship: a flash out at sea, then a cannonball across Tick's height on the beat
    for (const r of this.shipRows) {
      const ry = this.outBase - r * ROW_H;
      if (tk.y < ry + 60 && tk.y > ry - 200 && !this.balls.some((q) => (q as Ball & { row?: number }).row === r)) {
        const ball = { y: tk.y - 50, dir: r % 2 ? 1 : -1, beat: Math.ceil(b) + 2, judged: false, row: r } as Ball & { row: number };
        this.balls.push(ball);
        this.say('A SHIP!... no. Not hers.', 1.6);
      }
    }
    for (const q of this.balls) {
      if (b < q.beat - 1.2) q.y = tk.y - 50;
      // the crash on the beat; the hit where the ball really is (it crosses the middle on the beat)
      if (!q.judged && b >= q.beat) {
        q.judged = true;
        sfx('bigCrash');
        this.cameras.main.shake(200, 0.006);
      }
      const qq = q as Ball & { hit?: boolean };
      if (!qq.hit && b >= q.beat - 0.3 && b < q.beat + 0.3 && Math.abs(this.ballX(q, b) - tk.x) < 40 && Math.abs(tk.y - 50 - q.y) < 46) {
        qq.hit = true;
        this.hurt();
      }
    }
  }

  private crabX(c: Crab, b: number): number {
    if (c.hop < 0) return c.x;
    return c.x + c.dir * 50 * Phaser.Math.Clamp((b - c.hop) / 0.35, 0, 1);
  }

  /** The cannonball's x while it crosses (from one side to the other, the middle on its beat). */
  private ballX(q: Ball, b: number): number {
    const sx = q.dir > 0 ? -40 : 1320;
    return sx + q.dir * 1360 * ((b - q.beat + 0.3) / 0.6);
  }

  private barrelX(q: Barrel, b: number): number {
    return q.x0 + (q.x1 - q.x0) * Phaser.Math.Clamp((b - q.beat) / 4, 0, 1);
  }

  private pageX(p: Page, b: number): number {
    const f = Phaser.Math.Clamp((b - p.beat) / 1.5, 0, 1);
    return p.dir > 0 ? p.x0 + (p.x1 - p.x0) * f : p.x1 - (p.x1 - p.x0) * f;
  }

  private jellyY(j: Jelly, b: number): number {
    return j.y + Math.sin((b / 2 + j.phase) * Math.PI) * FH * 0.28;
  }

  // ───────────────────────── the dome ─────────────────────────

  private enterDome(): void {
    if (this.inDome) return;
    this.inDome = true;
    this.lamp = 0;
    this.songLines.length = 0; // (the climb's verses are over)
    if (this.song && this.domeEnd < 0) {
      // (he got up here before the song did: the lamp room's music starts on the next beat)
      const ctx = AudioEngine.get().ctx;
      for (const p of this.playing) {
        p.g.gain.cancelScheduledValues(ctx.currentTime);
        p.g.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      }
      const at = Math.ceil(this.beat);
      this.seg = { kind: 'interlude', v: CLIMB.length, start: at, end: at + this.song.dome.beats };
      this.domeEnd = this.seg.end;
      this.queueSegAudio();
    }
    this.beams = [];
    this.lobs = [];
    this.horns = [];
    // he is asleep in his rocking chair in the corner, rocking to the song; two bars later he wakes,
    // and then he is up
    this.introEnd = Math.ceil(this.beat / 2) * 2 + 8;
    this.keeperX = 1000;
    this.nextBeam = this.introEnd + 4;
    this.nextAttack = this.introEnd + 8;
    this.time.delayedCall(Math.round(this.spb * 5 * 1000), () => this.say('"...Who\'s there? Who climbed my stairs?"', 2.4));
    this.checkpoint = { x: 640, y: this.topY, name: 'the dome' };
    this.attackN = 0;
    this.lastPhase = 0;
    this.charges = [];
    this.hits = 0;
    this.tideBase = this.tide = this.topY + 2000;
    this.say('THE LAMP ROOM\nC on the beat: send his light back into the lamp!', 3.5);
    this.tweens.add({ targets: [this.domeRoom, ...this.domeWalks], alpha: 1, duration: 450 });
    sfx('bell');
  }

  /** What he does next, by stage of the fight (each list loops). */
  private attackKind(): 'lob' | 'horn' | 'barrel' | 'stomp' | 'charge' {
    const phase = this.lamp < 0.34 ? 0 : this.lamp < 0.67 ? 1 : 2;
    const seq = ([['lob', 'horn', 'lob', 'stomp'], ['lob', 'stomp', 'horn', 'charge', 'lob', 'barrel'], ['stomp', 'lob', 'charge', 'horn', 'barrel', 'lob', 'charge', 'stomp', 'lob']] as const)[phase];
    return seq[this.attackN % seq.length];
  }

  private lensPos(): { x: number; y: number } {
    return { x: 640, y: this.topY - 300 };
  }

  /** A drawn effect that lives for a moment (dust, smoke, flashes, splashes): drawn in drawFx. */
  private puff(key: string, x: number, y: number, w: number, life: number, o: { vx?: number; vy?: number; grow?: number; spin?: number; rot?: number; flip?: boolean; depth?: number; alpha?: number } = {}): void {
    this.fxp.push({ key, x, y, w, life, t: 0, vx: o.vx ?? 0, vy: o.vy ?? 0, grow: o.grow ?? 0.6, spin: o.spin ?? 0, rot: o.rot ?? 0, flip: !!o.flip, depth: o.depth ?? 49, alpha: o.alpha ?? 1 });
  }

  private updateDome(b: number, prev: number, parry: number | null): void {
    const tk = this.tick;
    if (b < this.introEnd) return; // (he is still in his chair)
    if (prev < this.introEnd) {
      // up he springs: the chair goes flying
      sfx('bigCrash');
      this.cameras.main.shake(260, 0.008);
      this.puff('fxSmoke', 1060, this.topY - 120, 200, 0.7, { grow: 0.8 });
      this.puff('fxFlash', 1000, this.topY - 200, 160, 0.3, { grow: 1, spin: 3 });
      const ch = this.add.image(1080, this.topY, 'lh:pChair').setOrigin(0.5, 1).setDepth(46).setScale(180 / 237);
      this.tweens.add({ targets: ch, x: 1240, y: this.topY - 60, angle: 160, alpha: 0, duration: 700, ease: 'Quad.easeOut', onComplete: () => ch.destroy() });
    }
    const phase = this.lamp < 0.34 ? 0 : this.lamp < 0.67 ? 1 : 2;
    const every = [2, 4 / 3, 1][phase];
    if (phase !== this.domePhase) {
      // a new stage starts its beams on a whole beat
      this.domePhase = phase;
      this.nextBeam = Math.ceil(this.nextBeam);
    }
    // the beams: from the lens to where Tick stands, two beats on the way; C on its beat sends it back
    if (b >= this.nextBeam - 2) {
      const L = this.lensPos();
      this.beams.push({ from: L, to: { x: tk.x, y: tk.y - 50 }, launch: this.nextBeam - 2, arrive: this.nextBeam, state: 'fly', backAt: 0 });
      this.nextBeam += every;
    }
    const w = Game.diff.hitWindowMs;
    const okMs = Math.max(w.good * 1.15, 105);
    if (parry !== null && parry >= this.parryFree) {
      const e = AudioEngine.get();
      const pb = (parry - e.outputLatency() - Game.audioOffsetMs / 1000 - Game.inputOffsetMs / 1000 - this.t0) / this.spb;
      const cand = this.beams
        .filter((q) => q.state === 'fly' && Math.abs(pb - q.arrive) * this.spb * 1000 <= okMs && Math.hypot(q.to.x - tk.x, q.to.y - (tk.y - 50)) < 200)
        .sort((a, c) => Math.abs(pb - a.arrive) - Math.abs(pb - c.arrive))[0];
      if (cand) {
        const off = Math.abs(pb - cand.arrive) * this.spb * 1000;
        cand.state = 'back';
        this.puff('fxFlash', tk.x + this.tick.facing * 30, tk.y - 60, 110, 0.25, { grow: 0.8, spin: 3 });
        this.puff('fxBurst', tk.x, tk.y - 55, 80, 0.3, { grow: 1.4, alpha: 0.8 });
        cand.backAt = b;
        const gain = off <= w.perfect * 1.3 ? 0.008 : off <= Math.max(w.good * 0.9, 80) ? 0.006 : 0.0035;
        this.lamp = Math.min(1, this.lamp + gain);
        sfx('jumpBeat');
        this.tick.accent();
        this.parryFree = parry + 0.1;
      } else this.parryFree = parry + 0.25;
    }
    for (const q of this.beams) {
      // (where Tick was on its beat is what counts, not where he has got to since)
      if (q.state === 'fly' && q.missD === undefined && b >= q.arrive) q.missD = Math.hypot(q.to.x - tk.x, q.to.y - (tk.y - 50));
      if (q.state === 'fly' && b > q.arrive + okMs / 1000 / this.spb) {
        q.state = 'gone';
        this.puff('fxFlash', q.to.x, q.to.y, 120, 0.3, { grow: 1, spin: 4 });
        if ((q.missD ?? 999) < 150) this.hurt();
      }
      if (q.state === 'back' && b > q.backAt + 1) {
        q.state = 'gone';
        // it lands in the lamp: a flash in the lens, and it stings him
        const L = this.lensPos();
        this.puff('fxBurst', L.x, L.y, 150, 0.35, { grow: 1.2, depth: 3.2, alpha: 0.9 });
        this.keeperHurtAt = b;
      }
    }
    this.beams = this.beams.filter((q) => q.state !== 'gone');
    // his attacks, more often as the lamp fills: the lantern lobbed where Tick stands, the
    // foghorn's ring along the floor (be in the air), a barrel across
    // a new stage: he staggers, cries out, and gives Tick four beats
    if (phase > this.lastPhase) {
      this.lastPhase = phase;
      this.keeperStagger = b;
      this.nextAttack = Math.max(this.nextAttack, Math.ceil(b) + 6);
      for (const h of this.horns) if (h.beat > b) h.beat += 2;
      for (const c of this.charges) if (c.start > b) c.start += 2;
      this.lobs = this.lobs.filter((l) => l.launch < b);
      this.say(['', '"No... not the light! Not after all these years!"', '"Stop it, lad! I can\'t bear to see it lit!"'][phase], 2.6);
      this.cameras.main.shake(300, 0.008);
    }
    if (b >= this.nextAttack) {
      const kind = this.attackKind();
      const kx = this.keeperX;
      if (kind === 'lob') this.lobs.push({ from: { x: kx + this.keeperFace * 140, y: this.topY - 300 }, to: { x: tk.x, y: tk.y }, launch: this.nextAttack, arrive: this.nextAttack + 2, judged: false });
      else if (kind === 'horn') {
        this.horns.push({ beat: this.nextAttack + 2, judged: false, kind: 'horn' });
        this.say('BOOOM!', 1);
      } else if (kind === 'stomp') this.horns.push({ beat: this.nextAttack + 2, judged: false, kind: 'stomp', x: kx });
      else if (kind === 'charge') this.charges.push({ start: this.nextAttack + 2, from: kx, to: kx < 640 ? 1060 : 220 });
      else this.barrels.push({ y: this.topY, x0: kx < 640 ? 160 : 1120, x1: kx < 640 ? 1120 : 160, dir: kx < 640 ? 1 : -1, beat: this.nextAttack + 1, judged: false });
      this.attackN++;
      this.nextAttack += kind === 'charge' ? 5 : [6, 5, 3][phase];
    }
    // the charge: two beats of pawing the boards, then he runs the room in a beat and a half
    for (const c of this.charges) {
      const f = (b - c.start) / 2;
      if (f >= 0 && f <= 1 && Math.abs(tk.x - this.keeperX) < 95 && tk.y > this.topY - 120) this.hurt();
    }
    this.charges = this.charges.filter((c) => b < c.start + 3);
    for (const l of this.lobs) {
      if (b < l.arrive - 0.5) l.to = { x: tk.x, y: tk.y };
      if (!l.judged && b >= l.arrive) {
        l.judged = true;
        sfx('crash');
        this.puff('fxFlash', l.to.x, l.to.y - 30, 130, 0.25, { grow: 1, spin: 2 });
        this.puff('fxSmoke', l.to.x, l.to.y - 60, 90, 0.9, { vy: -60, grow: 0.9, alpha: 0.85 });
        for (const d of [-1, 1]) this.puff('fxDust', l.to.x + d * 40, l.to.y - 20, 60, 0.5, { vx: d * 120, grow: 0.8 });
        if (Math.abs(tk.x - l.to.x) < 70 && tk.y > l.to.y - 80) this.hurt();
      }
    }
    this.lobs = this.lobs.filter((l) => b < l.arrive + 0.6);
    for (const h of this.horns) {
      if (!h.judged && b >= h.beat) {
        h.judged = true;
        sfx(h.kind === 'stomp' ? 'bigCrash' : 'whistle');
        this.cameras.main.shake(h.kind === 'stomp' ? 380 : 220, h.kind === 'stomp' ? 0.012 : 0.006);
        if (h.kind === 'stomp') for (const w of this.domeWalks) this.tweens.add({ targets: w, angle: { from: -4, to: 0 }, duration: 500, ease: 'Elastic.easeOut' });
        // the blast lifts the dust off the boards, running out from him both ways
        for (let n = 0; n < 7; n++) {
          for (const dir of [-1, 1]) {
            const x = this.keeperX + dir * (60 + n * 150 + ((n * 37) % 40));
            if (x < 150 || x > 1130) continue;
            this.time.delayedCall(n * 45, () => this.puff(n % 2 ? 'fxPuff' : 'fxDust', x, this.topY - 10 - (n % 3) * 8, 42 + ((n * 23) % 30), 0.45 + (n % 3) * 0.1, { vy: -50 - (n % 2) * 30, vx: dir * 70, grow: 0.9, flip: dir < 0, rot: (n % 3) * 0.3 }));
          }
        }
        // (the catwalks are above it all)
        if (tk.onGround && tk.y > this.topY - 30) this.hurt();
      }
    }
    this.horns = this.horns.filter((h) => b < h.beat + 0.8);
    this.barrels = this.barrels.filter((q) => b < q.beat + 4.2);
    for (const q of this.barrels) if (b >= q.beat && this.touches(this.barrelX(q, b), q.y - 26, 24, 20)) this.hurt();
    // he walks from one side of the light to the other every 8 beats
    const ch = this.charges.find((c) => b >= c.start - 2 && b < c.start + 3);
    if (ch) {
      const f = Phaser.Math.Clamp((b - ch.start) / 2, 0, 1);
      this.keeperX = b < ch.start ? ch.from - Math.sign(ch.to - ch.from) * Math.min(1, (b - ch.start + 2)) * 30 : ch.from + (ch.to - ch.from) * (f * f * (3 - 2 * f));
      this.keeperFace = Math.sign(ch.to - ch.from);
      if (b >= ch.start && b < ch.start + 2 && Math.random() < 0.5) this.puff('fxDust', this.keeperX - this.keeperFace * 60, this.topY - 10, 60, 0.4, { vx: -this.keeperFace * 80, vy: -40, grow: 0.8 });
    } else {
      const want = Math.floor(b / 8) % 2 ? 380 : 900;
      this.keeperX += (want - this.keeperX) * 0.03;
    }
    if (Math.floor(prev / 32) !== Math.floor(b / 32)) this.say(['"I should have gone aboard..."', '"Too old now, lad... too afraid."', '"Who kept the light for me?"'][phase], 2.2);
    if (this.lamp >= 1) this.win();
  }

  // ───────────────────────── hits, tries, the end ─────────────────────────

  private hurt(): void {
    if (this.tick.invulnerable > 0 || this.state !== 'play') return;
    this.hits++;
    this.tick.invulnerable = 1400;
    sfx('hit');
    this.cameras.main.shake(180, 0.008);
    if (this.hits >= 3) this.lose('KNOCKED DOWN');
  }

  private lose(why: string): void {
    if (this.state !== 'play') return;
    this.state = 'dead';
    this.tries++;
    sfx('death');
    this.card.setText(`${why}\n\nENTER  from ${this.checkpoint.name}   ·   Esc  back`);
  }

  /** Back to the last rest landing (or the dome): hits restored, the tide well below. */
  private respawn(after: boolean): void {
    const c = this.checkpoint;
    this.tick.x = c.x;
    this.tick.y = c.y;
    this.tick.vx = 0;
    this.tick.vy = 0;
    this.tick.invulnerable = after ? 1400 : 0;
    this.hits = 0;
    this.state = 'play';
    this.card.setText('');
    this.tideBase = this.tide = c.y + 460;
    this.lastClimb = this.beat;
    this.climbRef = c.y;
    this.best = -c.y / FH;
    this.barrels = [];
    this.pages = [];
    this.drops = [];
    this.gazes = [];
    for (const a of this.arms) {
      a.beat = -1;
      a.rearm = this.beat + 2;
    }
    if (this.inDome) {
      this.lamp = Math.max(0, Math.floor(this.lamp * 3) / 3 - 1 / 3); // a stage of the fight lost
      this.beams = [];
      this.lobs = [];
      this.horns = [];
      this.charges = [];
      this.lastPhase = this.lamp < 0.34 ? 0 : this.lamp < 0.67 ? 1 : 2;
      this.nextBeam = Math.ceil(this.beat) + 3;
      this.nextAttack = Math.ceil(this.beat) + 8;
    }
    this.cameras.main.scrollY = Math.min(c.y - 430, -560);
  }

  private win(): void {
    if (this.state !== 'play') return;
    this.state = 'won';
    this.wonAt = this.beat;
    if (this.song) {
      // the song's own ending: "They're a sail... she's answering. I'm coming, love."
      const ctx = AudioEngine.get().ctx;
      for (const p of this.playing) {
        p.g.gain.cancelScheduledValues(ctx.currentTime);
        p.g.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      }
      const buf = this.songBufs.get(this.song.file);
      if (buf) this.playPiece(this.song.file, ctx.currentTime + 0.3, this.song.outro.at, buf.duration - this.song.outro.at, 1);
      this.domeEnd = Infinity;
    } else sfx('victory');
    this.say('"There... a sail. She\'s answering."', 3);
    // the card waits two bars: first the light goes out across the sea and a sail answers it
    const got = this.bottles.filter((q) => q.got);
    const letter = got.length ? `\n\n${got.length} of ${this.bottles.length} letters found\n${LETTERS[got[got.length - 1].letter]}` : '';
    this.wonCard = `LIGHT IT UP!\n\n"I'm coming, love. I'm coming down."${letter}\n\nENTER  climb again   ·   Esc  back`;
    this.beams = [];
    this.lobs = [];
    this.horns = [];
    this.charges = [];
    this.barrels = [];
  }

  /** Was this press (audio-clock time) on a beat? `loose` widens the window. */
  private onBeat(at: number, loose: number): boolean {
    const e = AudioEngine.get();
    const pb = (at - e.outputLatency() - Game.audioOffsetMs / 1000 - Game.inputOffsetMs / 1000 - this.t0) / this.spb;
    return Math.abs(pb - Math.round(pb)) * this.spb * 1000 <= Math.max(Game.diff.hitWindowMs.good, 110) * loose;
  }

  /** The music in the hands: a jump on the beat goes higher, ladders are climbed a rung a beat,
   *  bells ring when landed on on the beat, and the foghorn's answer shakes the tower. */
  private updateRhythm(b: number, jump: number | null, i: Input, dt: number): void {
    const tk = this.tick;
    if (jump !== null && !this.onLadder && this.onBeat(jump, 1)) {
      sfx('jumpBeat');
      tk.accent();
      this.puff('fxFlash', tk.x, tk.y - 6, 54, 0.22, { grow: 0.9, spin: 3 });
    }
    // ladders: ↑ by one to get on; each ↑ on the beat climbs two rungs, off the beat he slips one
    let up = i.consume('up');
    const RUNG = 46;
    const near = this.ladders.find((q) => Math.abs(tk.x - q.x) < 40 && tk.y <= q.y0 + 6 && tk.y > q.y1 + 8);
    if (near && !this.ladderTipped) {
      this.ladderTipped = true;
      this.say('A LADDER: hold UP to climb, a rung a beat\ntap UP on the beat to climb twice as fast', 4);
    }
    if (!this.onLadder && (up !== null || (near && i.isDown('up')))) {
      if (near) {
        this.onLadder = near;
        this.ladderY = tk.y;
        this.ladderBeat = Math.floor(b);
      }
    }
    // held: a rung on every beat by itself (a tap on the beat climbs two)
    if (this.onLadder && up === null && i.isDown('up') && Math.floor(b) !== this.ladderBeat && (b % 1) < 0.25) {
      this.ladderBeat = Math.floor(b);
      this.ladderY -= RUNG;
      sfx('hop');
      up = null;
    }
    if (this.onLadder) {
      const L = this.onLadder;
      if (up !== null) {
        if (this.onBeat(up, 1.2)) {
          this.ladderBeat = Math.floor(b + 0.5);
          this.ladderY -= RUNG * 2;
          sfx('hop');
          tk.accent();
        } else {
          this.ladderY = Math.min(L.y0, this.ladderY + RUNG);
          sfx('stamp');
        }
      }
      if (jump !== null) {
        // jumping off sideways
        this.onLadder = null;
        tk.vy = -620;
      } else if (this.ladderY <= L.y1 + 2) {
        // over the top onto the landing
        this.onLadder = null;
        tk.y = L.y1;
        tk.vy = 0;
      } else {
        tk.x = L.x;
        tk.y = this.ladderY;
        tk.vy = 0;
      }
    }
    // bells: land on one on the beat and it rings his tune and throws you high
    const standing = tk.onGround ? this.bells.find((q) => Math.abs(tk.y - q.y) < 5 && Math.abs(tk.x - q.x) < 42) : undefined;
    if (standing && !this.bellGround) {
      const e = AudioEngine.get();
      if (Math.abs(b - Math.round(b)) * this.spb * 1000 <= 150) {
        standing.rang = b;
        S.ding(e.music, e.ctx.currentTime + 0.01, standing.note + 12);
        S.ding(e.music, e.ctx.currentTime + 0.01, standing.note);
        tk.vy = -1080;
        tk.y -= 3;
        this.puff('fxNotes', standing.x, standing.y - 60, 50, 0.6, { vy: -80, grow: 0.4 });
      } else {
        standing.rang = b - 0.6;
        sfx('stamp');
      }
    }
    this.bellGround = !!standing;
    // the foghorn answers him: on its beat the whole tower shakes (be in the air)
    for (const q of this.booms) {
      if (!q.judged && b >= q.beat) {
        q.judged = true;
        sfx('bigCrash');
        this.cameras.main.shake(320, 0.011);
        for (let n = 0; n < 6; n++) this.puff('fxDust', TX0 + 80 + n * 150, tk.y - 10 - (n % 2) * 8, 60, 0.6, { vy: -40, grow: 0.9 });
        if (tk.onGround && !this.onLadder) this.hurt();
      }
    }
    this.booms = this.booms.filter((q) => b < q.beat + 1);
    void dt;
  }

  /** The audio clock now (the autopilot times its presses with it). */
  nowCtx(): number {
    return AudioEngine.get().ctx.currentTime;
  }

  private say(text: string, secs: number): void {
    this.banner.setText(text).setAlpha(1);
    this.sayT = secs;
  }

  // ───────────────────────── drawing ─────────────────────────

  private drawFx(t: number, dt: number): void {
    const g = this.fx;
    g.clear();
    this.beginSprites();
    const b = this.beat;
    this.sayT -= dt;
    this.banner.setAlpha(Phaser.Math.Clamp(this.sayT * 2, 0, 1));
    this.cardShade.setAlpha(this.card.text ? Math.min(0.85, this.cardShade.alpha + dt * 3) : 0);
    // the lamp lit: a great burst of light turning behind the title
    if (this.state === 'won' && this.wonCard && this.beat - this.wonAt >= 8) {
      this.card.setText(this.wonCard);
      this.wonCard = '';
    }
    if (this.state === 'won' && this.card.text) this.spr('fxSun', 640, 250, 560 + Math.sin(t * 3) * 20, { rot: t * 0.4, alpha: 0.5, depth: 119.5, fixed: true });
    this.bannerShade.setAlpha(this.banner.alpha * 0.9).setDisplaySize(this.banner.width + 320, this.banner.height + 120);
    // bottles with their letters
    for (const q of this.bottles) {
      if (q.got) continue;
      const by = q.y - 6 + Math.sin(t * 3) * 3;
      this.spr('glow', q.x, by - 14, 90, { alpha: 0.55 + Math.sin(t * 4) * 0.15, add: true });
      this.spr('bottle', q.x, by + 2, 24, { oy: 1, rot: Math.sin(t * 2) * 0.12 });
    }
    // crabs: round, claws up, a hop on each beat
    for (const c of this.crabs) {
      const f = c.hop < 0 ? 1 : Phaser.Math.Clamp((b - c.hop) / 0.35, 0, 1);
      const x = this.crabX(c, b);
      const y = c.y - Math.sin(f * Math.PI) * 18;
      // drawn: walking on the ground, legs tucked mid-hop; a squash as it lands
      const land = f >= 1 ? 1 : 1 - Math.sin(f * Math.PI) * 0.06;
      this.spr(f < 1 ? 'crabHop' : 'crab', x, y + 2, 78, { oy: 1, sx: f >= 1 ? 1 + (1 - Math.min(1, (b - c.hop - 0.35) * 4)) * 0.08 : land });
    }
    // the kraken's arm: bubbles and a dotted line for two beats, then a huge tentacle across
    for (const a of this.arms) {
      if (a.beat < 0) continue;
      const d = b - a.beat;
      const x0 = a.side < 0 ? a.x0 : a.x1;
      if (d < 0 && d > -2.2) {
        // the warning: bubbles boiling up at its window, faster as it comes, and the wall shaking
        for (let n = 0; n < 4; n++) {
          const k2 = ((t * (1.2 + (2.2 + d) * 0.6) + n * 0.25) % 1);
          this.spr('fxBubbles', x0 - a.side * (30 + n * 26), a.y + 40 - k2 * 140, 40 + n * 6, { alpha: 1 - k2, rot: n });
        }
        this.spr('fxSplash2', x0 - a.side * 40, a.y + 40, 90 + Math.sin(t * 30) * 8, { oy: 1, alpha: 0.4 + (2.2 + d) * 0.25 });
      }
      if (d >= -0.15 && d < 1.2) {
        const reach = Phaser.Math.Clamp((d + 0.15) / 0.3, 0, 1) * (1 - Phaser.Math.Clamp((d - 0.6) / 0.6, 0, 1));
        const tipX = x0 - a.side * (a.x1 - a.x0 - 40) * reach;
        if (reach > 0.02) {
          // the drawn tentacle, stretched out of its window across the floor (its tip leading)
          const len = Math.abs(tipX - x0);
          const im = this.spr('tentacle', (x0 + tipX) / 2, a.y + 10, Math.max(60, len), { flip: a.side > 0, depth: 59 });
          im.setScale(im.scaleX, Math.min(1.1, 0.55 + reach * 0.35) * (360 / im.height) * 0.42);
        }
      }
    }
    // barrels rolling (hoops turning), one falling from the hole above first
    for (const q of this.barrels) {
      const d = b - q.beat;
      const x = d < 0 ? q.x0 : this.barrelX(q, b);
      // (two beats: it teeters at the hole's lip, then drops)
      const y = d < 0 ? q.y - 26 - Math.min(-d, 1) * 200 : q.y - 26;
      // rolling: it turns over, with a little bounce on each beat
      const bounce = d > 0 ? Math.abs(Math.sin(d * Math.PI)) * 6 : 0;
      this.spr('barrel', x, y - bounce + 26, 50, { oy: 1, rot: d > 0 ? d * 3 * q.dir : d < -1 ? Math.sin(d * Math.PI * 4) * 0.15 : 0 });
    }
    // calendar pages flying like blades (a flutter at the wall the beat before)
    for (const p of this.pages) {
      const d = b - p.beat;
      const x = d < 0 ? (p.dir > 0 ? p.x0 + 20 : p.x1 - 20) : this.pageX(p, b);
      // a flapping page: it flips and wobbles as it flies
      const flap = Math.sin(t * 22);
      this.spr('page', x, p.y, 52, { flip: p.dir < 0, sx: 0.55 + Math.abs(flap) * 0.45, rot: flap * 0.25 });
    }
    // jellyfish
    for (const j of this.jellies) {
      const y = this.jellyY(j, b);
      // it pulses as it swims: the bell squeezes on the way up
      const pulse = Math.sin((b / 2 + j.phase) * Math.PI * 2);
      this.spr('jelly', j.x, y + 20, 70, { sx: 1 + pulse * 0.08, rot: Math.sin(t * 2 + j.phase) * 0.08 });
    }
    // burning oil: a shadow where it will land, then the drop
    for (const d of this.drops) {
      const f = Phaser.Math.Clamp(1 - (d.beat - b) / 2, 0, 1);
      g.fillStyle(0x000000, 0.25 + f * 0.35).fillEllipse(d.x, d.y1 - 4, 30 + f * 30, 10);
      if (f > 0.5) {
        const y = d.y0 + (d.y1 - d.y0) * ((f - 0.5) * 2) ** 2;
        this.spr('oil', d.x, y, 28);
      }
    }
    // the leviathan's eye at its window and its gaze (a dark column, darker as it strikes)
    for (const E of this.eyeFloors) {
      const top = this.floorTop(E.floor);
      const ex = E.side < 0 ? TX0 + 70 : TX1 - 70;
      const ey = top + 125;
      // the drawn eye in its porthole; it leans towards where it will look
      const look = Phaser.Math.Clamp((this.tick.x - ex) / 400, -1, 1);
      this.spr('eyePort', ex + look * 4, ey, 130, { depth: 4 });
    }
    for (const gz of this.gazes) {
      const d = b - gz.beat;
      const top = this.floorTop(gz.floor);
      // the eye's gaze: a cone of pale light down the floor, stronger as it strikes
      const strike = d > -0.15 && d < 0.4;
      this.spr('fxBeam', gz.x, top + 20 + FH / 2, FH * 1.15, { rot: Math.PI * 0.75 + Math.PI / 2 - 0.62, alpha: d < 0 ? 0.25 + 0.35 * (1 + d / 3) : strike ? 1 : 0.5, sy: 0.9, depth: 47.6 });
      if (strike) this.spr('glow', gz.x, top + FH - 30, 220, { alpha: 0.7, add: true, depth: 47.7 });
    }
    // the sirens singing at their window: wavy lines of song reaching in
    for (const s of this.sirenFloors) {
      const top = this.floorTop(s.floor);
      const wx = s.side < 0 ? TX0 + 70 : TX1 - 70;
      // the siren on her rock outside the window, singing (she sways while she sings)
      const singing = Math.floor(b / 8) % 2 === 0;
      this.spr('siren', wx, top + 205, 120, { flip: s.side > 0, rot: singing ? Math.sin(t * 3) * 0.05 : 0, depth: 4, alpha: singing ? 1 : 0.85 });
      if (Math.floor(b / 8) % 2 === 0) {
        // her song drifting in: drawn notes floating towards Tick on the beat
        for (let n = 0; n < 4; n++) {
          const k2 = (b / 2 + n * 0.25) % 1;
          this.spr('fxNotes', wx - s.side * (60 + k2 * 420), top + 190 + Math.sin((k2 + n) * Math.PI * 2) * 30, 46, { alpha: Math.sin(k2 * Math.PI), rot: Math.sin(t * 3 + n) * 0.3, flip: s.side > 0 });
        }
      }
    }
    // gulls: a ring locked where it will dive, then the dive
    for (const gl of this.gulls) {
      if (gl.beat < 0) continue;
      const d = b - gl.beat;
      if (d > -2 && d < 0) this.spr('fxTarget', gl.x, this.tick.y - 20, 110 + -d * 30, { alpha: 0.5 + (2 + d) * 0.25, rot: t, sy: 0.6 });
      if (d > -0.6 && d < 0.4) {
        const f = Phaser.Math.Clamp((d + 0.6) / 0.6, 0, 1);
        const y = this.tick.y - 700 + 650 * f;
        // the gull folds its wings to dive
        this.spr('gull', gl.x, y, 90, { rot: 1.2, sx: 0.8 });
      }
    }
    // the ghost ship's cannonball: a flash out at sea (the side it comes from), then the shot
    for (const q of this.balls) {
      const d = b - q.beat;
      const sx = q.dir > 0 ? -40 : 1320;
      // the ghost ship sits on the horizon out at sea (where ships are), small with distance; she
      // fires, the ball climbs in an arc towards the tower and comes across at Tick's height
      const HZ = 528; // the horizon in the painted storm, on screen
      const shipX = q.dir > 0 ? 170 : 1110;
      const cam = this.cameras.main.scrollY;
      if (d > -2.6 && d < 0.8) {
        const rock = Math.sin(t * 1.6) * 0.05;
        this.spr('ship', shipX, HZ + 16, 74, { oy: 1, flip: q.dir < 0, rot: rock, alpha: 0.78, depth: -0.5, fixed: true });
      }
      if (d > -2 && d < -1.75) this.spr('fxFlash', shipX + q.dir * 30, HZ - 22, 60 + Math.sin(t * 40) * 10, { rot: t * 5, depth: -0.4, fixed: true });
      if (d > -2 && d < -0.5) this.spr('fxSmoke', shipX + q.dir * (30 + (2 + d) * 30), HZ - 30 - (2 + d) * 26, 30 + (2 + d) * 40, { alpha: 0.75 - (2 + d) * 0.4, depth: -0.4, fixed: true });
      if (d >= -2 && d < -0.3) {
        // the shot's flight: out from the ship, rising, growing as it comes (it reaches the tower's
        // side 0.3 beat early, so that it crosses the middle exactly on the beat)
        const f = (d + 2) / 1.7;
        const x0 = shipX + q.dir * 30;
        const yEnd = q.y - cam;
        const x = x0 + (sx - x0) * f;
        const y = HZ - 20 + (yEnd - (HZ - 20)) * f - Math.sin(f * Math.PI) * 160;
        this.spr('cannonball', x, y, 10 + f * 30, { rot: f * 6, fixed: true, depth: f < 0.6 ? -0.3 : 60 });
        if (f > 0.85) this.spr('glow', x, y, 90, { alpha: 0.5, fixed: true, depth: 59.9, add: true });
      }
      if (d >= -0.3 && d < 0.3) this.spr('cannonball', this.ballX(q, b), q.y, 40, { rot: d * 8, depth: 60 });
    }
    // bells on their ropes (they swing when rung), planks of light, the foghorn's warning
    for (const q of this.bells) {
      const since = b - q.rang;
      const swing = since < 2 ? Math.sin(since * 9) * 0.35 * (1 - since / 2) : Math.sin(b * Math.PI) * 0.03;
      g.lineStyle(4, 0x2a1d12, 1).lineBetween(q.x, q.y - 200, q.x, q.y - 40);
      this.spr('pBell', q.x, q.y + 8, 72, { oy: 0.32, rot: swing, depth: 6 });
      if (since >= 0 && since < 0.5) this.spr('glow', q.x, q.y + 20, 140, { alpha: 1 - since * 2, add: true, depth: 6.1 });
    }
    for (const m of this.movers) {
      if (m.kind !== 'light') continue;
      const ph = (b / 2 + m.phase) % 2;
      const on = m.s.active;
      // it brightens as the beam arrives and fades as it leaves (and glows a beat before it is solid)
      const lit = on ? 1 - Math.max(0, (ph - 0.75) * 4) : Math.max(0, (ph - 1.5) * 2) * 0.6;
      this.spr('pLightPlank', m.s.x + m.s.w / 2, m.s.y + 8, 150, { alpha: 0.18 + lit * 0.82, depth: 6 });
      if (lit > 0.2) this.spr('glow', m.s.x + m.s.w / 2, m.s.y + 6, 220, { alpha: lit * 0.6, add: true, depth: 5.9, sy: 0.4 });
    }
    for (const q of this.booms) {
      const d = q.beat - b;
      if (d > 0 && d < 2) {
        // dust shaking down from the boards above, more and more
        if (Math.random() < 0.35) this.puff('fxDust', TX0 + 60 + Math.random() * (TX1 - TX0 - 120), this.tick.y - 380, 26 + Math.random() * 20, 0.8, { vy: 220, grow: 0.3, alpha: 0.7 });
        if (d < 1) this.spr('kHorn', 640, this.cameras.main.scrollY + 120, 90 + (1 - d) * 40, { rot: Math.PI / 2, alpha: 0.8, depth: 64 });
      }
    }
    if (!this.inDome) this.drawKeeperShadow(t, b);
    if (this.inDome) this.drawDome(t);
    this.drawSea(t, b, dt);
    this.drawWeather(t, b, dt);
    // Tick kicks up dust when he lands (and a puff when he leaves the ground)
    const tk = this.tick;
    if (tk.onGround && !this.wasOnGround) for (const d of [-1, 1]) this.puff('fxDust', tk.x + d * 18, tk.y - 10, 40, 0.35, { vx: d * 90, vy: -20, grow: 0.7 });
    else if (!tk.onGround && this.wasOnGround && tk.vy < -100) this.puff('fxPuff', tk.x, tk.y - 8, 40, 0.3, { vy: 30, grow: 0.5, alpha: 0.8 });
    this.wasOnGround = tk.onGround;
    for (const p of this.fxp) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const f = p.t / p.life;
      this.spr(p.key, p.x, p.y, p.w * (1 + f * p.grow), { rot: p.rot + p.spin * p.t, flip: p.flip, alpha: p.alpha * (1 - f * f), depth: p.depth });
    }
    this.fxp = this.fxp.filter((p) => p.t < p.life);
    this.endSprites();
  }

  private drawDome(t: number): void {
    const b = this.beat;
    const L = this.lensPos();
    const pulse = Math.pow(1 - (b % 1), 3);
    // the great lamp: the painted lens on its brass works, its light growing as the beams come back
    // (a slow sweep of light once it is half lit, as a lighthouse should)
    if (this.lamp > 0.34) {
      for (const k of [0, 1]) {
        const ang = b * 0.35 + k * Math.PI;
        this.spr('fxBeam', L.x + Math.cos(ang) * 160, L.y + 10, 420, { rot: ang + Math.PI * 0.82, alpha: (this.lamp - 0.3) * 0.55, depth: 2.5, sy: 0.7 });
      }
    }
    this.spr('glow', L.x, L.y, 260 + this.lamp * 520 + pulse * 40, { alpha: 0.25 + this.lamp * 0.55, depth: 2.6, add: true });
    this.spr('lampP', L.x, this.topY + 4, 172, { oy: 1, depth: 3 });
    this.spr('glow', L.x, L.y - 10, 120 + this.lamp * 120, { alpha: 0.35 + this.lamp * 0.6 + pulse * 0.1, depth: 3.1, add: true });
    // the end: far out past the glass a sail comes over the horizon, and its lantern answers on the beat
    if (this.state === 'won') {
      const f = Phaser.Math.Clamp((b - this.wonAt) / 4, 0, 1);
      const sx = 1085 - (1 - f) * 40;
      const sy = this.topY - 640 + 452;
      this.spr('ship', sx, sy + 8, 62 + f * 14, { oy: 1, alpha: f * 0.9, rot: Math.sin(b * Math.PI * 0.5) * 0.04, depth: 2.2 });
      const blink = Math.pow(1 - (b % 1), 3);
      this.spr('glow', sx + 4, sy - 22, 40 + blink * 50, { alpha: f * (0.4 + blink * 0.6), depth: 2.3, add: true });
      // the great lamp's beam reaches out to her
      // (the drawn cone runs from its point at the top left to its wide end at the bottom right)
      this.spr('fxBeam', (L.x + sx) / 2, (L.y + sy) / 2, Math.hypot(sx - L.x, sy - L.y) * 1.05, { rot: Math.atan2(sy - L.y, sx - L.x) - Math.PI / 4, alpha: 0.55 * f, depth: 2.5, add: true });
    }
    // the keeper: a big puppet, alive on the beat
    this.drawKeeper(t, b);
    // beams of light: a drawn sun ball with its trail; a brush ring closes on where it will strike
    for (const q of this.beams) {
      const f = q.state === 'back' ? 1 - Phaser.Math.Clamp(b - q.backAt, 0, 1) : Phaser.Math.Clamp((b - q.launch) / (q.arrive - q.launch), 0, 1);
      const pos = (ff: number) => ({ x: q.from.x + (q.to.x - q.from.x) * ff, y: q.from.y + (q.to.y - q.from.y) * ff - Math.sin(ff * Math.PI) * 30 });
      const P = pos(f);
      for (let n = 3; n >= 1; n--) {
        const tp = pos(q.state === 'back' ? Math.min(1, f + n * 0.06) : Math.max(0, f - n * 0.06));
        this.spr('fxSun', tp.x, tp.y, 54 - n * 9, { rot: t * 4 + n, alpha: 0.5 - n * 0.12, depth: 51 });
      }
      const dep = q.state === 'fly' && f < 0.35 ? 46.7 : 51; // (it leaves the lens behind him)
      this.spr('glow', P.x, P.y, 150, { alpha: 0.75, depth: dep - 0.1, add: true });
      this.spr('fxSun', P.x, P.y, 66 + pulse * 8, { rot: t * 4, depth: dep });
      if (q.state === 'fly') {
        const sz = 70 + (1 - f) * 170;
        this.spr('fxTarget', q.to.x, q.to.y + 6, sz, { alpha: 0.35 + f * 0.65, rot: t * 0.8, depth: 47.5, sy: 0.75 });
      }
    }
    // the lantern lobbed: a brush ring where it will land, the lantern spinning in its arc
    for (const l of this.lobs) {
      const f = Phaser.Math.Clamp((b - l.launch) / (l.arrive - l.launch), 0, 1);
      this.spr('fxTarget', l.to.x, l.to.y - 2, 170 - f * 60, { alpha: 0.5 + f * 0.5, depth: 47.5, sy: 0.45 });
      const x = l.from.x + (l.to.x - l.from.x) * f;
      const y = l.from.y + (l.to.y - l.from.y) * f - Math.sin(f * Math.PI) * 240;
      this.spr('glow', x, y - 40, 110, { alpha: 0.6, depth: 50.9, add: true });
      this.spr('kLantern', x, y, 46, { oy: 1, rot: f * 6.3, depth: 51 });
    }
    // the foghorn: he fills his horn (rings pulse out of it), then the blast runs along the floor
    for (const h of this.horns) {
      const d = b - h.beat;
      if (h.kind === 'stomp') {
        // his landing: a shock ring runs out along the boards both ways
        if (d >= 0 && d < 0.8) {
          for (const dir of [-1, 1]) this.spr('fxWaves', (h.x ?? 640) + dir * d * 1200, this.topY - 40, 130 + d * 120, { flip: dir < 0, alpha: 1 - d / 0.8, depth: 51, sy: 0.9 });
          if (!(h as { dusted?: boolean }).dusted && ((h as { dusted?: boolean }).dusted = true)) for (const dir of [-1, 1]) for (let n = 0; n < 3; n++) this.puff('fxDust', (h.x ?? 640) + dir * (90 + n * 40), this.topY - 14, 70 - n * 10, 0.6, { vx: dir * (160 + n * 40), vy: -30, grow: 1 });
        }
        continue;
      }
      const hornX = this.keeperX + this.keeperFace * 120;
      if (d < 0) {
        const k = (b * 2) % 1;
        this.spr('fxWaves', hornX + this.keeperFace * (40 + k * 40), this.topY - 300, 80 + k * 50, { flip: this.keeperFace < 0, alpha: 1 - k, depth: 46.5 });
      } else if (d < 0.8) {
        for (const dir of [-1, 1]) {
          const x = this.keeperX + dir * d * 1300;
          this.spr('fxWaves', x, this.topY - 50, 150 + d * 120, { flip: dir < 0, alpha: 1 - d / 0.8, depth: 51, sy: 1.2 });
        }
      }
    }
  }

  private keeperFace = -1;
  private legsG!: Phaser.GameObjects.Graphics;
  private armsG!: Phaser.GameObjects.Graphics;
  private legsInk!: Ink;
  private armsInk!: Ink;
  private armsFrontG!: Phaser.GameObjects.Graphics;
  private armsFrontInk!: Ink;
  private keeperPrevX = 800;

  /** The keeper, a puppet of drawn parts: boots on rubber legs, his coat, rubber arms with his
   *  gloves, and his big painted head with a living face on it (the same face rig as the train's:
   *  eyes that follow Tick, lids, brows and a mouth that glide from one expression to the next).
   *  Every action has its anticipation and its follow-through, and he bobs on the beat. */
  private drawKeeper(t: number, b: number): void {
    const g = this.fx;
    if (b < this.introEnd) {
      // asleep in the corner, rocking on the beat, his lantern glowing on his knee; he stirs
      // the last two beats (a twitch, a snort) before he springs up
      this.legsG.clear();
      this.armsG.clear();
      this.armsFrontG.clear();
      const stir = this.introEnd - b < 2 ? Math.sin(b * 30) * 0.04 : 0;
      const rock = Math.sin(b * Math.PI) * 0.07 + stir;
      g.fillStyle(0x000000, 0.28).fillEllipse(1070, this.topY + 2, 240, 22);
      this.spr('kChairSit', 1070, this.topY + 4, 250, { oy: 1, rot: rock, depth: 46.3 });
      this.spr('glow', 1010, this.topY - 120, 120, { alpha: 0.55 + Math.sin(b * Math.PI) * 0.1, add: true, depth: 46.4 });
      return;
    }
    this.legsG.clear();
    this.armsG.clear();
    this.armsFrontG.clear();
    const tk = this.tick;
    let kx = this.keeperX;
    const vx = (kx - this.keeperPrevX) * 60;
    this.keeperPrevX = kx;
    const ch = this.charges.find((c) => b >= c.start - 2 && b < c.start + 3);
    if (this.state === 'won') this.keeperFace = kx < 1000 ? 1 : -1;
    else if (!ch && Math.abs(tk.x - kx) > 30) this.keeperFace = tk.x > kx ? 1 : -1;
    const F = this.keeperFace;
    const ground = this.topY;
    const beat = b % 1;
    const bob = Math.pow(1 - beat, 2.5);
    // ── what he is doing (read from his attacks, before and after they leave him) ──
    const next = this.attackKind();
    const toNext = this.nextAttack - b;
    const horn = this.horns.find((h) => h.kind !== 'stomp' && h.beat - b > -0.5 && h.beat - b < 1.4);
    const stomp = this.horns.find((h) => h.kind === 'stomp' && h.beat - b > -0.45 && h.beat - b < 2.05);
    const lobOut = this.lobs.find((l) => b - l.launch >= 0 && b - l.launch < 0.6);
    const hurt = b - this.keeperHurtAt < 0.7;
    const stagger = b - this.keeperStagger < 2;
    type Pose = 'idle' | 'walk' | 'windup' | 'throw' | 'horn' | 'push' | 'hurt' | 'stagger' | 'crouch' | 'air' | 'land' | 'paw' | 'run' | 'won';
    let pose: Pose = Math.abs(vx) > 12 ? 'walk' : 'idle';
    let jumpY = 0;
    if (this.state === 'won') pose = 'won';
    else if (stagger) pose = 'stagger';
    else if (ch) pose = b < ch.start ? 'paw' : 'run';
    else if (stomp) {
      const d = b - stomp.beat;
      if (d < -1) pose = 'crouch';
      else if (d < 0) {
        pose = 'air';
        jumpY = Math.sin((d + 1) * Math.PI) * 250;
      } else pose = 'land';
    } else if (hurt) pose = 'hurt';
    else if (horn) pose = 'horn';
    else if (lobOut) pose = 'throw';
    else if (toNext > 0 && toNext < 1 && next === 'lob') pose = 'windup';
    else if ((toNext > 0 && toNext < 1 && next === 'barrel') || this.barrels.some((q) => b - q.beat > -1 && b - q.beat < 0.5)) pose = 'push';
    // ── body ──
    const squash = pose === 'crouch' ? 0.84 - (1 - Math.abs(Math.sin(b * Math.PI * 2))) * 0.03 : pose === 'land' ? 0.8 + Math.min(1, (b - (stomp?.beat ?? b)) * 3) * 0.2 : pose === 'air' ? 1.08 : 1 - bob * 0.05;
    const lean = ({ idle: 0, walk: 0.06, windup: -0.12, throw: 0.14, horn: -0.06, push: 0.14, hurt: -0.16, stagger: -0.1 + Math.sin(b * 9) * 0.12, crouch: 0.05, air: 0, land: 0.08, paw: 0.22, run: 0.32, won: -0.05 } as Record<Pose, number>)[pose] * F;
    const sway = pose === 'idle' ? Math.sin(b * Math.PI) * 5 : 0;
    const hipY = ground - 52 + bob * 6 - jumpY + (1 - squash) * 60;
    const coatH = 262 * squash;
    const coatTop = hipY + 14 - coatH;
    kx += sway * 0.3;
    // legs: rubber hoses into his boots; they step on the beat when he walks, scramble when he runs,
    // paw the boards before a charge and tuck up in the air
    const running = pose === 'run';
    const stepRate = running ? 6 : pose === 'walk' ? 2 : pose === 'paw' ? 4 : 0;
    for (const side of [-1, 1]) {
      const ph = b * stepRate + (side > 0 ? 0.5 : 0);
      let lift = stepRate ? Math.max(0, Math.sin(ph * Math.PI * 2)) * (running ? 40 : 22) : 0;
      let fx = kx + side * 38 + (stepRate ? Math.cos(ph * Math.PI * 2) * (running ? 46 : 18) * F : 0);
      if (pose === 'paw' && side === -F) lift = 0;
      if (pose === 'air') {
        lift = 0;
        fx = kx + side * 30;
      }
      const fy = pose === 'air' ? hipY + 70 : ground - lift;
      this.legsInk.hose(kx + side * 30, hipY, kx + side * 46, (hipY + fy) / 2, fx, fy - 30, 20, 0x3b2a1b, 3);
      this.spr('kBoot', fx + F * 10, fy + 3, 78, { oy: 1, flip: F < 0, depth: 46.2, rot: lift ? -0.18 * F : 0 });
    }
    // his shadow on the boards (smaller while he is up in the air)
    const sh = 1 - Math.min(0.6, jumpY / 400);
    g.fillStyle(0x000000, 0.28 * sh).fillEllipse(kx, ground + 2, 220 * sh, 22 * sh);
    // the coat
    this.spr('kCoat', kx + lean * 40, hipY + 18, 236 * (1 + (1 - squash) * 0.5), { oy: 1, depth: 46.3, rot: lean * 0.6, sy: squash });
    // ── arms: from the shoulders to the hands, rubber and bendy; the hands say what he is doing ──
    const shY = coatTop + 52;
    const swing = Math.sin(b * Math.PI * (pose === 'walk' ? 2 : 1));
    const hands: Record<Pose, [number, number, string, number][]> = {
      // [dx (towards where he faces), dy from the shoulders, glove, glove rotation]
      idle: [[-122, 150 + swing * 6, 'kGloveOpen2', 0.15], [122, 146 - swing * 6, 'kFist', -0.1]],
      walk: [[-116 - swing * 26, 142, 'kGloveOpen2', 0.3 * swing], [116 + swing * 26, 138, 'kFist', -0.2 * swing]],
      windup: [[-200, -160, 'kFist', -0.8], [70, 100, 'kGloveOpen2', 0.3]],
      throw: [[160, -20, 'kGloveOpen', 1.2], [-70, 110, 'kGloveOpen2', 0.2]],
      horn: [[60, 40, 'kFist', 0.4], [118, 30, 'kFist', 0.2]],
      push: [[165, 30, 'kGloveOpen', 1.5], [150, 70, 'kGloveOpen', 1.4]],
      hurt: [[-110, -140, 'kGloveOpen', -0.4], [120, -150, 'kGloveOpen', 0.4]],
      stagger: [[-130 + Math.sin(b * 11) * 30, -100 + Math.cos(b * 9) * 40, 'kGloveOpen', -0.5], [130 + Math.cos(b * 10) * 30, -110 + Math.sin(b * 8) * 40, 'kGloveOpen', 0.5]],
      crouch: [[-90, 150, 'kFist', 0.2], [100, 150, 'kFist', -0.2]],
      air: [[-150, -140, 'kFist', -0.6], [150, -150, 'kFist', 0.6]],
      land: [[-140, 170, 'kGloveOpen', -1.2], [150, 170, 'kGloveOpen', 1.2]],
      paw: [[-120, 40, 'kFist', -0.3], [110, 60, 'kFist', 0.3]],
      run: [[-150, 20 + swing * 20, 'kFist', -0.4], [-110, 60 - swing * 20, 'kFist', -0.2]],
      won: [[-60, 60, 'kGloveOpen2', 0.6], [90, -150 + Math.sin(b * Math.PI) * 20, 'kGloveOpen', 0.8]],
    };
    let backHand = { x: kx, y: shY };
    hands[pose].forEach(([dx, dy, glove, rot], i) => {
      const side = i === 0 ? -1 : 1;
      const sx = kx + lean * 60 + side * 92 * F;
      const hx = kx + lean * 60 + dx * F;
      const hy = shY + dy + bob * 6 * (i ? -1 : 1);
      const mx = (sx + hx) / 2 + (Math.abs(hx - kx) > 110 ? side * F * 10 : -side * 14 * F);
      const my = (shY + hy) / 2 + 24;
      // (hands in front of his chest are drawn over the beard; hands at his sides hang by the coat)
      const front = hy > shY + 20 && Math.abs(hx - kx) < 100;
      (front ? this.armsFrontInk : this.armsInk).hose(sx, shY, mx, my, hx, hy, 30, 0xa48460, 4);
      this.spr(glove, hx, hy, 84, { flip: (i === 1) !== (F < 0), rot: rot * F, depth: front ? 46.91 : 46.6 });
      if (i === 0) backHand = { x: hx, y: hy };
    });
    // the lantern: in his back hand while he waits, up and back for the throw (gone while it flies)
    if (pose === 'windup') this.spr('kLantern', backHand.x, backHand.y + 10, 52, { oy: 0.1, rot: Math.sin(t * 10) * 0.2, depth: 46.55 });
    else if (pose === 'idle' || pose === 'walk' || pose === 'hurt' || pose === 'won') {
      this.spr('kLantern', backHand.x, backHand.y + 10, 50, { oy: 0.05, rot: Math.sin(b * Math.PI) * 0.15 + lean, depth: 46.55 });
      this.spr('glow', backHand.x, backHand.y + 70, 120, { alpha: 0.45, depth: 46.5, add: true });
    }
    // ── the head: one painted drawing per expression (18 of them, all framed alike), swapped on
    // the beat like the frames of a cartoon; it lags the body's bob (follow-through) ──
    const lag = Math.pow(1 - ((b - 0.12 + 1) % 1), 2.5);
    const want = this.keeperHead(t, b, pose, horn);
    // ── changing faces: never a cut. The new drawing fades in over the old one (the old stays
    // opaque underneath, so nothing goes see-through), quick for the mouth shapes and a blink,
    // slower for a change of feeling, which also gets a little cartoon "take" (a stretch and
    // settle). A feeling holds a moment before it can change again, so faces never flicker. ──
    const isMouth = (k: string) => ['hSingA', 'hSingO', 'hSingE', 'hHum', 'hTalk', 'hCalm'].includes(k);
    const forced = !['idle', 'walk'].includes(pose);
    if (want !== this.kHead.cur) {
      const held = t - this.kHead.at;
      const both = isMouth(want) && isMouth(this.kHead.cur);
      const minHold = want === 'hBlink' || this.kHead.cur === 'hBlink' || both ? 0.05 : forced ? 0.08 : 0.3;
      if (held >= minHold) {
        this.kHead.prev = this.kHead.cur;
        this.kHead.cur = want;
        this.kHead.at = t;
        this.kHead.dur = both ? 0.06 : want === 'hBlink' || this.kHead.prev === 'hBlink' ? 0.045 : 0.1;
        this.kHead.take = !both && want !== 'hBlink' && this.kHead.prev !== 'hBlink';
      }
    }
    const head = this.kHead.cur;
    const fade = Phaser.Math.Clamp((t - this.kHead.at) / this.kHead.dur, 0, 1);
    const ease = fade * fade * (3 - 2 * fade);
    const take = this.kHead.take ? Math.sin(Phaser.Math.Clamp((t - this.kHead.at) / 0.28, 0, 1) * Math.PI) * 0.06 : 0;
    const HEAD_H = 214; // on screen, cap to beard tip: about half his height
    const src = this.textures.get(`lh:${head}`).getSourceImage();
    const hs = HEAD_H / 340;
    const hw = src.width * hs;
    const hx = kx + lean * 110;
    const hy = coatTop + 34 + lag * 6 - (pose === 'hurt' ? 16 : 0);
    const hr = lean * 0.7 + (pose === 'idle' ? Math.sin(b * Math.PI * 0.5) * 0.05 : 0) + (pose === 'won' ? Math.sin(b * Math.PI) * 0.08 : 0);
    const hsy = 1 + lag * 0.04 - (pose === 'land' ? 0.07 : 0);
    // (the cells' heads look to his right in some drawings: mirror them when he faces left)
    if (fade < 1) this.spr(this.kHead.prev, hx, hy, hw * (1 - take * 0.5), { oy: 0.56, flip: F < 0, rot: hr, depth: 46.79, sy: hsy * (1 + take) });
    this.spr(head, hx, hy, hw * (1 - take * 0.5), { oy: 0.56, flip: F < 0, rot: hr, depth: 46.8, sy: hsy * (1 + take), alpha: ease });
    // the foghorn: its mouthpiece under his moustache, the bell out towards Tick
    if (pose === 'horn') {
      const blowing = horn && b >= horn.beat;
      const m = { x: hx + F * 6, y: hy + 0.12 * HEAD_H };
      this.spr('kHorn', m.x + F * 66, m.y + 4, blowing ? 116 : 104, { flip: F > 0, rot: F * (blowing ? 1.45 : 1.35), depth: 46.92 });
    }
    // stars round his head when the light hits home
    if (pose === 'hurt' || (pose === 'stagger' && b - this.keeperStagger < 1)) {
      for (let n = 0; n < 3; n++) {
        const a = t * 5 + (n * Math.PI * 2) / 3;
        this.spr('fxFlash', hx + Math.cos(a) * 80, hy - 90 + Math.sin(a) * 20, 30, { rot: t * 6, depth: 46.95 });
      }
    }
  }

  private kBlinkAt = 0;
  private kHead = { cur: 'hCalm', prev: 'hCalm', at: 0, dur: 0.1, take: false };
  private kHits = 0;
  private kLaughAt = -99;

  /** Which of his 18 painted faces: by what he is doing, lip-synced when he sings or talks. */
  private keeperHead(t: number, b: number, pose: string, horn: { beat: number } | undefined): string {
    // he laughs, bitterly, a moment when Tick gets hit
    if (this.hits > this.kHits) this.kLaughAt = b;
    this.kHits = this.hits;
    const since = b - this.keeperStagger;
    switch (pose) {
      case 'won': return Math.floor(b / 2) % 3 === 2 ? 'hLaugh' : 'hHope';
      case 'stagger': return since < 0.7 ? 'hScared' : 'hSob';
      case 'hurt': return b - this.keeperHurtAt < 0.25 ? 'hSurprise' : 'hDizzy';
      case 'windup': case 'paw': return 'hGrit';
      case 'push': return 'hGrit';
      case 'throw': case 'run': case 'land': return 'hShout';
      case 'crouch': return 'hDetermined';
      case 'air': return 'hSurprise';
      case 'horn': return horn && b >= horn.beat ? 'hSingO' : 'hDetermined';
    }
    if (b - this.kLaughAt < 1.2) return 'hLaugh';
    // blinks: every few seconds, an eighth of a second
    if (t > this.kBlinkAt + 0.13 && Math.random() < 0.012) this.kBlinkAt = t;
    if (t - this.kBlinkAt < 0.13) return 'hBlink';
    // talking: the mouth flaps on the quarter beats
    if (this.sayT > 0 && this.banner.text.startsWith('"')) return ['hTalk', 'hCalm', 'hTalk', 'hSingO'][Math.floor(b * 4) % 4];
    // singing (every other two bars): a vowel on each beat, closing to a hum on the off-beat
    if (Math.floor(b / 4) % 2 === 1) {
      const vowel = ['hSingA', 'hSingO', 'hSingA', 'hSingE'][Math.floor(b) % 4];
      return b % 1 < 0.6 ? vowel : 'hHum';
    }
    // otherwise: lonely, and sadder as the lamp fills; he glances at Tick when he is far to the side
    if (this.lamp > 0.67) return Math.floor(b / 2) % 2 ? 'hSob' : 'hSigh';
    if (this.lamp > 0.34 && Math.floor(b / 4) % 3 === 2) return 'hSigh';
    if (Math.abs(this.tick.x - this.keeperX) > 320) return 'hSide';
    return 'hCalm';
  }



  private domeWalks: Phaser.GameObjects.Image[] = [];
  private ladders: Ladder[] = [];
  /** The y of the rest landing that ends each verse's section (the last is the dome's floor). */
  private secTops: number[] = [];
  private secPassed = 0;
  // ── the song ──
  private songLines: ExpandedLine[] = [];
  private lyricsUI!: LyricsUI;
  /** The part of the song playing now: a verse, its break (looping), or an interlude. */
  private seg = { kind: 'intro' as 'intro' | 'verse' | 'break' | 'interlude', v: -1, start: 0, end: 4 };
  private songWords: { beat: number; end: number; shout: boolean; n: number }[] = [];
  private songEvents: { beat: number; kind: SongEvent }[] = [];
  private booms: { beat: number; judged: boolean }[] = [];
  private foldAt: number[] = [];
  private thunderAt: number[] = [];
  private surges: number[] = [];
  private gusts: { beat: number; dir: number }[] = [];
  private ladderY = 0;
  private ladderBeat = -1;
  private ladderTipped = false;
  private bellGround = true;
  private introEnd = -99;
  /** The real song (once its two files are decoded): the pieces are played from them. */
  private song: SongPlan | null = null;
  private songBufs = new Map<string, AudioBuffer>();
  private playing: { src: AudioBufferSourceNode; g: GainNode }[] = [];
  private domeEnd = -1;
  private bells: Bell[] = [];
  private onLadder: Ladder | null = null;
  private domeRoom!: Phaser.GameObjects.Image;
  private fxp: { key: string; x: number; y: number; w: number; life: number; t: number; vx: number; vy: number; grow: number; spin: number; rot: number; flip: boolean; depth: number; alpha: number }[] = [];
  private keeperHurtAt = -99;
  private wasOnGround = true;
  private rain!: Phaser.GameObjects.TileSprite;
  private bannerShade!: Phaser.GameObjects.Image;
  private cardShade!: Phaser.GameObjects.Image;
  private storm!: Phaser.GameObjects.Image;
  private farSea!: Phaser.GameObjects.TileSprite;

  // a pool of drawn sprites for the things that come and go (reused frame to frame)
  private pool = new Map<string, Phaser.GameObjects.Image[]>();
  private used = new Map<string, number>();

  /** A hand-drawn sprite this frame: `w` wide, its bottom-centre (or centre) at x, y. */
  private spr(key: string, x: number, y: number, w: number, o: { flip?: boolean; rot?: number; alpha?: number; oy?: number; sx?: number; sy?: number; depth?: number; add?: boolean; fixed?: boolean; tint?: number } = {}): Phaser.GameObjects.Image {
    const list = this.pool.get(key) ?? [];
    this.pool.set(key, list);
    const n = this.used.get(key) ?? 0;
    this.used.set(key, n + 1);
    let im = list[n];
    if (!im) {
      im = this.add.image(0, 0, `lh:${key}`).setDepth(o.depth ?? 48);
      list.push(im);
    }
    const sc = w / im.width;
    im.setVisible(true)
      .setPosition(x, y)
      .setOrigin(0.5, o.oy ?? 0.5)
      .setScale(sc * (o.sx ?? 1), sc * (o.sy ?? 1))
      .setBlendMode(o.add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL)
      .setScrollFactor(o.fixed ? 0 : 1)
      .setTint(o.tint ?? 0xffffff)
      .setFlipX(!!o.flip)
      .setRotation(o.rot ?? 0)
      .setAlpha(o.alpha ?? 1)
      .setDepth(o.depth ?? 48);
    return im;
  }

  private beginSprites(): void {
    this.used.clear();
  }

  private endSprites(): void {
    for (const [key, list] of this.pool) {
      const n = this.used.get(key) ?? 0;
      for (let k = n; k < list.length; k++) list[k].setVisible(false);
    }
  }
}
