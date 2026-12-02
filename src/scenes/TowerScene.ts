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
// - THE GALLERY (the fight, Part Three of the song): out on the iron balcony round the lamp room, in
//   the storm. The tower is a cylinder that turns as Tick walks (he stays in front, the world goes
//   round), the keeper walks the ring after him and vanishes behind the lamp room, glimpsed through
//   its open panes. He has boarded the lamp up: each verse two of its twelve storm shutters have to be
//   cranked open (C on the beat at the glowing crank, four turns) while he swings his lantern, stamps,
//   runs round the back to come at Tick from the other side, and the song brings the ghost ship's
//   cannon, seas over the rail and his tears off the roof. The last verse he gives up: the last
//   shutters, the lamp lit, the ending.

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
import { NEUTRAL, drawFace, expression, glideFace, type FaceParams } from '../entities/FaceRig';
import { FileSong } from '../audio/Songs';
import { expandLyrics, type ExpandedLine } from '../core/lyrics';
import { BREAK_BEATS, CLIMB, GALLERY, INTERLUDE_STORM, INTERLUDE_TOP, LINE_BEATS, MELODY, VERSE_BEATS, type SongEvent } from './towerSong';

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
const TEX = ['lighthouse', 'wallYoung', 'wallMid', 'wallOld', 'facadeMid', 'facadeOld', 'stepNew', 'stepOld', 'landNew', 'landOld', 'photo', 'photoOld', 'calendar', 'calendars', 'shelf', 'candle', 'stub', 'chair', 'porthole', 'wallLamp', 'ring', 'ledge', 'shutter', 'seaStrip', 'keeper', 'lantern', 'lamp', 'crab', 'crabHop', 'barrel', 'page', 'jelly', 'oil', 'gull', 'tentacle', 'siren', 'eyePort', 'ship', 'cannonball', 'bottle'];

// the painted set (art/lighthouse/sheets → public/art/lighthouse, toned to pure sepia)
const PAINTED = ['pBell', 'pLadder', 'kChairSit', 'pChair', 'pLightPlank', 'hSingA', 'hSingO', 'hSingE', 'hHum', 'hTalk', 'hSigh', 'hShout', 'hGrit', 'hScared', 'hSob', 'hDizzy', 'hDetermined', 'hCalm', 'hBlink', 'hSide', 'hHope', 'hLaugh', 'hSurprise', 'pPlanks', 'pStep', 'pStepBroken', 'pCatwalk', 'pLedge', 'pRing', 'pShutter', 'pShutterH', 'kHeadFace', 'kStache', 'kVest', 'kRocker', 'kRockerFront', 'kBoat', 'herSail', 'kBoot', 'kFist', 'kGloveOpen', 'kGloveOpen2', 'kLantern', 'kHorn', 'lampP', 'fxBeam', 'fxBubbles', 'fxBurst', 'fxDust', 'fxFlash', 'fxNotes', 'fxPuff', 'fxSmoke', 'fxSplash', 'fxSplash2', 'fxSun', 'fxTarget', 'fxWaves'];
// the climb's enemies, repainted in the same style (same names: they replace the sketches)
const REPAINTED = ['crab', 'crabHop', 'barrel', 'page', 'jelly', 'oil', 'gull', 'tentacle', 'siren', 'eyePort', 'ship', 'cannonball', 'bottle'];
const PAINTED_JPG = ['seaTex', 'facadeMidP', 'facadeOldP', 'wallYoungP', 'wallMidP', 'wallOldP', 'storm'];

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
  /** "Up here... the top. Don't touch the glass." (before the gallery's first verse) */
  top: SongPiece;
  /** The gallery's six verses (put after the climb's in `verses` once loaded). */
  gallery?: SongPlan['verses'];
  outro: { at: number };
}
/** Every verse in song order: the climb's 11, then the gallery's 6 (index CLIMB.length + k). */
const VERSES = [...CLIMB, ...GALLERY];
const NC = CLIMB.length;
// the gallery: a ring round the lamp room seen from a little above. Radii in pixels (on screen at
// the front); the ring is squashed to K of its height; Tick walks at R_T, the keeper at R_K (nearer
// the glass, so Tick can pass in front of him), the glass at R_G, the rail at R_RAIL.
const R_T = 390;
const R_K = 330;
const R_G = 290;
const R_RAIL = 480;
const GK = 0.16;
const PANES = 12;
const GLASS_H = 330;
/** Which two shutters each verse opens (all twelve by the end; across the ring from each other). */
const PANE_GOALS = [[2, 8], [7, 1], [0, 6], [5, 11], [10, 4], [3, 9]];
const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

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
  private best = 0;
  private rested = new Set<string>();
  private hits = 0;
  private tries = 0;
  private state: 'play' | 'dead' | 'won' = 'play';
  /** Waiting for the song's files (the game's clock starts with them). */
  private loading = false;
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
  // the gallery (the fight)
  private inDome = false;
  private keeperStagger = -99;
  private wonAt = -99;
  private wonCard = '';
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

  create(data?: { at?: string }): void {
    this.world = new SolidWorld();
    this.ladders = [];
    this.bells = [];
    this.onLadder = null;
    this.ladderTipped = false;
    for (const k of ['crabs', 'arms', 'gulls', 'barrelLanes', 'barrels', 'pageLanes', 'pages', 'jellies', 'oilFloors', 'drops', 'gazes', 'eyeFloors', 'sirenFloors', 'shipRows', 'balls', 'bottles', 'movers', 'gAtk', 'gBalls', 'gWaves', 'gDrops'] as const) (this as unknown as Record<string, unknown[]>)[k] = [];
    this.rested = new Set();
    this.hits = 0;
    this.tries = 0;
    this.best = 0;
    this.state = 'play';
    this.inDome = false;
    this.fxp = [];
    this.darkSaid = false;
    this.gustSaid = false;
    this.darkAmt = 0;
    this.gSaid = new Set();
    this.p2 = 'none';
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
    this.armsG = this.add.graphics().setDepth(46.25);
    this.legsInk = new Ink(this.legsG);
    this.armsInk = new Ink(this.armsG);
    this.armsFrontG = this.add.graphics().setDepth(46.905);
    this.armsFrontInk = new Ink(this.armsFrontG);
    this.kFaceG = this.add.graphics().setDepth(46.84);
    this.kFaceInk = new Ink(this.kFaceG);
    this.kFaceInk.amp = 0.4;
    this.kFace = { ...NEUTRAL };
    this.kHands.forEach((h) => (h.init = false));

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
    // testing: F2 makes Tick invincible (the test stage has the same switch)
    this.input.keyboard?.on('keydown-F2', () => {
      Game.invincible = !Game.invincible;
      this.say(Game.invincible ? 'INVINCIBLE: hits and the tide cost nothing' : 'HITS COUNT AGAIN', 1.6);
    });
    this.input.on('pointerdown', wake);
    // the real song: decoded in the background; until then the placeholder band plays
    this.song = null;
    const plan = this.cache.json.get('lh:song') as SongPlan | undefined;
    if (plan) {
      const need = [plan.file, plan.loopFile].filter((f) => !this.songBufs.has(f));
      // (the clock waits for the song: no stand-in band first, the song from its first note)
      this.loading = need.length > 0;
      if (this.loading) this.card.setText('the band is tuning up...');
      Promise.all(need.map((f) => FileSong.load(f).then((buf) => this.songBufs.set(f, buf))))
        .then(() => {
          if (!this.scene.isActive()) return;
          this.song = { ...plan, verses: [...plan.verses, ...(plan.gallery ?? [])] };
          if (this.loading) {
            // the clock starts now, with the song
            this.loading = false;
            this.card.setText('');
            this.t0 = AudioEngine.get().ctx.currentTime + 0.35;
            this.schedBeat = 0;
            this.beat = -0.6;
            this.seg = { kind: 'intro', v: -1, start: 0, end: plan.intro.beats };
          }
          if (this.inDome && this.beat < this.introEnd) {
            // (straight onto the gallery before the song was in: "Up here..." again, now sung)
            this.stopSong();
            this.songLines.length = 0;
            this.songEvents = [];
            this.startInterlude(NC, Math.ceil(this.beat / 2) * 2 + 2, INTERLUDE_TOP.line, []);
            this.introEnd = this.seg.end;
            this.gv = -1;
          }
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
    if (data?.at === 'top' || new URLSearchParams(location.search).get('at') === 'top') {
      // (for testing the fight: straight up onto the gallery)
      this.tick.x = 640;
      this.tick.y = this.topY - 4;
      this.cameras.main.scrollY = this.topY - 640;
      this.enterDome();
    }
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
    if (!this.inDome) {
      // (up on the gallery its own light and dark are drawn with it)
      this.darkFx.setPosition(tk.x - cam.scrollX, tk.y - 50 - cam.scrollY).setAlpha(this.darkAmt * (1 - flash * 0.92));
      this.flashFx.setAlpha(this.darkAmt * flash * 0.35);
    }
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
    const outside = this.tick.y < this.outBase;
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
    // the gallery's floor: Tick stays at the front of the ring as the tower turns, so one long
    // plank is all he needs to stand on
    this.world.add({ x: -100000, y: this.topY, w: 200000, h: 20, oneWay: true, active: true });
    const g = (d: number) => this.add.graphics().setDepth(d);
    this.gG = { floor: g(9), far: g(10), glassFar: g(16), glass: g(31), roof: g(31.6), rail: g(60) };
    this.lhG = g(31.7);
    this.boatNear = this.add.tileSprite(640, 0, 1280, 120, 'lh:seaTex').setOrigin(0.5, 0).setDepth(55).setVisible(false).setTileScale(0.5, 0.5);
    this.lhInk = new Ink(this.lhG);
    this.lhInk.amp = 0.5;
    this.lhFace = { ...NEUTRAL };
  }

  // ───────────────────────── the song (placeholder) and its beat ─────────────────────────

  private get spb(): number {
    return 60 / BPM;
  }

  /** The song as the climb goes: a verse while Tick climbs its section, then its instrumental break,
   *  looping until he is up on the rest landing; the next verse starts on the next bar. The parts are
   *  planned a few beats ahead so that every word's event can be announced in time. */
  private planSong(b: number): void {
    if (this.state === 'won') return; // (the ending plays on its own)
    if (this.p2 !== 'none') return this.planP2(b);
    const last = VERSES.length - 1;
    while (this.seg.end - b < 6) {
      const s = this.seg;
      const at = s.end;
      if (s.kind === 'intro') this.startVerse(0, at);
      else if (s.kind === 'interlude') this.startVerse(s.v, at); // (the storm → verse 6; the top → the gallery's first)
      else if (s.v >= NC) {
        // the gallery: the verse's break goes round until its two shutters are open; the last
        // verse's break waits for the ending
        if (this.gDone > s.v - NC && s.v < last) this.startVerse(s.v + 1, at);
        else this.startBreak(s.v, at);
      }
      else if (s.kind === 'verse' && s.v === NC - 1 && this.secPassed >= NC) this.startInterlude(NC, at, INTERLUDE_TOP.line, []);
      // (if he is already past this verse's landing, the next verse follows at once, no break)
      else if (s.kind === 'verse' && !(this.secPassed > s.v + 1 && s.v + 1 < NC && s.v + 1 !== 6)) this.startBreak(s.v, at);
      else if (s.kind === 'verse') this.startVerse(s.v + 1, at);
      else if (this.secPassed > s.v && s.v + 1 < NC) {
        // up on the landing: on to the next verse (the storm comes between the two parts)
        if (s.v + 1 === 6) this.startInterlude(6, at, INTERLUDE_STORM.line, INTERLUDE_STORM.booms);
        else this.startVerse(s.v + 1, at);
      } else if (this.secPassed > s.v && s.v + 1 >= NC) this.startInterlude(NC, at, INTERLUDE_TOP.line, []);
      else this.startBreak(s.v, at); // still climbing: the break goes round again
    }
  }

  private startVerse(v: number, at: number): void {
    const V = VERSES[v];
    const R = this.song?.verses[v];
    if (v >= NC) this.gallerySetVerse(v - NC);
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
    for (const [k, ev] of Object.entries(VERSES[v].breakOn ?? {})) this.songEvents.push({ beat: at + Number(k), kind: ev });
  }

  private startInterlude(v: number, at: number, line: string, booms: number[]): void {
    const top = v >= NC;
    const len = this.song ? (top ? this.song.top.beats : this.song.storm.beats) : 8;
    this.seg = { kind: 'interlude', v, start: at, end: at + len };
    if (top) this.introEnd = this.seg.end; // (he sits in his chair while he says it; up on the first verse)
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
    else if (g.kind === 'interlude') P = g.v >= NC ? S.top : S.storm;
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
    // pieces cross-fade over 60 ms centred on the join (the one before fades out as this one fades
    // in): where they continue each other in the song this is seamless, elsewhere it is smooth
    const X = late > 0 ? 0 : Math.min(0.03, Math.max(0, offset) / rate);
    const start = when - X;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(1, when + Math.max(X, 0.006));
    g.gain.setValueAtTime(1, when + dur - 0.03);
    g.gain.linearRampToValueAtTime(0, when + dur + 0.03);
    src.connect(g);
    g.connect(e.music);
    src.start(start, Math.max(0, offset - X * rate));
    src.stop(when + dur + 0.04);
    const item = { src, g, when, end: when + dur };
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
      if (this.inDome) {
        this.galleryEvent(e.kind, beat);
        continue;
      }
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
    if (this.loading) {
      this.drawFx(t, dt);
      return;
    }
    this.planSong(b);
    this.takeSongEvents(b);
    this.scheduleMusic();
    // far down the tower the song is an echo; it comes clear as he climbs
    const hgt = this.inDome ? 1 : Phaser.Math.Clamp(-this.tick.y / -this.topY, 0, 1);
    e.setDark((1 - hgt) * 0.5);
    e.setEcho((1 - hgt) * 0.45);
    this.lyricsUI.setHidden(this.state !== 'play');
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
      { world: this.world, baseSpeed: 0, autoRun: false, minX: this.inDome ? 300 : inside ? TX0 + 20 : FX0 - 140, maxX: this.inDome ? 980 : inside ? TX1 - 20 : FX1 + 160, allowFlip: true },
    );
    if (this.inDome) {
      // round the gallery: what Tick walked turns the tower, and he stays at the front
      this.gTheta += (this.tick.x - 640) / R_T;
      this.tick.x = 640;
    }
    if (jump !== null) sfx('jump');
    this.updateRhythm(b, jump, i, dt);
    this.tick.draw(dt, t, b, 0);
    if (this.inDome) this.updateGallery(b, prev, parry, dt);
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
    this.hud.setText(`${Game.invincible ? 'INVINCIBLE' : `HP ${3 - this.hits}`}${got ? `    ✉ ${got}` : ''}`);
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
    if (this.tick.y - 40 > this.tide) {
      // (invincible: the sea throws him back up instead)
      if (Game.invincible) this.tideBase = this.tide = this.tick.y + 300;
      else this.lose('THE TIDE GOT YOU');
    }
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

  // ───────────────────────── the gallery: the fight ─────────────────────────

  /** Tick's angle round the gallery (he stays at the front, the tower turns). */
  private gTheta = 0;
  private kAng = 1.05;
  private kDir = -1;
  /** The gallery verse being sung (−1 for "Up here..."), and how many verses' shutters are open. */
  private gv = -1;
  private gDone = 0;
  private panes: { crank: number; openAt: number }[] = [];
  private gAtk: { kind: 'sweep' | 'stomp' | 'sneak'; beat: number; from?: number; to?: number; judged: boolean }[] = [];
  private gBalls: { ang: number; launch: number; arrive: number; judged: boolean }[] = [];
  private gWaves: { ang: number; beat: number; judged: boolean }[] = [];
  private gDrops: { ang: number; beat: number; judged: boolean }[] = [];
  private kCool = 0;
  private gSaid = new Set<string>();
  private gG!: { floor: Phaser.GameObjects.Graphics; far: Phaser.GameObjects.Graphics; glassFar: Phaser.GameObjects.Graphics; glass: Phaser.GameObjects.Graphics; rail: Phaser.GameObjects.Graphics; roof: Phaser.GameObjects.Graphics };
  /** The keeper's size and depth this frame (he is smaller and behind the lamp room round the back). */
  private kXf: { ax: number; ay: number; s: number; dz: number } | null = null;
  private kGround = 0;
  private gFlash = 0;

  /** Screen y (0 … 720 with the camera held on the gallery) to world y. */
  private gy(sy: number): number {
    return this.topY - 640 + sy;
  }

  /** The centre of the gallery's ring (world y): Tick's feet at the front are on the floor. */
  private get gFy(): number {
    return this.topY - R_T * GK;
  }

  /** A point of the ring at world angle a and radius r: where it is now (f: its angle from the front). */
  private ringPt(a: number, r: number): { x: number; y: number; f: number; c: number } {
    const f = wrapA(a - this.gTheta);
    return { x: 640 + r * Math.sin(f), y: this.gFy + r * GK * Math.cos(f), f, c: Math.cos(f) };
  }

  private paneAng(k: number): number {
    return (k * Math.PI * 2) / PANES;
  }

  /** Let what is playing now go on to `when` (ctx time) and fade there; drop what was planned to
   *  start after it. Returns the beat it ends on. */
  private stopSongAt(when: number): void {
    const ctx = AudioEngine.get().ctx;
    for (const p of this.playing) {
      if (p.when >= when - 0.001) {
        p.g.gain.cancelScheduledValues(ctx.currentTime);
        p.g.gain.setValueAtTime(0, ctx.currentTime);
        try {
          p.src.stop(ctx.currentTime + 0.01);
        } catch {
          /* (already stopped) */
        }
      } else if (p.end > when) {
        p.g.gain.cancelScheduledValues(when - 0.03);
        p.g.gain.setValueAtTime(1, when - 0.03);
        p.g.gain.linearRampToValueAtTime(0, when + 0.03);
        try {
          p.src.stop(when + 0.05);
        } catch {
          /* (already stopped) */
        }
      }
    }
  }

  /** The end of the piece playing now (or of the next bar if nothing is), in beats. */
  private musicEndsAt(b: number): number {
    const now = AudioEngine.get().ctx.currentTime;
    const cur = this.playing.filter((p) => p.when <= now + 0.02 && p.end > now);
    if (!cur.length) return Math.ceil(b / 2) * 2 + 2;
    return Math.round((Math.max(...cur.map((p) => p.end)) - this.t0) / this.spb);
  }

  private stopSong(): void {
    const ctx = AudioEngine.get().ctx;
    for (const p of this.playing) {
      p.g.gain.cancelScheduledValues(ctx.currentTime);
      p.g.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
      try {
        p.src.stop(ctx.currentTime + 0.4);
      } catch {
        /* (already stopped) */
      }
    }
  }

  private enterDome(): void {
    if (this.inDome) return;
    this.inDome = true;
    // (Tick steps onto the ring where he came up: the tower turns to put him at the front)
    this.gTheta = (this.tick.x - 640) / R_T;
    this.tick.x = 640;
    // the song: "Up here... the top. Don't touch the glass." straight after the last climbing verse
    // (or its break) has finished, so the music never breaks off; only if Tick got up here well
    // before the song did does it jump to "Up here..." on the next bar
    this.introEnd = 1e9; // (he sleeps in his chair until then; startInterlude sets it)
    if (!this.song || this.seg.v < NC - 1 || this.seg.kind === 'intro') {
      this.stopSong();
      this.songLines.length = 0;
      this.songEvents = [];
      this.startInterlude(NC, Math.ceil(this.beat / 2) * 2 + 2, INTERLUDE_TOP.line, []);
    }
    this.lhAng = this.gTheta;
    this.kAng = this.gTheta + 1.05;
    this.kAngPrev = this.kAng;
    this.chairAng = this.kAng;
    this.gv = -1;
    this.gDone = 0;
    this.panes = Array.from({ length: PANES }, () => ({ crank: 0, openAt: -99 }));
    this.gAtk = [];
    this.gBalls = [];
    this.gWaves = [];
    this.gDrops = [];
    this.gusts = [];
    this.kCool = 0;
    this.checkpoint = { x: 640, y: this.topY, name: 'the gallery' };
    // (the whole climb below is out of sight from up here: stop drawing it)
    const pooled = new Set([...this.pool.values()].flat());
    for (const o of this.children.list as (Phaser.GameObjects.GameObject & { y?: number; scrollFactorY?: number; setVisible?: (v: boolean) => unknown })[]) {
      if (o.type !== 'Image' || pooled.has(o as Phaser.GameObjects.Image) || o.scrollFactorY !== 1 || o.y === undefined) continue;
      if (o.y > this.topY + 900 && o.setVisible) o.setVisible(false);
    }
    this.hits = 0;
    this.tideBase = this.tide = this.topY + 2000;
    this.gFlash = 0.7;
    this.say('THE LAMP GALLERY\nhe has boarded up his lamp', 3);
    sfx('bell');
  }

  /** A new verse of the fight: its two shutters glow (the last verse: he gives in). */
  private gallerySetVerse(k: number): void {
    this.gv = k;
    for (const p of PANE_GOALS[k]) if (this.panes[p]) this.panes[p].crank = 0;
    if (k === 0 && !this.gSaid.has('crank')) {
      this.gSaid.add('crank');
      this.say('C on the beat at a glowing shutter: four turns of its crank\nopen two each verse  ·  the arrows point the way', 4.5);
    }
    if (k === GALLERY.length - 1) this.say('"...Then light it, lad."', 2.5);
  }

  private onGallery(): boolean {
    return this.tick.onGround && this.tick.y > this.topY - 6;
  }

  private updateGallery(b: number, prev: number, parry: number | null, dt: number): void {
    this.updateDread(b, prev);
    if (this.p2 !== 'none') return this.updateShadow(b, prev, parry, dt);
    const tk = this.tick;
    const T = this.gTheta;
    const k = Math.max(0, Math.min(this.gv, 4));
    if (b >= this.introEnd && prev < this.introEnd) {
      // up he gets: the chair creaks and rocks on without him
      sfx('land');
      const p = this.ringPt(this.kAng, R_K);
      for (const d of [-1, 1]) this.puff('fxDust', p.x + d * 50, p.y - 10, 60, 0.5, { vx: d * 80, vy: -30, grow: 0.8, depth: p.c < 0 ? 13 : 49 });
    }
    // ── the shutters: C on the beat at a glowing one turns its crank (off the beat it slips back) ──
    const goals = this.gv >= 0 ? PANE_GOALS[this.gv] : [];
    const at = goals.find((p) => this.panes[p].openAt < 0 && Math.abs(wrapA(this.paneAng(p) - T)) < 0.15);
    if (parry !== null && at !== undefined && this.onGallery()) {
      const P = this.panes[at];
      // (a little looser than a jump: four turns in a row with him on your heels)
      if (this.onBeat(parry, 1.3)) {
        P.crank++;
        sfx('tick');
        sfx('onBeat');
        tk.accent();
        const c = this.ringPt(this.paneAng(at), R_G + 6);
        this.puff('fxFlash', c.x, this.gy(640) - 60, 60, 0.22, { grow: 0.9, spin: 3, depth: 52 });
        if (P.crank >= 4) {
          P.openAt = b;
          this.lhJoyAt = b;
          sfx('bell');
          this.cameras.main.shake(160, 0.004);
          this.gFlash = 0.35;
          this.keeperHurtAt = b;
          if (goals.every((p) => this.panes[p].openAt >= 0)) {
            this.gDone = this.gv + 1;
            if (this.gv >= GALLERY.length - 1) this.startShadow(b);
            else {
              this.keeperStagger = b;
              this.gAtk = this.gAtk.filter((a) => a.beat < b);
              this.kCool = Math.ceil(b) + 4;
              this.say(['"No... not the light!"', '"Shut them! Shut them, lad!"', '"It burns... it burns my eyes!"', '"Why won\'t you let me be?"', '"...She\'s not coming. She never comes."'][this.gv], 2.4);
            }
          }
        }
      } else {
        P.crank = Math.max(0, P.crank - 1);
        sfx('boing');
        if (!this.gSaid.has('slip')) {
          this.gSaid.add('slip');
          this.say('ON THE BEAT! off the beat the crank slips back', 2);
        }
      }
    }
    // ── the keeper: he walks the ring after Tick and swings his lantern when he is close ──
    const fighting = b >= this.introEnd && this.gv < GALLERY.length - 1 && this.state === 'play';
    const busy = this.gAtk.some((a) => (a.kind === 'sneak' && b >= a.beat - 2 && b < a.beat) || (a.kind === 'stomp' && b >= a.beat - 2 && b < a.beat + 0.5) || (a.kind === 'sweep' && b >= a.beat - 1 && b < a.beat + 0.6));
    if (busy) this.kSpd = 0;
    if (fighting && !busy && b - this.keeperStagger > 2) {
      const d = wrapA(T - this.kAng);
      const speed = [0.34, 0.38, 0.46, 0.4, 0.54][k];
      const want = Math.abs(d) > 0.42 ? Math.sign(d) * speed : 0;
      this.kSpd += (want - this.kSpd) * Math.min(1, dt * 5);
      this.kAng += this.kSpd * dt;
      if (want) this.kDir = Math.sign(d);
      else if (b >= this.kCool) {
        const hit = Math.ceil(b) + 1;
        this.gAtk.push({ kind: 'sweep', beat: hit, judged: false });
        this.kCool = hit + [3, 3, 2, 2.5, 2][k];
      }
    }
    for (const a of this.gAtk) {
      if (a.kind === 'sneak' && b >= a.beat - 2) {
        if (a.from === undefined) {
          // round the back of the lamp room, to come at Tick from his other side
          const side = Math.sign(wrapA(this.kAng - T)) || 1;
          const target = T - side * 0.45;
          let dA = wrapA(target - this.kAng);
          dA -= Math.PI * 2 * Math.sign(dA || 1);
          a.from = this.kAng;
          a.to = this.kAng + dA;
          this.kDir = Math.sign(dA);
          this.gAtk.push({ kind: 'sweep', beat: a.beat + 1, judged: false });
          if (!this.gSaid.has('sneak')) {
            this.gSaid.add('sneak');
            this.say('WHERE DID HE GO?...', 1.6);
          }
        }
        if (b < a.beat) {
          const f = (b - (a.beat - 2)) / 2;
          this.kAng = a.from + (a.to! - a.from) * (f * f * (3 - 2 * f));
        } else if (!a.judged) {
          a.judged = true;
          this.kAng = a.to!;
        }
      }
      if (a.kind === 'sweep' && !a.judged && b >= a.beat) {
        a.judged = true;
        sfx('whistle');
        const p = this.ringPt(this.kAng, R_K);
        for (let n = 0; n < 4; n++) this.puff('fxDust', p.x + (640 - p.x) * 0.5 + (n - 1.5) * 50, this.gy(640) - 16, 60, 0.4, { vx: Math.sign(640 - p.x) * 120, vy: -20, grow: 0.9 });
        // (low, along the boards: jump it)
        if (Math.abs(wrapA(T - this.kAng)) < 0.62 && tk.y > this.topY - 40) this.hurt();
      }
      if (a.kind === 'stomp' && !a.judged && b >= a.beat) {
        a.judged = true;
        sfx('bigCrash');
        this.cameras.main.shake(380, 0.012);
        if (this.onGallery()) this.hurt();
      }
    }
    this.gAtk = this.gAtk.filter((a) => b < a.beat + 1);
    // ── what the song brings: the ghost ship's cannon, a sea over the rail, his tears off the roof ──
    for (const q of this.gBalls) {
      if (Number.isNaN(q.ang) && b >= q.launch) {
        q.ang = T;
        sfx('crash');
        if (!this.gSaid.has('ship')) {
          this.gSaid.add('ship');
          this.say('THE GHOST SHIP! get out from under it', 1.8);
        }
      }
      if (!q.judged && b >= q.arrive) {
        q.judged = true;
        sfx('bigCrash');
        const p = this.ringPt(q.ang, R_T);
        if (p.c > 0) {
          this.puff('fxFlash', p.x, p.y - 30, 150, 0.3, { grow: 1, spin: 2, depth: 55 });
          this.puff('fxSmoke', p.x, p.y - 60, 110, 0.9, { vy: -60, grow: 0.9, depth: 55 });
        }
        if (Math.abs(wrapA(T - q.ang)) * R_T < 64) this.hurt();
      }
    }
    this.gBalls = this.gBalls.filter((q) => b < q.arrive + 0.5);
    for (const q of this.gWaves) {
      if (Number.isNaN(q.ang) && b >= q.beat - 2) q.ang = T;
      if (!q.judged && b >= q.beat) {
        q.judged = true;
        sfx('crash');
        this.cameras.main.shake(240, 0.007);
        if (Math.abs(wrapA(T - q.ang)) < 0.3) this.hurt();
      }
    }
    this.gWaves = this.gWaves.filter((q) => b < q.beat + 1);
    for (const q of this.gDrops) {
      if (Number.isNaN(q.ang) && b >= q.beat - 2) {
        // (the three of one sob: to his right, his left, then right where he stands)
        const i = this.gDrops.filter((o) => o.beat < q.beat && o.beat > q.beat - 1.2).length;
        q.ang = T + [0.24, -0.24, 0][i % 3];
      }
      if (!q.judged && b >= q.beat) {
        q.judged = true;
        sfx('pop');
        const p = this.ringPt(q.ang, R_T);
        if (p.c > 0) this.puff('fxSplash2', p.x, p.y - 10, 70, 0.4, { depth: 55 });
        if (Math.abs(wrapA(T - q.ang)) * R_T < 46) this.hurt();
      }
    }
    this.gDrops = this.gDrops.filter((q) => b < q.beat + 0.6);
    // the wind round the lamp room
    const gu = this.gust(b);
    if (gu.push) {
      tk.x += gu.dir * 150 * dt;
      if (!this.gSaid.has('gust')) {
        this.gSaid.add('gust');
        this.say('THE WIND!', 1.4);
      }
    }
    if (fighting && Math.floor(prev / 32) !== Math.floor(b / 32) && this.seg.kind === 'break') this.say(['"I should have gone aboard..."', '"Too old now, lad... too afraid."', '"Who kept the light for me?"'][k % 3], 2.2);
  }

  /** The storm and the fear: thunder now and then on a bar (the lightning shows, for an instant,
   *  something huge in the clouds), and on the last hit a heartbeat under the music. */
  private galBolt = -99;
  private updateDread(b: number, prev: number): void {
    if (this.p2 === 'boat' || this.state === 'won') return;
    const e = AudioEngine.get();
    if (Math.floor(prev) !== Math.floor(b)) {
      const n = Math.floor(b);
      if (n % 8 === 6 && (n * 7919) % 3 !== 0 && b > this.introEnd) {
        this.galBolt = n;
        S.crash(e.sfx, e.ctx.currentTime, 2.2);
        S.tuba(e.sfx, e.ctx.currentTime + 0.05, 26, 1.4, 0.6);
      }
      if (this.hits >= 2 && !Game.invincible && this.state === 'play') {
        S.kick(e.sfx, e.ctx.currentTime, 0.9);
        S.kick(e.sfx, e.ctx.currentTime + 0.17, 0.55);
      }
    }
  }

  /** The song's words out on the gallery: set up the moment they are planned (with their warning). */
  private galleryEvent(kind: SongEvent, beat: number): void {
    const keeperBusy = (w: number) => this.gAtk.some((a) => a.kind !== 'sweep' && Math.abs(a.beat - w) < 3.5);
    switch (kind) {
      case 'stomp':
      case 'sneak':
        // (not while he is still getting out of his chair)
        if (!keeperBusy(beat) && this.gv < GALLERY.length - 1 && beat - 2.5 >= this.introEnd) {
          this.gAtk.push({ kind, beat, judged: false });
          this.gAtk = this.gAtk.filter((a) => a.kind !== 'sweep' || Math.abs(a.beat - beat) > 2.5);
        }
        break;
      case 'cannon':
        if (!this.gBalls.some((q) => Math.abs(q.arrive - beat) < 1.5)) this.gBalls.push({ ang: NaN, launch: beat - 2, arrive: beat, judged: false });
        break;
      case 'wave':
        if (!this.gWaves.some((q) => Math.abs(q.beat - beat) < 2)) this.gWaves.push({ ang: NaN, beat, judged: false });
        break;
      case 'tears':
        if (!this.gDrops.some((q) => Math.abs(q.beat - beat) < 1.6)) for (const d of [0, 0.5, 1]) this.gDrops.push({ ang: NaN, beat: beat + d, judged: false });
        break;
      case 'gust':
        this.gusts.push({ beat, dir: Math.floor(beat) % 2 ? 1 : -1 });
        break;
    }
  }

  /** A drawn effect that lives for a moment (dust, smoke, flashes, splashes): drawn in drawFx. */
  private puff(key: string, x: number, y: number, w: number, life: number, o: { vx?: number; vy?: number; grow?: number; spin?: number; rot?: number; flip?: boolean; depth?: number; alpha?: number } = {}): void {
    this.fxp.push({ key, x, y, w, life, t: 0, vx: o.vx ?? 0, vy: o.vy ?? 0, grow: o.grow ?? 0.6, spin: o.spin ?? 0, rot: o.rot ?? 0, flip: !!o.flip, depth: o.depth ?? 49, alpha: o.alpha ?? 1 });
  }

  // ───────────────────────── part two: his shadow, then the boat ─────────────────────────
  // When the lamp is lit his shadow tears itself away from him: the part of him that will not
  // stop waiting, a giant in the storm clouds that the lamp itself throws. Tick fights it with the
  // light: facing it, C on the beat throws the lamp's beam at it. It glides round the tower
  // through the clouds (run round the gallery to face it), slams its hands down on the gallery,
  // sweeps the boards, and rains the memories of the climb (its calendar pages). Beaten, it
  // breaks up on the swell of the song's release; "There... a sail. She's answering." and he goes
  // down to his boat: Tick and he row out to her sail on the beat while the song ends.

  private p2: 'none' | 'shadow' | 'free' | 'boat' = 'none';
  private shAng = 0;
  private shGlide: { at: number; from: number; to: number } | null = null;
  private shHp = 0;
  private shHitAt = -99;
  private shMissAt = -99;
  private shFree = 0;
  private shAtk: { kind: 'slam' | 'sweep' | 'pages'; beat: number; ang: number; judged: boolean }[] = [];
  private shNext = 0;
  private shN = 0;
  private shStage = 0;
  private p2Next = 0;
  private p2Start = 0;
  private freeAt = 0;
  private outroBeat = 0;
  private boatAt = 0;
  private boatEnd = 0;
  private boatPull = -99;
  private boatSplash = -99;
  private boatHop = -99;
  private rowGood = 0;
  private rowAll = 0;
  private rowWaves: { beat: number; judged: boolean }[] = [];
  private kHandScr = [0, 1].map(() => ({ x: 0, y: 0 }));
  private boatNear!: Phaser.GameObjects.TileSprite;
  private static readonly SH_HP = 12;

  /** The file time and seconds-a-beat of the release (the instrumental after the last verse). */
  private releaseAt(): { at: number; spbFile: number } | null {
    const S = this.song;
    if (!S) return null;
    const last = S.verses[S.verses.length - 1];
    return { at: last.at + last.dur, spbFile: last.dur / last.beats };
  }

  private startShadow(b: number): void {
    this.p2 = 'shadow';
    // (the verse or break playing finishes; the shadow's music follows on from it)
    this.p2Next = this.musicEndsAt(b);
    this.stopSongAt(this.t0 + this.p2Next * this.spb);
    this.songLines.length = 0;
    this.songEvents = [];
    this.gAtk = [];
    this.gBalls = [];
    this.gWaves = [];
    this.gDrops = [];
    this.gusts = [];
    this.p2Start = Math.ceil(b);
    this.shAng = this.gTheta + 0.8; // (it rises behind the lamp room, beside her face)
    this.shGlide = null;
    this.shHp = TowerScene.SH_HP;
    this.shStage = 0;
    this.shAtk = [];
    this.shN = 0;
    this.shNext = this.p2Start + 6;
    this.checkpoint = { x: 640, y: this.topY, name: 'the shadow' };
    this.hits = 0;
    this.keeperStagger = b;
    sfx('bigCrash');
    this.cameras.main.shake(500, 0.01);
    this.say('"NO! You\'ll not take my waiting from me!"', 3);
    this.time.delayedCall(Math.round(5 * this.spb * 1000), () => {
      if (this.p2 === 'shadow') this.say('HIS SHADOW! the lamp shines where you look:\nwalk round until its beam is on him, then C on the beat', 4.5);
    });
  }

  private startFree(b: number): void {
    this.p2 = 'free';
    this.freeAt = b;
    this.shAtk = [];
    this.songLines.length = 0;
    // the song again from the swell of its release, then its ending ("There... a sail"), on the
    // next bar, the fight's music fading into it
    const R = this.releaseAt();
    const S = this.song;
    const start = Math.ceil(b / 2) * 2 + 2;
    this.stopSongAt(this.t0 + start * this.spb);
    this.outroBeat = start + 8;
    if (S && R) {
      const buf = this.songBufs.get(S.file);
      const from = S.outro.at - 8 * R.spbFile;
      if (buf) this.playPiece(S.file, this.t0 + start * this.spb, from, (buf.duration - from) * (this.spb / R.spbFile), R.spbFile / this.spb);
      const ob = (t: number) => this.outroBeat + (t - S.outro.at) / R.spbFile;
      this.songLines.push(
        ...expandLyrics([
          { beat: ob(318.95), text: "There... a sail. She's answering.", length: (323.6 - 318.95) / R.spbFile },
          { beat: ob(326.17), text: "I'm coming, love... I'm coming down.", length: (331 - 326.17) / R.spbFile },
        ] as never),
      );
      this.boatEnd = ob(352.6);
    } else {
      sfx('victory');
      this.boatEnd = this.outroBeat + 40;
    }
    this.boatAt = this.outroBeat + 13; // ("I'm coming down": down to the boat)
    sfx('bigCrash');
    this.gFlash = 0.8;
    this.say('"...Thank you, lad."', 2.5);
  }

  /** The music of part two: the release going round while the shadow lives. */
  private planP2(b: number): void {
    if (this.p2 !== 'shadow' || !this.song) return;
    // (the lamp-room dirge of the gallery's 4th and 5th verses, without the voice, round and round:
    // 51 beats, so the loop is long enough not to be heard as one)
    const V = this.song.verses;
    const a = V[NC + 3];
    const z = V[NC + 4];
    const beats = a.beats + z.beats;
    while (this.p2Next - b < 6) {
      this.playPiece(this.song.loopFile, this.t0 + this.p2Next * this.spb, a.at, beats * this.spb, 1);
      this.p2Next += beats;
    }
  }

  private updateShadow(b: number, prev: number, parry: number | null, dt: number): void {
    const tk = this.tick;
    const T = this.gTheta;
    if (this.p2 === 'free' || this.p2 === 'boat') {
      if (this.p2 === 'free' && b >= this.boatAt) this.startBoat(b);
      if (this.p2 === 'boat') this.updateBoat(b, prev, parry);
      return;
    }
    if (b < this.p2Start) return;
    // it glides round the tower through the clouds every 8 beats (faster as it weakens)
    const every = [8, 6, 5][this.shStage];
    if (!this.shGlide && Math.floor((b - this.p2Start) / every) !== Math.floor((prev - this.p2Start) / every) && b > this.p2Start + 4) {
      const dir = this.shN % 2 ? 1 : -1;
      this.shGlide = { at: Math.ceil(b), from: this.shAng, to: this.shAng + dir * (1.5 + ((this.shN * 37) % 10) / 10) };
      if (!this.gSaid.has('shGlide')) {
        this.gSaid.add('shGlide');
        this.say('IT MOVES ROUND THE TOWER: follow it', 2);
      }
    }
    if (this.shGlide) {
      const f = Phaser.Math.Clamp((b - this.shGlide.at) / 2, 0, 1);
      this.shAng = this.shGlide.from + (this.shGlide.to - this.shGlide.from) * (f * f * (3 - 2 * f));
      if (f >= 1) this.shGlide = null;
    }
    // the light: facing it, C on the beat
    const facing = Math.abs(wrapA(this.shAng - T)) < 0.32;
    if (parry !== null && b >= this.shFree) {
      if (facing && this.onBeat(parry, 1.3)) {
        this.shHp--;
        this.shHitAt = b;
        this.shFree = b + 0.5;
        sfx('bell');
        sfx('crash');
        this.gFlash = 0.45;
        this.cameras.main.shake(140, 0.004);
        tk.accent();
        if (this.shHp <= 0) {
          this.startFree(b);
          return;
        }
        const stage = this.shHp > 8 ? 0 : this.shHp > 4 ? 1 : 2;
        if (stage !== this.shStage) {
          this.shStage = stage;
          this.shAtk = this.shAtk.filter((a) => a.beat < b + 1);
          this.shNext = Math.ceil(b) + 4;
          sfx('bigCrash');
          this.say(['', '"Now, lad! Again!"', '"Let me go... let me GO!"'][stage], 2.4);
        }
      } else {
        this.shMissAt = b;
        this.shFree = b + 0.4;
        sfx('boing');
        if (!facing && !this.gSaid.has('shFace')) {
          this.gSaid.add('shFace');
          this.say('THE BEAM IS NOT ON HIM: walk round to aim it', 2.2);
        }
      }
    }
    // its attacks
    if (b >= this.shNext && this.state === 'play') {
      const seq = ([['slam', 'sweep', 'pages'], ['slam', 'sweep', 'slam', 'pages'], ['sweep', 'slam', 'pages', 'sweep', 'slam', 'slam']] as const)[this.shStage];
      const kind = seq[this.shN % seq.length];
      const at = Math.ceil(b) + 2;
      if (kind === 'pages') for (const d of [0, 0.5, 1]) this.gDrops.push({ ang: NaN, beat: at + d, judged: false });
      else this.shAtk.push({ kind, beat: at, ang: T, judged: false });
      this.shN++;
      this.shNext = at + [4, 3, 2][this.shStage];
    }
    for (const a of this.shAtk) {
      if (a.kind === 'slam' && b < a.beat - 1.2) a.ang = this.gTheta; // (it follows him until the last beat)
      if (!a.judged && b >= a.beat) {
        a.judged = true;
        sfx('bigCrash');
        this.cameras.main.shake(300, 0.01);
        if (a.kind === 'slam' && Math.abs(wrapA(T - a.ang)) < 0.32) this.hurt();
        if (a.kind === 'sweep' && tk.y > this.topY - 40) this.hurt();
      }
    }
    this.shAtk = this.shAtk.filter((a) => b < a.beat + 1);
    // (the pages fall as his tears did)
    for (const q of this.gDrops) {
      if (Number.isNaN(q.ang) && b >= q.beat - 2) {
        const i = this.gDrops.filter((o) => o.beat < q.beat && o.beat > q.beat - 1.2).length;
        q.ang = T + [0.24, -0.24, 0][i % 3];
      }
      if (!q.judged && b >= q.beat) {
        q.judged = true;
        sfx('pop');
        if (Math.abs(wrapA(T - q.ang)) * R_T < 46) this.hurt();
      }
    }
    this.gDrops = this.gDrops.filter((q) => b < q.beat + 0.6);
    void dt;
  }

  /** The shadow in the clouds, its hands, and the light thrown at it. */
  private drawShadow(t: number, rimY: number): void {
    const b = this.beat;
    if (this.p2 === 'none' || this.p2 === 'boat') return;
    const dissolve = this.p2 === 'free' ? Phaser.Math.Clamp((b - this.freeAt) / 4, 0, 1) : 0;
    const rise = Phaser.Math.Clamp((b - this.p2Start + 4) / 4, 0, 1);
    if (dissolve >= 1) return;
    const f = wrapA(this.shAng - this.gTheta);
    const c = Math.cos(f);
    const hit = Math.max(0, 1 - (b - this.shHitAt) / 0.6);
    const size = (0.55 + 0.45 * (this.shHp / TowerScene.SH_HP)) * (1 - dissolve * 0.3);
    const x = 640 + Math.sin(f) * 620;
    const y = this.gy(10) + (1 - rise) * 500 + Math.sin(b * Math.PI * 0.5) * 8;
    const a = (0.35 + 0.6 * Math.max(0, c)) * rise * (1 - dissolve);
    const tint = 0x0a0604;
    if (c > -0.3) {
      // the lamp behind the tower lights the clouds round it, so it stands out black against them
      this.spr('glow', x, y + 120, 900 * size, { alpha: a * 0.9, depth: -0.7, add: true, tint: 0xffd9a0 });
      // its body: his coat and his head, black as the storm, frayed into smoke at the edges
      const s = 2.6 * size * (1 - hit * 0.08);
      const laugh = b - this.lhHurtAt < 1.5;
      const head = hit > 0 ? 'hScared' : laugh ? 'hLaugh' : this.shStage === 2 ? 'hShout' : 'hGrit';
      this.spr('kVest', x, y + 330 * s, 210 * s, { oy: 1, tint, alpha: a, depth: -0.6, sy: 0.81 });
      // (a rim of lamplight round it: the head drawn a little bigger in light, then black over it)
      this.spr(head, x + Math.sin(b * 2) * 4, y + 60 * s, 170 * s * 1.05, { oy: 0.56, tint: 0xffcf8a, alpha: a * 0.7, depth: -0.56, rot: Math.sin(b * Math.PI * 0.5) * 0.06, flip: f > 0, add: true });
      this.spr(head, x + Math.sin(b * 2) * 4, y + 60 * s, 170 * s, { oy: 0.56, tint, alpha: a * (0.88 + 0.12 * Math.sin(t * 23)), depth: -0.55, rot: Math.sin(b * Math.PI * 0.5) * 0.06, flip: f > 0, sx: 1 + Math.sin(t * 5.3) * 0.05, sy: 1 - Math.sin(t * 5.3) * 0.04 });
      // two burning eyes
      for (const d of [-1, 1]) this.spr('glow', x + d * 24 * s, y + 34 * s, 46 * s * (1 + hit), { alpha: Math.min(1, a * 1.8), depth: -0.5, add: true, tint: 0xffe0a0 });
      for (let n = 0; n < 6; n++) {
        const ang = (n / 6) * Math.PI * 2 + t * 0.4;
        this.spr('fxSmoke', x + Math.cos(ang) * 150 * s, y + 140 * s + Math.sin(ang) * 120 * s, 120 * s, { tint, alpha: a * 0.6, depth: -0.62, rot: ang });
      }
      // the light striking it
      if (hit > 0 && c > 0.5) {
        const lx = 640;
        const ly = this.gFy - 250;
        this.spr('fxBeam', (lx + x) / 2, (ly + y + 60) / 2, Math.hypot(x - lx, y + 60 - ly) * 1.2, { rot: Math.atan2(y + 60 - ly, x - lx) - Math.PI / 4, alpha: hit, depth: 32, add: true });
        this.spr('fxBurst', x, y + 60, 300 * hit, { alpha: hit, depth: 32.1, add: true, rot: t * 3 });
      }
    }
    // the chains of fog from its hands to him (gone when it is beaten)
    const kp = this.ringPt(this.kAng, R_K);
    if (c > -0.2 && dissolve === 0) {
      const g = this.gG.rail;
      g.lineStyle(10, 0x140d08, 0.35 * rise).lineBetween(x, y + 200, kp.x, kp.y - 200);
    }
    // its hands: a slam (a giant hand comes down where Tick is) and a sweep along the boards
    for (const q of this.shAtk) {
      const d = q.beat - b;
      const p = this.ringPt(q.ang, R_T);
      if (q.kind === 'slam' && p.c > 0) {
        const down = Phaser.Math.Clamp(1 - d / 2, 0, 1);
        const hy = this.gy(-120) + (p.y - 30 - this.gy(-120)) * Math.pow(down, 3);
        this.gG.rail.fillStyle(0x0d0805, 0.2 + down * 0.4).fillEllipse(p.x, p.y, 0.64 * R_T * p.c, 46);
        if (d > -0.6) this.spr('kGloveOpen', p.x, hy, 230, { oy: 0.9, tint, alpha: 0.85, depth: 58, rot: Math.PI, sy: 1.1 });
      }
      if (q.kind === 'sweep') {
        // from the side it stands on, low over the boards, arriving on the beat
        const side = Math.sign(Math.sin(f)) || 1;
        const k = Phaser.Math.Clamp(1 - d / 2, 0, 1.3);
        const hx = 640 + side * (700 - k * 700);
        if (d > -0.5) this.spr('kGloveOpen', hx, this.gy(600), 200, { tint, alpha: 0.85, depth: 58, rot: side * Math.PI / 2, flip: side > 0 });
        if (d > 0 && d < 2) this.gG.rail.fillStyle(0x0d0805, 0.25).fillRect(0, this.gy(625), 1280, 22);
      }
    }
    // the calendar pages falling (its memories)
    for (const q of this.gDrops) {
      if (Number.isNaN(q.ang)) continue;
      const ff = Phaser.Math.Clamp(1 - (q.beat - b) / 1.2, 0, 1);
      const p = this.ringPt(q.ang, R_T);
      if (p.c <= 0) continue;
      this.spr('fxTarget', p.x, p.y, 70, { alpha: 0.3 + ff * 0.5, depth: 47.5, sy: 0.35 });
      this.spr('page', p.x + Math.sin(b * 6 + q.beat) * 20, rimY - 40 + (p.y - rimY + 20) * ff, 44, { depth: 56, rot: Math.sin(b * 5 + q.beat) * 0.6 });
    }
    // which way to it
    if (this.p2 === 'shadow' && Math.abs(f) > 1.0) {
      const side = Math.sign(f);
      const ax = 640 + side * 560;
      const ay = this.gy(300) + Math.sin(b * Math.PI) * 4;
      this.gG.rail.fillStyle(0x15100b, 1).fillTriangle(ax + side * 30, ay, ax - side * 10, ay - 26, ax - side * 10, ay + 26);
      this.gG.rail.fillStyle(0xffe0a0, 1).fillTriangle(ax + side * 22, ay, ax - side * 4, ay - 18, ax - side * 4, ay + 18);
    }
  }

  // ── the boat: down at the foot of the tower, the two of them row out to her sail ──

  private startBoat(b: number): void {
    this.p2 = 'boat';
    this.boatAt = b;
    this.rowGood = 0;
    this.rowAll = 0;
    this.boatPull = -99;
    this.boatSplash = -99;
    this.boatHop = -99;
    // the waves come on the beats of the last line and through the end
    this.rowWaves = [];
    for (let w = Math.ceil(b) + 6; w < this.boatEnd - 4; w += 7) this.rowWaves.push({ beat: w, judged: false });
    this.gFlash = 1;
    this.tick.x = 640;
    this.tick.y = this.topY - 4;
    this.tick.vx = 0;
    this.tick.vy = 0;
    this.time.delayedCall(Math.round(this.spb * 2000), () => {
      if (this.p2 === 'boat') this.say('ROW! C on every beat  ·  Z over the big waves', 3.5);
    });
  }

  private updateBoat(b: number, prev: number, parry: number | null): void {
    const tk = this.tick;
    if (parry !== null && this.state === 'play') {
      this.rowAll++;
      if (this.onBeat(parry, 1.3)) {
        this.rowGood++;
        this.boatPull = b;
        sfx('tick');
        tk.accent();
      } else {
        this.boatSplash = b;
        sfx('boing');
      }
    }
    for (const w of this.rowWaves) {
      if (!w.judged && b >= w.beat) {
        w.judged = true;
        if (tk.y < this.topY - 20) {
          this.boatHop = b;
          sfx('jumpBeat');
        } else {
          this.boatSplash = b;
          sfx('crash');
          this.cameras.main.shake(200, 0.006);
        }
      }
    }
    if (b >= this.boatEnd && prev < this.boatEnd) this.win();
  }

  /** Down on the sea: the lighthouse behind them lit up, her sail ahead, their boat between. */
  private drawBoat(t: number): void {
    const b = this.beat;
    for (const g of Object.values(this.gG)) g.clear();
    this.lhG.clear();
    const prog = Phaser.Math.Clamp((b - this.boatAt) / Math.max(1, this.boatEnd - this.boatAt), 0, 1);
    const surge = Math.max(0, 1 - (b - this.boatPull) / 0.8);
    const sea = this.gy(505);
    // the sea all round, moving past them (faster on a good pull)
    this.farSea.setVisible(true).setY(455).setDisplaySize(1280, 265).setDepth(40);
    this.farSea.tilePositionX += 2 + surge * 6;
    this.boatNear.setVisible(true);
    this.boatNear.tilePositionX += 5 + surge * 10;
    this.boatNear.setY(this.gy(668) + Math.sin(b * Math.PI) * 4);
    // the lighthouse behind them, getting smaller, its light sweeping the sea
    const lx = 220 - prog * 160;
    const lh = 470 - prog * 140;
    this.spr('lighthouse', lx, sea + 20, lh * 0.55, { oy: 1, depth: 41 });
    const ang = b * (Math.PI / 4);
    const top = { x: lx, y: sea + 20 - lh * 0.95 };
    this.spr('glow', top.x, top.y, 140 + Math.pow(Math.max(0, Math.cos(ang)), 6) * 200, { alpha: 0.8, depth: 41.1, add: true });
    if (Math.cos(ang) > -0.2) {
      const ex = top.x + Math.cos(ang) * 900;
      this.spr('fxBeam', (top.x + ex) / 2, top.y + 30, 900, { rot: Math.atan2(30, ex - top.x) - Math.PI / 4, alpha: 0.35 * Math.max(0, Math.cos(ang)), depth: 41.2, add: true });
    }
    // her sail ahead, nearer and nearer, its lantern answering on the beat
    const sx = 1180 - prog * 260;
    const sh = 150 + prog * 220;
    const bob = Math.sin(b * Math.PI * 0.5) * 0.04;
    this.spr('herSail', sx, sea + 40 + prog * 60, sh * (483 / 567), { oy: 1, depth: 42 + prog * 5, rot: bob });
    const blink = Math.pow(1 - (b % 1), 3);
    const lan = { x: sx + (400 - 241) * (sh / 567), y: sea + 40 + prog * 60 - (567 - 150) * (sh / 567) };
    this.spr('glow', lan.x, lan.y, 50 + blink * 70 + prog * 40, { alpha: 0.5 + blink * 0.5, depth: 47.9, add: true });
    // their boat, rocking on the swell; he rows facing back to his lighthouse, Tick in the bow
    const by = this.gy(650) + Math.sin(b * Math.PI) * 5 - surge * 3;
    const rock = Math.sin(b * Math.PI * 0.5) * 0.04 + (b - this.boatSplash < 0.6 ? Math.sin(b * 40) * 0.05 : 0);
    this.spr('kBoat', 590, by, 430, { oy: 0.62, rot: rock, depth: 52 });
    // him: sitting on the thwart, the oars in his hands
    this.keeperX = 470;
    this.kGround = by + 10;
    this.keeperFace = -1;
    this.kXf = { ax: 470, ay: by + 10, s: 0.6, dz: 0 };
    for (const [g, d] of [[this.legsG, 46.1], [this.armsG, 46.25], [this.armsFrontG, 46.905]] as const) g.setScale(0.6).setPosition(470 * 0.4, (by + 10) * 0.4).setDepth(d);
    this.drawKeeper(t, b);
    this.kXf = null;
    // the oars: from his hands over the gunwale into the sea; the blades bite on the pull
    const pullK = Math.max(0, 1 - (b - this.boatPull) / 0.9);
    for (const i of [0, 1]) {
      const h = this.kHandScr[i];
      const side = i === 0 ? 1 : -1; // (his right hand is on the screen's right: he faces us)
      const pivot = { x: 470 + side * 120, y: by - 22 };
      const blade = { x: 470 + side * (250 - pullK * 60), y: by + 30 + pullK * 18 };
      const g = this.gG.rail;
      g.lineStyle(9, 0x15100b, 1).lineBetween(h.x, h.y, blade.x, blade.y);
      g.lineStyle(5, 0x8a6a44, 1).lineBetween(h.x, h.y, blade.x, blade.y);
      g.fillStyle(0x15100b, 1).fillEllipse(blade.x, blade.y, 54, 20);
      g.fillStyle(0x8a6a44, 1).fillEllipse(blade.x, blade.y, 46, 13);
      void pivot;
      if (pullK > 0.7 && Math.random() < 0.3) this.puff('fxSplash', blade.x, blade.y, 50, 0.35, { depth: 61 });
    }
    // the waves coming at the bow: a crest growing from the right, arriving on its beat
    for (const w of this.rowWaves) {
      const d = w.beat - b;
      if (d < -0.6 || d > 3) continue;
      const k = Phaser.Math.Clamp(1 - d / 3, 0, 1.2);
      const x = 1340 - k * 640;
      this.spr('fxSplash2', x, this.gy(690), 120 + k * 120, { oy: 1, alpha: Math.min(1, 1.6 - k), depth: 62, sy: 0.8 + k * 0.8 });
      if (d > 0 && d < 1) this.spr('fxTarget', 700, this.gy(660), 120, { alpha: 1 - d, depth: 61, sy: 0.4 });
    }
    if (b - this.boatSplash < 0.5) this.puff('fxSplash2', 700, this.gy(640), 140, 0.4, { depth: 63 });
    if (b - this.boatHop < 0.35) this.spr('fxFlash', 640, this.gy(520), 70, { depth: 63, rot: t * 4, alpha: 1 - (b - this.boatHop) / 0.35 });
    // flashes fade (the iris into this scene, the waves)
    this.gFlash = Math.max(0, this.gFlash - 0.025);
    this.flashFx.setAlpha(this.gFlash);
  }

  // ───────────────────────── hits, tries, the end ─────────────────────────

  private hurt(): void {
    if (this.tick.invulnerable > 0 || this.state !== 'play') return;
    if (Game.invincible) {
      // (testing: the hit shows, but costs nothing)
      this.tick.invulnerable = 600;
      sfx('hit');
      return;
    }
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
      if (this.p2 === 'shadow') {
        // the shadow whole again, its music from the top
        this.shHp = TowerScene.SH_HP;
        this.shStage = 0;
        this.shAtk = [];
        this.gDrops = [];
        this.stopSong();
        this.p2Start = this.p2Next = Math.ceil(this.beat / 2) * 2 + 2;
        this.shNext = this.p2Start + 6;
        this.p2Start = Math.ceil(this.beat);
        this.cameras.main.scrollY = Math.min(c.y - 430, -560);
        return;
      }
      // the verse starts again, its music from the top; its shutters boarded up again
      const k = Math.max(0, this.gv);
      for (const p of PANE_GOALS[k]) this.panes[p] = { crank: 0, openAt: -99 };
      this.gDone = Math.min(this.gDone, k);
      this.gAtk = [];
      this.gBalls = [];
      this.gWaves = [];
      this.gDrops = [];
      this.gusts = [];
      this.kAng = this.gTheta + Math.PI; // (he is round the back)
      this.kCool = this.beat + 6;
      this.keeperStagger = -99;
      this.stopSong();
      this.songLines.length = 0;
      this.songEvents = [];
      if (this.gv >= 0) this.startVerse(NC + k, Math.ceil(this.beat / 2) * 2 + 2);
    }
    this.cameras.main.scrollY = Math.min(c.y - 430, -560);
  }

  private win(): void {
    if (this.state !== 'play') return;
    this.state = 'won';
    this.wonAt = this.beat;
    const fromBoat = this.p2 === 'boat';
    if (fromBoat) {
      // (the song is already playing its ending)
    } else if (this.song) {
      // the song's own ending: "They're a sail... she's answering. I'm coming, love."
      const ctx = AudioEngine.get().ctx;
      for (const p of this.playing) {
        p.g.gain.cancelScheduledValues(ctx.currentTime);
        p.g.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      }
      // (from the swell of the release, a few bars before "There... a sail")
      const buf = this.songBufs.get(this.song.file);
      const from = this.song.outro.at - 8 * this.spb;
      if (buf) this.playPiece(this.song.file, ctx.currentTime + 0.2, from, buf.duration - from, 1);
    } else sfx('victory');
    if (!fromBoat) this.time.delayedCall(Math.round(8 * this.spb * 1000), () => this.say('"There... a sail. She\'s answering."', 3));
    const rowed = fromBoat ? `\n\nrowed on the beat: ${this.rowGood} of ${Math.max(this.rowAll, this.rowGood)}` : '';
    // the card waits two bars: first the light goes out across the sea and a sail answers it
    const got = this.bottles.filter((q) => q.got);
    const letter = got.length ? `\n\n${got.length} of ${this.bottles.length} letters found\n${LETTERS[got[got.length - 1].letter]}` : '';
    this.wonCard = `LIGHT IT UP!\n\n"I'm coming, love. I'm coming down."${rowed}${letter}\n\nENTER  climb again   ·   Esc  back`;
    this.gAtk = [];
    this.gBalls = [];
    this.gWaves = [];
    this.gDrops = [];
    this.gusts = [];
    this.songLines.length = 0;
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
    if (this.inDome) {
      if (this.p2 === 'boat') this.drawBoat(t);
      else this.drawGallery(t);
    }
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

  // ── the lighthouse herself ("old girl"): a face on her copper dome, as the train's and the
  // dancer's, eyes, brows and mouth by code and the keeper's twin moustache over her cornice ──
  private lhFace: FaceParams = { ...NEUTRAL };
  private lhG!: Phaser.GameObjects.Graphics;
  private lhInk!: Ink;
  private lhJoyAt = -99;
  private lhBlinkAt = 0;
  private lhHits = 0;
  private lhHurtAt = -99;
  private lhT = 0;
  /** Where her face is painted on the dome (world angle round the tower): towards Tick when he comes up. */
  private lhAng = 0;

  private drawLighthouseFace(t: number, rimY: number, rx: number): void {
    const b = this.beat;
    const dt = Phaser.Math.Clamp(t - this.lhT, 0, 0.05);
    this.lhT = t;
    if (this.hits > this.lhHits) this.lhHurtAt = b;
    this.lhHits = this.hits;
    // what she feels: asleep with him at first; afraid when he stamps or Tick is hit; lit up with
    // joy when a shutter comes open; sad and lonely otherwise, less so the more light she has
    const lit = this.panes.filter((p) => p.openAt >= 0).length / PANES;
    const stomp = this.gAtk.some((a) => a.kind === 'stomp' && a.beat - b < 2 && a.beat - b > -0.6);
    let name = lit > 0.5 ? 'tender' : 'kLonely';
    if (b < this.introEnd - 1) name = 'kSigh';
    else if (this.state === 'won' || this.p2 === 'free') name = 'glee';
    else if (this.p2 === 'shadow') name = b - this.shHitAt < 1.2 ? 'glee' : 'worry';
    else if (b - this.lhJoyAt < 2) name = b - this.lhJoyAt < 0.5 ? 'shock' : 'glee';
    else if (b - this.lhHurtAt < 1.5) name = 'panic';
    else if (stomp) name = 'worry';
    else if (this.gWaves.some((q) => q.beat - b < 2 && q.beat > b)) name = 'worry';
    const p = expression(name);
    p.eye *= 0.95;
    if (b < this.introEnd - 1) p.lidL = p.lidR = 0.9; // (dozing, like him)
    // she watches Tick, and glances at the keeper when he is close to her front
    const kf = wrapA(this.kAng - this.gTheta);
    const lookAtKeeper = Math.cos(kf) > 0.3 && this.gAtk.length > 0;
    p.gazeX = lookAtKeeper ? Phaser.Math.Clamp(Math.sin(kf) * 1.2, -1, 1) : 0;
    p.gazeY = 0.75;
    if (t > this.lhBlinkAt + 0.14 && Math.random() < 0.008) this.lhBlinkAt = t;
    if (t - this.lhBlinkAt < 0.14) p.lidL = p.lidR = 1;
    glideFace(this.lhFace, p, dt);
    // the face is painted on one side of the dome and goes round with the tower: it flattens
    // towards the edges and is gone round the back
    const f = wrapA(this.lhAng - this.gTheta);
    const c = Math.cos(f);
    this.lhG.clear();
    if (c < 0.12) return;
    const S = 1.45;
    const fore = Math.min(1, c * 1.15);
    const cy = rimY - 72 + rx * GK * c * 0.5 + Math.pow(1 - (b % 1), 3) * 2;
    this.lhG.setPosition(640 + Math.sin(f) * rx * 0.72, cy).setScale(S * fore, S).setAlpha(Math.min(1, (c - 0.12) * 5));
    drawFace(this.lhInk, 0, 0, this.lhFace, { plate: 0x2c2219, white: 0xf4ead2, glow: false, eyeY: -18, mouthY: 70, eyeX: 40, noFangs: true });
    // her moustache over the cornice: lifts when she smiles, flaps when she gasps
    const flap = 1 + this.lhFace.open * 0.25;
    this.spr('kStache', 640 + Math.sin(f) * rx * 0.9, rimY - 2 + rx * GK * c - this.lhFace.smile * 8, Math.min(rx * 0.85, 250), { depth: 31.75, sx: fore, sy: 2 - flap, rot: -this.lhFace.skew * 0.05, alpha: Math.min(1, (c - 0.12) * 5) });
  }

  /** A drawing stretched over a box (left, right, top, bottom): a shutter on its pane. */
  private quad(key: string, x1: number, x2: number, y1: number, y2: number, depth: number, o: { alpha?: number; tint?: number; flip?: boolean } = {}): void {
    if (x2 - x1 < 1.5 || y2 - y1 < 1.5) return;
    const im = this.spr(key, (x1 + x2) / 2, y1, x2 - x1, { oy: 0, depth, alpha: o.alpha, tint: o.tint, flip: o.flip });
    im.setScale((x2 - x1) / im.width, (y2 - y1) / im.height);
  }

  /** The gallery round the lamp room, the keeper and everything the song throws, drawn as the tower
   *  turns: the far side first (behind the lamp room, seen through its open panes), then the lamp,
   *  the near panes, the roof, the floor in front and the rail. */
  private drawGallery(t: number): void {
    const b = this.beat;
    const G = this.gG;
    for (const g of Object.values(G)) g.clear();
    const T = this.gTheta;
    const Fy = this.gFy;
    const W = (Math.PI * 2) / PANES;
    // the sea far below turns with the tower
    this.boatNear.setVisible(false);
    this.farSea.setVisible(true);
    this.farSea.tilePositionX = T * 700 + b * 4;
    const lit = this.panes.filter((p) => p.openAt >= 0).length / PANES;
    const won = this.state === 'won' ? Phaser.Math.Clamp((b - this.wonAt) / 3, 0, 1) : 0;
    const openF = (p: { openAt: number }) => (p.openAt < 0 ? 0 : Phaser.Math.Clamp((b - p.openAt) / 0.75, 0, 1));
    // the lens goes round (a turn every 8 beats), its beam through every open pane in turn
    // (the open panes glow and pulse with the beat: no beam turning round, nothing to puzzle over)
    const pulseB = Math.pow(1 - (b % 1), 3);
    const beamOn = (_a: number) => 0.25 + pulseB * 0.35;
    // ── the tower under the gallery: its old stones going down into the storm, round like it ──
    const fl = G.floor;
    const RW = R_G + 60;
    const yb = this.gy(760);
    fl.fillStyle(0x3b2f24, 1).fillRect(640 - RW, Fy, RW * 2, yb - Fy);
    for (let n = 0; n < 16; n++) {
      // (shading round the curve: dark at the edges)
      const u = n / 16;
      const x0 = 640 - RW + u * RW * 2;
      const edge = Math.abs(u + 1 / 32 - 0.5) * 2;
      fl.fillStyle(0x0d0906, Math.pow(edge, 2.2) * 0.75).fillRect(x0, Fy, (RW * 2) / 16 + 1, yb - Fy);
    }
    for (let row = 0, y = Fy + 10; y < yb; row++, y += 24) {
      fl.lineStyle(2, 0x1a120c, 0.8).lineBetween(640 - RW, y, 640 + RW, y);
      for (let j = 0; j < 36; j++) {
        const f = wrapA((j + (row % 2) * 0.5) * ((Math.PI * 2) / 36) - T);
        if (Math.cos(f) < 0.05) continue;
        const x = 640 + RW * Math.sin(f);
        fl.lineBetween(x, y, x, y + 24);
      }
    }
    fl.fillStyle(0x1c140d, 1);
    fl.fillEllipse(640, Fy + 18, R_RAIL * 2 + 10, R_RAIL * 2 * GK + 26);
    fl.fillStyle(0x56432f, 1);
    fl.fillEllipse(640, Fy, R_RAIL * 2, R_RAIL * 2 * GK);
    fl.fillStyle(0x6b5640, 0.5);
    fl.fillEllipse(640, Fy + R_RAIL * GK * 0.45, R_RAIL * 1.5, R_RAIL * GK * 0.9);
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 24) {
      const p1 = this.ringPt(a, R_G);
      const p2 = this.ringPt(a, R_RAIL - 4);
      fl.lineStyle(2, 0x2e2216, 0.75).lineBetween(p1.x, p1.y, p2.x, p2.y);
    }
    // corbels under the front rim
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
      const p = this.ringPt(a, R_RAIL);
      if (p.c < 0.05) continue;
      const w = 22 * (0.4 + 0.6 * p.c);
      fl.fillStyle(0x2a1f15, 1).fillRect(p.x - w / 2, p.y + 14, w, 30);
      fl.fillStyle(0x3d2e20, 1).fillRect(p.x - w / 2 + 2, p.y + 14, w * 0.35, 30);
    }
    // ── the rail: iron posts and two bars, the far half behind the lamp room ──
    const rail = (g: Phaser.GameObjects.Graphics, near: boolean) => {
      const pts: { x: number; y: number }[][] = [[], []];
      for (let a = 0; a <= Math.PI * 2 + 0.001; a += Math.PI / 36) {
        const p = this.ringPt(a, R_RAIL);
        if (p.c >= 0 !== near) {
          if (pts[0].length > 1) {
            g.lineStyle(7, 0x15100b, 1).strokePoints(pts[0]);
            g.lineStyle(2.5, 0x8a6a44, 1).strokePoints(pts[0]);
            g.lineStyle(4, 0x15100b, 1).strokePoints(pts[1]);
          }
          pts[0] = [];
          pts[1] = [];
          continue;
        }
        const h = 74 * (0.78 + 0.22 * p.c);
        pts[0].push({ x: p.x, y: p.y - h });
        pts[1].push({ x: p.x, y: p.y - h * 0.5 });
      }
      if (pts[0].length > 1) {
        g.lineStyle(7, 0x15100b, 1).strokePoints(pts[0]);
        g.lineStyle(2.5, 0x8a6a44, 1).strokePoints(pts[0]);
        g.lineStyle(4, 0x15100b, 1).strokePoints(pts[1]);
      }
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 18) {
        const p = this.ringPt(a, R_RAIL);
        if (p.c >= 0 !== near) continue;
        const h = 74 * (0.78 + 0.22 * p.c);
        const w = 4 + 3 * Math.max(0, p.c);
        g.lineStyle(w, 0x15100b, 1).lineBetween(p.x, p.y, p.x, p.y - h);
        g.lineStyle(1.5, 0x8a6a44, 0.9).lineBetween(p.x - w * 0.2, p.y - 2, p.x - w * 0.2, p.y - h + 2);
      }
    };
    rail(G.far, false);
    rail(G.rail, true);
    // ── the lamp room: twelve panes in brass, each boarded with a storm shutter until cranked open ──
    const yTop = (f: number) => Fy - GLASS_H + R_G * GK * Math.cos(f);
    const yBase = (f: number) => Fy + R_G * GK * Math.cos(f) - 34;
    for (let n = 0; n < PANES; n++) {
      const P = this.panes[n] ?? { crank: 0, openAt: -99 };
      const f1 = wrapA(this.paneAng(n) - W / 2 - T);
      const f2 = f1 + W;
      const fm = f1 + W / 2;
      const near = Math.cos(fm) > 0;
      const o = openF(P);
      if (near) {
        const a1 = Phaser.Math.Clamp(f1, -Math.PI / 2, Math.PI / 2);
        const a2 = Phaser.Math.Clamp(f2, -Math.PI / 2, Math.PI / 2);
        const x1 = 640 + R_G * Math.sin(a1);
        const x2 = 640 + R_G * Math.sin(a2);
        const y1 = yTop(fm);
        const y2 = yBase(fm);
        const shade = 0.55 + 0.45 * Math.cos(fm);
        // the glass (a faint sheen and a streak of reflection) and the lens light behind it
        if (o > 0) {
          G.glass.fillStyle(0xe8dcc0, 0.07).fillRect(x1, y1, x2 - x1, y2 - y1);
          G.glass.fillStyle(0xfff4dc, 0.1).fillRect(x1 + (x2 - x1) * 0.2, y1, (x2 - x1) * 0.12, y2 - y1);
          const on = beamOn(this.paneAng(n));
          this.spr('glow', (x1 + x2) / 2, (y1 + y2) / 2, (x2 - x1) * 1.6 + on * 160, { alpha: (0.25 + on * 0.7) * o, depth: 31.3, add: true });
        }
        // the shutter rolls up as it opens
        if (o < 1) {
          const tint = Phaser.Display.Color.GetColor(Math.round(255 * shade), Math.round(242 * shade), Math.round(225 * shade));
          this.quad('pShutter', x1 + 1, x2 - 1, y1, y1 + (y2 - y1) * (1 - o), 31.2, { tint, flip: n % 2 === 1 });
        }
        // a shutter to open this verse: it glows, its crank on the sill, an arrow on the floor
        const goal = this.gv >= 0 && PANE_GOALS[this.gv].includes(n) && P.openAt < 0;
        if (goal) {
          const pulse = Math.pow(1 - (b % 1), 2);
          this.spr('glow', (x1 + x2) / 2, (y1 + y2) / 2, (x2 - x1) * 1.4, { alpha: (0.3 + pulse * 0.35) * shade, depth: 31.25, add: true });
          const cx = 640 + R_G * Math.sin(fm);
          const cy = y2 + 6;
          const r = 22 * shade;
          const spin = P.crank * (Math.PI / 2);
          G.glass.lineStyle(5, 0x15100b, 1).strokeCircle(cx, cy, r);
          G.glass.lineStyle(2, 0xc9a46a, 1).strokeCircle(cx, cy, r);
          for (let s = 0; s < 4; s++) {
            const a = spin + (s * Math.PI) / 2;
            G.glass.lineStyle(3, 0xc9a46a, 1).lineBetween(cx, cy, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
          }
          G.glass.fillStyle(0xc9a46a, 1).fillCircle(cx + Math.cos(spin) * r, cy + Math.sin(spin) * r, 5);
          // four notches: the turns made
          for (let s = 0; s < 4; s++) G.glass.fillStyle(s < P.crank ? 0xfff0c8 : 0x2a1f15, 1).fillCircle(cx - 27 + s * 18, cy + r + 14, 5);
          const ring = this.ringPt(this.paneAng(n), R_T);
          this.spr('fxTarget', ring.x, ring.y, 120 * shade, { alpha: 0.5 + pulse * 0.4, depth: 47.5, sy: 0.35, rot: t * 0.6 });
        }
      } else {
        // the far panes, seen from inside: the backs of the shutters, or dark glass
        const a1 = Phaser.Math.Clamp(f1 < 0 ? f1 + Math.PI * 2 : f1, Math.PI / 2, (Math.PI * 3) / 2);
        const a2 = Phaser.Math.Clamp((f1 < 0 ? f1 + Math.PI * 2 : f1) + W, Math.PI / 2, (Math.PI * 3) / 2);
        const xa = 640 + R_G * Math.sin(a1);
        const xb = 640 + R_G * Math.sin(a2);
        const x1 = Math.min(xa, xb);
        const x2 = Math.max(xa, xb);
        const y1 = yTop(fm);
        const y2 = yBase(fm);
        G.glassFar.fillStyle(0x251a10, 1 - o * 0.7).fillRect(x1, y1, x2 - x1, y2 - y1);
        G.glassFar.lineStyle(2, 0x120c07, 1).lineBetween(x1, y1, x1, y2);
      }
    }
    // the brass frame: mullions at the joins, the plinth and the cornice
    for (let n = 0; n < PANES; n++) {
      const f = wrapA(this.paneAng(n) - W / 2 - T);
      const c = Math.cos(f);
      const x = 640 + R_G * Math.sin(f);
      if (c > 0) {
        const w = 4 + 9 * c;
        G.glass.fillStyle(0x15100b, 1).fillRect(x - w / 2 - 2, yTop(f) - 4, w + 4, yBase(f) - yTop(f) + 8);
        G.glass.fillStyle(0x7a5c38, 1).fillRect(x - w / 2, yTop(f) - 4, w, yBase(f) - yTop(f) + 8);
        G.glass.fillStyle(0xb48e5a, 1).fillRect(x - w / 2, yTop(f) - 4, Math.max(1.5, w * 0.3), yBase(f) - yTop(f) + 8);
      } else {
        G.glassFar.fillStyle(0x3a2a1a, 1).fillRect(x - 2, yTop(f), 4, yBase(f) - yTop(f));
      }
    }
    const band = (g: Phaser.GameObjects.Graphics, y0: number, h: number, col: number, hi: number, r = R_G + 6) => {
      const top: { x: number; y: number }[] = [];
      for (let f = -Math.PI / 2; f <= Math.PI / 2 + 0.001; f += Math.PI / 40) top.push({ x: 640 + r * Math.sin(f), y: y0 + r * GK * Math.cos(f) });
      const poly = [...top, ...top.slice().reverse().map((p) => ({ x: p.x, y: p.y + h }))];
      g.fillStyle(col, 1).fillPoints(poly, true);
      g.lineStyle(2, hi, 1).strokePoints(top);
      g.lineStyle(3, 0x15100b, 1).strokePoints(top.map((p) => ({ x: p.x, y: p.y + h })));
    };
    band(G.glass, Fy - 34, 36, 0x2b2018, 0x5a4530); // the plinth
    band(G.glass, Fy - GLASS_H - 22, 26, 0x4a3824, 0xb48e5a); // the cornice
    // rivets along the plinth
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 30) {
      const p = this.ringPt(a, R_G + 6);
      if (p.c > 0.1) G.glass.fillStyle(0x7a5c38, 1).fillCircle(p.x, p.y - 17, 2 + p.c * 1.5);
    }
    // the roof: a copper dome, its ribs turning with the tower, the vent ball and the lightning rod
    const rf = G.roof;
    const rimY = Fy - GLASS_H - 22;
    const rx = R_G + 26;
    const apex = rimY - 150;
    const cap: { x: number; y: number }[] = [];
    for (let u = 0; u <= Math.PI + 0.001; u += Math.PI / 40) cap.push({ x: 640 - rx * Math.cos(u), y: rimY - Math.sin(u) * 150 });
    for (let u = Math.PI; u >= 0; u -= Math.PI / 40) cap.push({ x: 640 - rx * Math.cos(u), y: rimY + Math.sin(u) * rx * GK });
    rf.fillStyle(0x2c2219, 1).fillPoints(cap, true);
    rf.fillStyle(0x3d3022, 1).fillEllipse(640 - rx * 0.35, rimY - 70, rx * 0.5, 120);
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const f = wrapA(a - T);
      if (Math.cos(f) <= 0) continue;
      const pts: { x: number; y: number }[] = [];
      for (let s = 0; s <= 1.0001; s += 0.1) {
        const h = Math.sin((s * Math.PI) / 2);
        pts.push({ x: 640 + rx * Math.sin(f) * Math.cos((s * Math.PI) / 2), y: rimY + rx * GK * Math.cos(f) * (1 - h) - h * 150 });
      }
      rf.lineStyle(4, 0x15100b, 1).strokePoints(pts);
      rf.lineStyle(1.5, 0x8a6a44, 0.8).strokePoints(pts);
    }
    rf.lineStyle(4, 0x15100b, 1).strokePoints(cap, true);
    rf.lineStyle(6, 0x15100b, 1).lineBetween(640, apex, 640, apex - 190);
    rf.lineStyle(2, 0x8a6a44, 1).lineBetween(639, apex, 639, apex - 188);
    rf.fillStyle(0x15100b, 1).fillCircle(640, apex - 6, 30);
    rf.fillStyle(0x6e5434, 1).fillCircle(640, apex - 6, 26);
    rf.fillStyle(0xb48e5a, 1).fillCircle(632, apex - 14, 8);
    this.drawLighthouseFace(t, rimY, rx);
    // ── the lamp inside, and its light ──
    this.spr('glow', 640, Fy - 200, 300 + lit * 600 + won * 600, { alpha: 0.2 + lit * 0.5 + won * 0.3, depth: 17.5, add: true });
    this.spr('lampP', 640, Fy - 30, 150, { oy: 1, depth: 18 });
    this.spr('glow', 640, Fy - 250, 110 + lit * 140, { alpha: 0.3 + lit * 0.6, depth: 18.1, add: true });
    // the lamp as a searchlight once it is lit (against his shadow): its beam goes out the way
    // Tick looks, up into the clouds behind the lamp room; walking round the gallery aims it. On
    // the shadow it shows (brighter, the shadow burning); C on the beat then strikes.
    const flare = 0;
    if (this.p2 === 'shadow') {
      const onIt = Math.abs(wrapA(this.shAng - T)) < 0.32;
      const lx = 640;
      const ly = Fy - 250;
      const ty = this.gy(40);
      const len = ly - ty;
      const a = (onIt ? 0.75 : 0.4) + pulseB * 0.15;
      this.spr('fxBeam', lx, (ly + ty) / 2, len * 1.15, { rot: -Math.PI / 2 - Math.PI / 4, alpha: a, depth: -0.5, add: true, sx: 1.5 });
      this.spr('glow', lx, ty + 40, onIt ? 420 : 300, { alpha: a * 0.7, depth: -0.5, add: true, tint: 0xfff0c8 });
      if (onIt && Math.random() < 0.5) this.puff('fxSmoke', lx + (Math.random() - 0.5) * 200, ty + 60 + Math.random() * 120, 80, 0.6, { vy: -50, alpha: 0.5, depth: -0.45 });
    }
    // the ship out on the horizon (a quarter turn round), its lantern a ghostly green-grey
    const sh = this.ringPt(Math.PI * 0.5, 820);
    const shipVis = this.gv === 1 || this.gv === 4 || this.gBalls.length > 0;
    if (sh.c > 0.15 && shipVis && this.state !== 'won') {
      this.spr('ship', sh.x, this.gy(560) + 6, 70, { oy: 1, alpha: 0.75, depth: -0.9, rot: Math.sin(b * Math.PI * 0.5) * 0.05 });
    }
    // the end: a sail comes over the horizon in front of him, and her lantern answers on the beat
    if (this.state === 'won' || this.p2 === 'free') {
      const f = Phaser.Math.Clamp(this.p2 === 'free' ? (b - this.outroBeat) / 4 : (b - this.wonAt - 6) / 4, 0, 1);
      const sx = 1080;
      const sy = this.gy(560);
      this.spr('ship', sx, sy + 8, 62 + f * 14, { oy: 1, alpha: f * 0.9, rot: Math.sin(b * Math.PI * 0.5) * 0.04, depth: -0.9 });
      const blink = Math.pow(1 - (b % 1), 3);
      this.spr('glow', sx + 4, sy - 22, 40 + blink * 50, { alpha: f * (0.4 + blink * 0.6), depth: -0.8, add: true });
    }
    // ── his rocking chair, where he sat: it rocks on the beat while he is in it, and rocks on a
    // little after he gets up, slowing to a stop ──
    {
      const cp = this.ringPt(this.chairAng, R_K);
      const s = 0.62 + 0.3 * ((cp.c + 1) / 2);
      const amp = b < this.introEnd ? 1 : Math.max(0, 1 - (b - this.introEnd) / 6);
      const rk = Math.sin(b * Math.PI) * amp;
      if (cp.c > 0) G.rail.fillStyle(0x000000, 0.25).fillEllipse(cp.x, cp.y + 2, 240 * s, 20 * s);
      // (two layers: the back behind him, the seat, armrests and legs in front of his coat)
      const base = cp.c < 0 ? 12 : 46;
      const o = { oy: 1, rot: rk * 0.03, sy: 1 - Math.abs(rk) * 0.02, tint: cp.c < 0 ? 0xb0a090 : 0xffffff };
      this.spr('kRocker', cp.x, cp.y + 2, 300 * s, { ...o, depth: base + 0.02 });
      this.spr('kRockerFront', cp.x, cp.y + 2, 300 * s, { ...o, depth: base + (b < this.introEnd - 0.4 ? 0.45 : 0.03) });
    }
    // ── the keeper ──
    const kp = this.ringPt(this.kAng, R_K);
    this.keeperX = kp.x;
    this.kGround = kp.y;
    this.kXf = { ax: kp.x, ay: kp.y, s: 0.62 + 0.3 * ((kp.c + 1) / 2), dz: kp.c < 0 ? -34 : 0 };
    for (const [g, d] of [[this.legsG, 46.1], [this.armsG, 46.25], [this.armsFrontG, 46.905]] as const) g.setScale(this.kXf.s).setPosition(kp.x * (1 - this.kXf.s), kp.y * (1 - this.kXf.s)).setDepth(d + this.kXf.dz);
    this.drawKeeper(t, b);
    this.kXf = null;
    // round the back, seen through the glass: his eyes catch the lamplight
    if (kp.c < -0.2 && b >= this.introEnd && this.p2 === 'none') {
      const s = 0.62 + 0.3 * ((kp.c + 1) / 2);
      const fl = 0.75 + 0.25 * Math.sin(t * 9);
      for (const d of [-1, 1]) this.spr('glow', kp.x + d * 11 * s, kp.y - 352 * s, 30 * s, { alpha: fl, depth: 13, add: true, tint: 0xfff0c0 });
    }
    // (the graphics keep their transform: it is applied when they are rendered)
    // ── what the song throws ──
    for (const q of this.gBalls) {
      if (Number.isNaN(q.ang)) continue;
      const f = Phaser.Math.Clamp((b - q.launch) / (q.arrive - q.launch), 0, 1);
      const p = this.ringPt(q.ang, R_T);
      if (p.c > 0) this.spr('fxTarget', p.x, p.y, 150 - f * 50, { alpha: 0.45 + f * 0.55, depth: 47.5, sy: 0.35, rot: t });
      const from = sh.c > 0.15 ? { x: sh.x, y: this.gy(540) } : { x: p.x + (p.x > 640 ? 500 : -500), y: this.gy(-80) };
      const x = from.x + (p.x - from.x) * f;
      const y = from.y + (p.y - 30 - from.y) * f - Math.sin(f * Math.PI) * 300;
      if (p.c > 0 || f < 0.6) this.spr('cannonball', x, y, 34 + f * 22, { depth: 56, rot: t * 6 });
    }
    for (const q of this.gWaves) {
      if (Number.isNaN(q.ang)) continue;
      const d = b - q.beat;
      for (let n = -3; n <= 3; n++) {
        const p = this.ringPt(q.ang + n * 0.1, R_RAIL + 10);
        if (p.c <= 0) continue;
        if (d < 0) {
          // the sea climbing the tower: spray rises behind the rail, higher each beat
          const rise = (d + 2) / 2;
          this.spr('fxSplash', p.x, p.y - 20, 70 + rise * 90, { oy: 1, alpha: 0.5 + rise * 0.5, depth: 59, flip: n % 2 === 0, sy: 0.6 + rise * 1.2 });
        } else if (d < 0.9) {
          this.spr('fxSplash2', p.x + n * 6, p.y - 10, 150 + d * 80, { oy: 1, alpha: 1 - d, depth: 61, flip: n % 2 === 0, sy: 1.5 - d });
        }
      }
      if (d < 0) {
        const p = this.ringPt(q.ang, R_T);
        if (p.c > 0) G.rail.fillStyle(0x0f0a06, 0.25 + ((d + 2) / 2) * 0.25).fillEllipse(p.x, p.y, 0.6 * R_T * p.c, 40);
      }
    }
    for (const q of this.p2 === 'none' ? this.gDrops : []) {
      if (Number.isNaN(q.ang)) continue;
      const f = Phaser.Math.Clamp(1 - (q.beat - b) / 1.2, 0, 1);
      const p = this.ringPt(q.ang, R_T);
      if (p.c <= 0) continue;
      this.spr('fxTarget', p.x, p.y, 70, { alpha: 0.3 + f * 0.5, depth: 47.5, sy: 0.35 });
      if (b > q.beat - 1.2) this.spr('oil', p.x, rimY + 20 + (p.y - rimY - 40) * f * f, 22, { oy: 1, depth: 56 });
      else this.spr('oil', p.x, rimY + 22, 14, { oy: 1, depth: 56, sy: 0.6 + (b % 1) * 0.3 });
    }
    // his stamp: a shock round the boards
    for (const a of this.gAtk) {
      const d = b - a.beat;
      if (a.kind === 'stomp' && d >= 0 && d < 0.8) {
        for (let n = 0; n < 10; n++) {
          const p = this.ringPt(this.kAng + (n - 4.5) * 0.25 * (1 + d * 3), R_T);
          if (p.c > 0) this.spr('fxWaves', p.x, p.y - 30, 120 * p.c + 40, { alpha: 1 - d / 0.8, depth: 51, flip: n < 5 });
        }
      }
    }
    // which way to the shutters: arrows at the edge of the floor
    if (this.gv >= 0 && this.state === 'play') {
      for (const n of PANE_GOALS[this.gv]) {
        if (this.panes[n].openAt >= 0) continue;
        const f = wrapA(this.paneAng(n) - T);
        if (Math.abs(f) < 1.1) continue;
        const side = Math.sign(f);
        const x = 640 + side * 560;
        const y = this.gy(600) + Math.sin(b * Math.PI) * 4;
        G.rail.fillStyle(0x15100b, 1).fillTriangle(x + side * 26, y, x - side * 8, y - 22, x - side * 8, y + 22);
        G.rail.fillStyle(0xf0dcae, 1).fillTriangle(x + side * 19, y, x - side * 3, y - 15, x - side * 3, y + 15);
      }
    }
      this.drawShadow(t, rimY);
    // the lightning: the clouds light up and, before his shadow has torn itself away, for an
    // instant something huge is standing in them, looking at Tick
    const bolt = Math.max(0, 1 - (b - this.galBolt) / 0.5);
    if (bolt > 0) {
      this.gFlash = Math.max(this.gFlash, bolt * 0.5);
      if (this.p2 === 'none') {
        const gf = [0.9, -1.0, 0.5, -0.6][Math.floor(this.galBolt / 8) % 4];
        const gx = 640 + Math.sin(gf) * 520;
        // (the lightning lights the clouds behind it, so it stands black against them)
        this.spr('glow', gx, this.gy(160), 1100, { alpha: bolt, depth: -0.7, add: true, tint: 0xfff4dc });
        this.spr('hGrit', gx, this.gy(170), 520, { oy: 0.56, tint: 0x0a0604, alpha: bolt * 0.92, depth: -0.55 });
        for (const d of [-1, 1]) this.spr('glow', gx + d * 62, this.gy(150), 90, { alpha: bolt, depth: -0.5, add: true, tint: 0xffe0a0 });
      }
    }
    // dread: the edges of the picture close in, and pulse with his heart on the last hit
    const low = this.hits >= 2 && !Game.invincible && this.state === 'play';
    const beatK = Math.pow(1 - (b % 1), 4);
    const tkY = this.tick.y - this.cameras.main.scrollY;
    this.darkFx.setPosition(640, tkY - 60).setAlpha(0.22 + (low ? 0.4 : 0.06) * beatK - bolt * 0.2);
    // flashes: a shutter flung open, the beam full in the face
    this.gFlash = Math.max(0, this.gFlash - 0.03);
    this.flashFx.setAlpha(Math.max(this.gFlash, flare));
  }

  private keeperFace = -1;
  private legsG!: Phaser.GameObjects.Graphics;
  private armsG!: Phaser.GameObjects.Graphics;
  private legsInk!: Ink;
  private armsInk!: Ink;
  private armsFrontG!: Phaser.GameObjects.Graphics;
  private armsFrontInk!: Ink;

  /** The keeper, a puppet of drawn parts: boots on rubber legs, his coat, rubber arms with his
   *  gloves, and his big painted head with a living face on it (the same face rig as the train's:
   *  eyes that follow Tick, lids, brows and a mouth that glide from one expression to the next).
   *  Every action has its anticipation and its follow-through, and he bobs on the beat. */
  private drawKeeper(t: number, b: number): void {
    const g = this.fx;
    this.legsG.clear();
    this.armsG.clear();
    this.armsFrontG.clear();
    const tk = this.tick;
    let kx = this.keeperX;
    // (his own walking: how fast he goes round the ring, not how the tower turns under Tick)
    const vx = wrapA(this.kAng - this.kAngPrev) * R_K * 60;
    this.kAngPrev = this.kAng;
    // (round the ring: he faces where he walks, and Tick when he is near him)
    const kf = wrapA(this.kAng - this.gTheta);
    const sneak = this.gAtk.find((a) => a.kind === 'sneak' && b >= a.beat - 2 && b < a.beat);
    if (this.state === 'won') this.keeperFace = kx < 640 ? 1 : -1;
    else if (!sneak && Math.abs(kf) < 1.2 && Math.abs(tk.x - kx) > 30) this.keeperFace = tk.x > kx ? 1 : -1;
    else if (Math.abs(Math.cos(kf)) > 0.15) this.keeperFace = Math.sign(this.kDir * Math.cos(kf)) || 1;
    // (turning round: the whole puppet turns like a paper cut-out, through edge-on, never a flip)
    const dtB = Phaser.Math.Clamp(t - this.kBodyT, 0, 0.05);
    this.kBodyT = t;
    this.kFs += (this.keeperFace - this.kFs) * Math.min(1, dtB * 14);
    const F = Math.abs(this.kFs) < 0.04 ? 0.04 * (Math.sign(this.kFs) || 1) : this.kFs;
    const ground = this.kGround;
    const beat = b % 1;
    const bob = Math.pow(1 - beat, 2.5);
    // ── what he is doing (read from his attacks, before and after they leave him) ──
    const stomp = this.gAtk.find((a) => a.kind === 'stomp' && a.beat - b > -0.45 && a.beat - b < 2.05);
    const sweep = this.gAtk.find((a) => a.kind === 'sweep' && a.beat - b > -0.5 && a.beat - b <= 1);
    const hurt = b - this.keeperHurtAt < 0.7;
    const stagger = b - this.keeperStagger < 2;
    type Pose = 'idle' | 'walk' | 'windup' | 'throw' | 'horn' | 'push' | 'hurt' | 'stagger' | 'crouch' | 'air' | 'land' | 'paw' | 'run' | 'won' | 'sit' | 'rise' | 'row';
    let pose = (Math.abs(vx) > 12 ? 'walk' : 'idle') as Pose;
    let jumpY = 0;
    // asleep in his rocking chair while he sings "Up here..."; on the last beat he pushes himself up
    const rising = b < this.introEnd && b >= this.introEnd - 1;
    if (this.p2 === 'boat') pose = 'row';
    else if (this.p2 === 'free') pose = 'won';
    else if (this.p2 === 'shadow') pose = b - this.shHitAt < 1 ? 'won' : b - this.keeperStagger < 2 ? 'stagger' : 'idle';
    else if (b < this.introEnd - 1) pose = 'sit';
    else if (rising) pose = 'rise';
    else if (this.state === 'won') pose = 'won';
    else if (stagger) pose = 'stagger';
    else if (sneak) pose = 'run';
    else if (stomp) {
      const d = b - stomp.beat;
      if (d < -1) pose = 'crouch';
      else if (d < 0) {
        pose = 'air';
        jumpY = Math.sin((d + 1) * Math.PI) * 170;
      } else pose = 'land';
    } else if (hurt) pose = 'hurt';
    else if (sweep) pose = b < sweep.beat ? 'windup' : 'throw';
    // (testing: tools can hold him in one pose)
    const held = (globalThis as { __kpose?: Pose }).__kpose;
    if (held) pose = held;
    // ── body ──
    const squashT = pose === 'sit' || pose === 'rise' || pose === 'row' ? 1 : pose === 'crouch' ? 0.84 - (1 - Math.abs(Math.sin(b * Math.PI * 2))) * 0.03 : pose === 'land' ? 0.8 + Math.min(1, (b - (stomp?.beat ?? b)) * 3) * 0.2 : pose === 'air' ? 1.08 : 1 - bob * 0.05;
    // (the body eases into each pose: no snapping from one to the next)
    this.kSquash += (squashT - this.kSquash) * Math.min(1, dtB * (pose === 'land' ? 30 : 16));
    const squash = this.kSquash;
    const leanT = ({ idle: 0, walk: 0.06, windup: -0.12, throw: 0.14, horn: -0.06, push: 0.14, hurt: -0.16, stagger: -0.1 + Math.sin(b * 9) * 0.12, crouch: 0.05, air: 0, land: 0.08, paw: 0.22, run: 0.32, won: -0.05, sit: 0, row: -0.06 * Math.max(0, 1 - (b - this.boatPull) / 0.9), rise: 0.2 * Math.sin((b - this.introEnd + 1) * Math.PI) } as Record<Pose, number>)[pose] * Math.sign(F);
    this.kLean += (leanT - this.kLean) * Math.min(1, dtB * 10);
    const lean = this.kLean;
    // ── the groove (as the old cartoons' characters, he is never still: the hips swing side to side
    // in a loose figure eight over two beats, the knees give on every beat, the torso rocks) ──
    const groove = pose === 'idle' || pose === 'walk' || pose === 'won' ? 1 : pose === 'stagger' || pose === 'run' ? 0.4 : 0;
    const ph2 = b * Math.PI;
    const ease = (x: number) => x * x * (3 - 2 * x);
    const dip = groove * (1 - ease(Math.min(1, (b % 1) * 1.6))) * 12;
    const sway = groove * (Math.sin(ph2) * (pose === 'walk' ? 10 : 15));
    const rockT = groove * Math.sin(ph2 * 0.5 + 0.6) * 0.07;
    // (sitting: his hips on the seat, the chair rocking him on the beat; rising: up off the seat)
    const SEAT = 192;
    const rock = Math.sin(b * Math.PI);
    const up = rising ? Phaser.Math.Clamp((b - this.introEnd + 1) * 1.6, 0, 1) : 0;
    const seated = pose === 'sit' || pose === 'row' ? 1 : rising ? 1 - up * up * (3 - 2 * up) : 0;
    const hipY = ground - 52 - seated * ((pose === 'row' ? 60 : SEAT) - 52 + (pose === 'row' ? 0 : rock * 4)) + (seated ? 0 : bob * 6 + dip) - jumpY + (1 - squash) * 60 - Math.abs(Math.sin(ph2)) * groove * 4;
    // (his coat: sleeveless, the arms come out of its armholes)
    const VEST_W = 210;
    const VEST_H = 320;
    const coatH = VEST_H * squash;
    const coatTop = hipY + 18 - coatH;
    const hipX = kx; // (the feet stay where they are; the body swings over them)
    kx += sway;
    // legs: rubber hoses into his boots; they step on the beat when he walks, scramble when he runs,
    // paw the boards before a charge and tuck up in the air
    const running = pose === 'run';
    const stepRate = running ? 6 : pose === 'walk' ? 1 : pose === 'paw' ? 4 : 0;
    this.legsG.setDepth((seated > 0.5 ? 46.5 : 46.1) + (this.kXf?.dz ?? 0));
    for (const side of [-1, 1]) {
      if (pose === 'row') continue; // (his legs are down in the boat)
      if (seated > 0.5) {
        // his feet dangle over the front of the seat (short legs, a big chair), swinging as it rocks
        const fy = hipY + 92 + rock * 6 * side;
        const fx = kx + side * 44;
        this.legsInk.hose(kx + side * 30, hipY + 14, kx + side * 46, hipY + 40, fx, fy - 30, 20, 0x3b2a1b, 3);
        this.spr('kBoot', fx + F * 10, fy + 3, 78, { oy: 1, flip: F < 0, depth: 46.52, rot: rock * 0.12 * side });
        continue;
      }
      const ph = b * stepRate + (side > 0 ? 0.5 : 0);
      // (walking: a glide, the foot sliding along the boards most of the step and lifting in a
      // quick kick at the end of it)
      const cyc = (((ph % 1) + 1) % 1);
      const kick = pose === 'walk' ? (cyc > 0.7 ? Math.sin(((cyc - 0.7) / 0.3) * Math.PI) : 0) : Math.max(0, Math.sin(ph * Math.PI * 2));
      let lift = stepRate ? kick * (running ? 40 : 26) : 0;
      let fx = hipX + side * 38 + (stepRate ? (pose === 'walk' ? (cyc < 0.7 ? 0.5 - cyc / 0.7 : -0.5 + (cyc - 0.7) / 0.3) * 40 : Math.cos(ph * Math.PI * 2) * (running ? 46 : 18)) * F : 0);
      if (pose === 'paw' && side === -F) lift = 0;
      if (pose === 'air') {
        lift = 0;
        fx = kx + side * 30;
      }
      const fy = pose === 'air' ? hipY + 70 : ground - lift;
      // (the knee gives outwards, more as it bends)
      const kneeOut = 10 + (ground - hipY - 40) * -0.3 + lift * 0.7 + dip * 1.2;
      this.legsInk.hose(kx + side * 30, hipY, (kx + fx) / 2 + side * kneeOut, (hipY + fy) / 2 - lift * 0.3, fx, fy - 30, 20, 0x3b2a1b, 3);
      this.spr('kBoot', fx + F * 10, fy + 3, 78, { oy: 1, flip: F < 0, depth: 46.2, rot: lift ? -0.18 * F : 0 });
    }
    // his shadow on the boards (smaller while he is up in the air)
    const sh = (1 - Math.min(0.6, jumpY / 400)) * (this.kXf?.s ?? 1);
    if (!this.kXf?.dz) g.fillStyle(0x000000, 0.28 * sh).fillEllipse(kx, ground + 2, 220 * sh, 22 * sh);
    // the coat
    const vw = VEST_W * (1 + (1 - squash) * 0.5);
    // (the belly is heavy: it settles a moment after each dip)
    const jig = groove * Math.sin(Math.max(0, (b % 1) - 0.08) * Math.PI * 2) * Math.exp(-(b % 1) * 3);
    this.spr('kVest', kx + lean * 40, hipY + 18, vw * (1 + jig * 0.03), { oy: 1, depth: 46.3, rot: lean * 0.6 + rockT * 0.5, sy: (VEST_H / ((671 * VEST_W) / 356)) * squash * (1 - jig * 0.035) });
    // ── arms: from the shoulders to the hands, rubber and bendy; the hands say what he is doing ──
    // the armholes (the drawing's 40, 125 of 356 × 671), leaning with the coat
    const shY = coatTop + 165 * (coatH / 671);
    const shLean = lean * 0.6 * (hipY + 18 - shY);
    const swing = Math.sin(b * Math.PI * (pose === 'walk' ? 2 : 1));
    const hands: Record<Pose, [number, number, string, number][]> = {
      // [dx (towards where he faces), dy from the shoulders, glove, glove rotation]
      idle: [[-104 - Math.sin(ph2 + 0.8) * 22, 112 + Math.cos(ph2) * 14, 'kGloveOpen2', 0.15], [100 + Math.sin(ph2 + 0.8) * 18, 108 - Math.cos(ph2) * 14, 'kFist', -0.1]],
      walk: [[-98 - swing * 34, 110 - Math.abs(swing) * 10, 'kGloveOpen2', 0.3 * swing], [98 + swing * 34, 106 - Math.abs(swing) * 10, 'kFist', -0.2 * swing]],
      windup: [[-200, 40, 'kFist', -0.6], [70, 100, 'kGloveOpen2', 0.3]],
      throw: [[185, 170, 'kFist', 0.9], [-90, 90, 'kGloveOpen2', 0.2]],
      horn: [[60, 40, 'kFist', 0.4], [118, 30, 'kFist', 0.2]],
      push: [[165, 30, 'kGloveOpen', 1.5], [150, 70, 'kGloveOpen', 1.4]],
      hurt: [[-110, -140, 'kGloveOpen', -0.4], [120, -150, 'kGloveOpen', 0.4]],
      stagger: [[-130 + Math.sin(b * 11) * 30, -100 + Math.cos(b * 9) * 40, 'kGloveOpen', -0.5], [130 + Math.cos(b * 10) * 30, -110 + Math.sin(b * 8) * 40, 'kGloveOpen', 0.5]],
      crouch: [[-92, 120, 'kFist', 0.2], [98, 120, 'kFist', -0.2]],
      air: [[-150, -140, 'kFist', -0.6], [150, -150, 'kFist', 0.6]],
      land: [[-125, 140, 'kGloveOpen', -1.2], [130, 140, 'kGloveOpen', 1.2]],
      paw: [[-120, 40, 'kFist', -0.3], [110, 60, 'kFist', 0.3]],
      run: [[-150, 20 + swing * 20, 'kFist', -0.4], [-110, 60 - swing * 20, 'kFist', -0.2]],
      won: [[-60, 60, 'kGloveOpen2', 0.6], [90, -150 + Math.sin(b * Math.PI) * 20, 'kGloveOpen', 0.8]],
      // asleep: one hand on the armrest, the lantern on his knee in the other; rising: both hands
      // push on the armrests
      sit: [[-107, 140, 'kGloveOpen2', 0], [45, 222, 'kFist', 0]],
      rise: [[-110, 140 + up * 120, 'kGloveOpen', 0], [110, 140 + up * 120, 'kGloveOpen', 0]],
      // rowing: the oar handles pulled in to his chest on the pull, pushed out between strokes
      row: [[-118 + Math.max(0, 1 - (b - this.boatPull) / 0.9) * 40, 70 + Math.max(0, 1 - (b - this.boatPull) / 0.9) * 60, 'kFist', 0], [118 - Math.max(0, 1 - (b - this.boatPull) / 0.9) * 40, 70 + Math.max(0, 1 - (b - this.boatPull) / 0.9) * 60, 'kFist', 0]],
    };
    // the hands do not jump from pose to pose: each one is pulled towards where the pose wants
    // it by a springy rubber arm, overshoots a little and settles (rubber-hose follow-through)
    const dtK = Phaser.Math.Clamp(t - this.kLastT, 0, 0.05);
    this.kLastT = t;
    let backHand = { x: kx, y: shY };
    let swingHand = { x: kx, y: shY };
    hands[pose].forEach(([dx, dy, glove], i) => {
      const H = this.kHands[i];
      const ty = dy + bob * 6 * (i ? -1 : 1);
      if (!H.init) Object.assign(H, { x: dx, y: ty, vx: 0, vy: 0, init: true });
      const K = 240;
      const C = 2 * Math.sqrt(K) * 0.6;
      H.vx += ((dx - H.x) * K - H.vx * C) * dtK;
      H.vy += ((ty - H.y) * K - H.vy * C) * dtK;
      H.x += H.vx * dtK;
      H.y += H.vy * dtK;
      const side = i === 0 ? -1 : 1;
      const sx = kx + lean * 40 + shLean + side * (vw / 2 - 26 * (vw / 356)) * F;
      const hx = kx + lean * 40 + shLean + H.x * F;
      const hy = shY + H.y;
      // the elbow bows out from the line shoulder → hand, away from his middle (or down for an arm
      // held out level), more for a short reach: never a wrist bent back on itself
      const ax = hx - sx;
      const ay = hy - shY;
      const al = Math.hypot(ax, ay) || 1;
      let px = -ay / al;
      let py = ax / al;
      const out = side * F;
      if (!(Math.abs(px) > 0.35 ? Math.sign(px) === out : py > 0)) {
        px = -px;
        py = -py;
      }
      const bend = Math.min(8 + Math.max(0, 220 - al) * 0.22, al * 0.3);
      // (rubber: the arm curves back against the way the hand is going, and waves a little)
      const dragX = Phaser.Math.Clamp(-H.vx * F * 0.05, -55, 55);
      const dragY = Phaser.Math.Clamp(-H.vy * 0.05, -55, 55);
      const ex = (sx + hx) / 2 + px * bend + dragX + Math.sin(ph2 + i * 2) * 6 * groove;
      const ey = (shY + hy) / 2 + py * bend + dragY;
      // (hands in front of his chest are drawn over the beard; hands at his sides hang by the coat)
      const front = hy > shY + 20 && Math.abs(hx - kx) < 100;
      (front ? this.armsFrontInk : this.armsInk).hose(sx, shY, ex, ey, hx, hy, 16, 0x4a3324, 3.5);
      // the glove sits on the wrist and points along the forearm
      const ang = Math.atan2(hy - ey, hx - ex) + Math.PI / 2;
      // (palm to us: the drawings have the thumb on the left, which is right for the hand on the
      // screen's right; the one on the left is its mirror. Turned along the arm, the thumb ends up
      // outside when the hand hangs and inside when it is raised, like a real hand)
      this.spr(glove, hx, hy, glove === 'kFist' ? 62 : 74, { oy: 0.9, flip: out < 0, rot: ang, depth: front ? 46.91 : 46.6 });
      const tip = { x: hx + Math.sin(ang) * 40, y: hy - Math.cos(ang) * 40 };
      const KX = this.kXf;
      this.kHandScr[i] = KX ? { x: KX.ax + (hx - KX.ax) * KX.s, y: KX.ay + (hy - KX.ay) * KX.s } : { x: hx, y: hy };
      if (i === 0) backHand = tip;
      if (dx > 0 && i === 0) swingHand = tip;
    });
    // the lantern: in his back hand while he waits, up and back for the throw (gone while it flies)
    if (pose === 'windup') {
      this.spr('kLantern', backHand.x, backHand.y + 10, 52, { oy: 0.1, rot: Math.sin(t * 10) * 0.2, depth: 46.55 });
      this.spr('glow', backHand.x, backHand.y + 70, 140, { alpha: 0.6, depth: 46.5, add: true });
    } else if (pose === 'throw') {
      // the lantern swung low along the boards, a smear of light behind it
      this.spr('kLantern', swingHand.x, swingHand.y + 10, 54, { oy: 0.1, rot: -0.9 * F, depth: 46.95 });
      this.spr('glow', swingHand.x, swingHand.y + 60, 160, { alpha: 0.7, depth: 46.94, add: true });
      this.spr('fxWaves', swingHand.x - F * 90, swingHand.y + 50, 200, { flip: F < 0, alpha: 0.8, depth: 46.93 });
    }
    else if (pose === 'sit') {
      this.spr('kLantern', kx + F * 40, hipY + 30, 46, { oy: 1, depth: 46.95 });
      this.spr('glow', kx + F * 40, hipY - 20, 130, { alpha: 0.55 + rock * 0.08, depth: 46.94, add: true });
    } else if (pose === 'idle' || pose === 'walk' || pose === 'hurt' || pose === 'won') {
      this.spr('kLantern', backHand.x, backHand.y + 10, 50, { oy: 0.05, rot: Math.sin(b * Math.PI) * 0.15 + lean, depth: 46.55 });
      this.spr('glow', backHand.x, backHand.y + 70, 120, { alpha: 0.45, depth: 46.5, add: true });
    }
    // ── the head: one painted head with a living face drawn on it (eyes, brows and mouth by code,
    // as the train's and the dancer's): every control glides to the next expression, nothing
    // snaps; the painted moustache rides on top, lifting with a smile and flapping as he sings.
    // It lags the body's bob (follow-through). ──
    const lag = Math.pow(1 - ((b - 0.12 + 1) % 1), 2.5);
    const want = this.keeperHead(t, b, pose);
    const m = LyricsUI.mouthAt(this.songLines, b);
    const target = this.keeperFaceFor(want, m, F, kx);
    glideFace(this.kFace, target, dtK);
    const HS = 0.37; // screen px per pixel of the painted head (662 px tall: cap to beard tip)
    const peck = groove * Math.pow(1 - (((b - 0.1) % 1) + 1) % 1, 3);
    const hx = kx + lean * 110 + F * peck * 12 + sway * 0.25;
    const hy = coatTop + 66 + lag * 6 - (pose === 'hurt' ? 16 : 0) + peck * 7;
    const hr = lean * 0.7 - Math.sin(ph2) * 0.06 * groove + (pose === 'sit' ? (0.14 + Math.sin(b * Math.PI) * 0.03) * F : 0) + (pose === 'idle' ? Math.sin(b * Math.PI * 0.5) * 0.05 : 0) + (pose === 'won' ? Math.sin(b * Math.PI) * 0.08 : 0);
    const hsy = 1 + lag * 0.04 - (pose === 'land' ? 0.07 : 0) + this.kFace.open * 0.03;
    this.spr('kHeadFace', hx, hy, 387 * HS, { oy: 400 / 662, flip: F < 0, rot: hr, depth: 46.8, sy: hsy });
    // the face: drawn round the face's centre (image 203, 272), units of 1/1.6 image px
    const X = this.kXf;
    const fs = HS * 1.6 * (X ? X.s : 1);
    const fx = X ? X.ax + (hx - X.ax) * X.s : hx;
    const fy = X ? X.ay + (hy - X.ay) * X.s : hy;
    this.kFaceG.clear();
    this.kFaceG.setPosition(fx, fy).setRotation(hr).setScale(fs * (F < 0 ? -1 : 1), fs * hsy).setDepth(46.84 + (X ? X.dz : 0));
    drawFace(this.kFaceInk, 0, -128 / 1.6, this.kFace, { plate: 0xf0b48c, white: 0xfbf4e6, glow: false, eyeY: -24, mouthY: 104, eyeX: 34, browFill: 0xf4ede0, browW: 20, noFangs: true });
    // the moustache on top of the mouth
    const flap = 1 + this.kFace.open * 0.22;
    const lift = this.kFace.smile * 10 - this.kFace.open * 6;
    // (the moustache is heavy too: it follows the head's turns a moment late)
    this.kStRot += (hr - this.kStRot) * Math.min(1, dtK * 9);
    this.spr('kStache', hx - Math.sin(hr) * lift * HS, hy - Math.cos(hr) * lift * HS, 300 * HS * (1 + this.kFace.width * 0.04), { flip: F < 0, rot: this.kStRot + (this.kStRot - hr) * 0.6 - this.kFace.skew * 0.08 * (F < 0 ? -1 : 1), depth: 46.86, sy: (2 - flap) * hsy });
    // stars round his head when the light hits home
    if (pose === 'hurt' || (pose === 'stagger' && b - this.keeperStagger < 1)) {
      for (let n = 0; n < 3; n++) {
        const a = t * 5 + (n * Math.PI * 2) / 3;
        this.spr('fxFlash', hx + Math.cos(a) * 80, hy - 150 + Math.sin(a) * 20, 30, { rot: t * 6, depth: 46.95 });
      }
    }
  }

  private kBlinkAt = 0;
  private kAngPrev = 0;
  private kBodyT = 0;
  private kFs = -1;
  private kLean = 0;
  private kSquash = 1;
  private kStRot = 0;
  /** His speed round the ring (eases in and out). */
  private kSpd = 0;
  /** His rocking chair, left where he sat (world angle round the gallery), and its last rocking. */
  private chairAng = 0;
  private kLastT = 0;
  private kHands = [0, 1].map(() => ({ x: 0, y: 0, vx: 0, vy: 0, init: false }));
  private kFace: FaceParams = { ...NEUTRAL };
  private kFaceG!: Phaser.GameObjects.Graphics;
  private kFaceInk!: Ink;

  /** His face for what he is doing (the moods of keeperHead), the mouth on the sung words, and his
   *  eyes on Tick. */
  private keeperFaceFor(name: string, m: { open: number; shout: boolean; index: number }, F: number, kx: number): FaceParams {
    const mood: Record<string, string> = {
      hCalm: 'kLonely', hSigh: 'kSigh', hSob: 'kWeep', hGrit: 'kGrit', hShout: 'kShout', hScared: 'panic', hDizzy: 'kDizzy',
      hDetermined: 'kDetermined', hHope: 'tender', hSleep: 'kSigh', hLaugh: 'kLaugh', hSurprise: 'shock', hSide: 'kSide', hTalk: 'kLonely',
      hSingA: 'kLonely', hSingO: 'kLonely', hSingE: 'kLonely', hHum: 'kLonely', hBlink: 'kLonely',
    };
    // (when he sings, the feeling of the verse stays in his brows; the mouth follows the words)
    const base = this.gv >= 3 ? 'kWeep' : this.gv >= 1 ? 'kSigh' : 'kLonely';
    const singing = name.startsWith('hSing') || name === 'hHum';
    const p = expression(singing ? base : (mood[name] ?? 'kLonely'));
    p.eye *= 0.8;
    if (singing || name === 'hTalk') {
      const o = name === 'hTalk' ? 0.35 + 0.25 * Math.abs(Math.sin(this.beat * Math.PI * 4)) : m.open;
      p.open = Math.max(p.open, o * (m.shout ? 1 : 0.8));
      p.width = name === 'hSingO' ? 0.6 : name === 'hSingE' ? 1.25 : name === 'hHum' ? 0.8 : 1;
      if (name === 'hSingE') p.teeth = 0.7;
      if (singing) p.lidL = p.lidR = Math.min(p.lidL, 0.55);
    }
    if (name === 'hBlink') p.lidL = p.lidR = 1;
    if (name === 'hSleep') {
      // asleep in his chair, mumbling his words
      p.lidL = p.lidR = 1;
      p.open = Math.max(0.05, m.open * 0.5);
      p.browL = p.browR = 0.2;
    }
    // eyes on Tick (in the drawing's own left-right)
    if (name !== 'hSide' && p.lidL < 0.95) p.gazeX = Phaser.Math.Clamp(((this.tick.x - kx) / 260) * F, -1, 1);
    p.gazeY = Phaser.Math.Clamp((this.tick.y - 60 - (this.kGround - 330)) / 400, -0.6, 0.8);
    return p;
  }
  private kHits = 0;
  private kLaughAt = -99;

  /** Which of his 18 painted faces: by what he is doing, lip-synced when he sings or talks. */
  private keeperHead(t: number, b: number, pose: string): string {
    // he laughs, bitterly, a moment when Tick gets hit
    if (this.hits > this.kHits) this.kLaughAt = b;
    this.kHits = this.hits;
    const since = b - this.keeperStagger;
    if (this.p2 === 'shadow' && pose === 'idle') return b - this.shMissAt < 1 ? 'hScared' : 'hDetermined';
    if (this.p2 === 'boat') return this.songLines.length && LyricsUI.mouthAt(this.songLines, b).index >= 0 ? 'hSingA' : Math.floor(b / 4) % 3 === 2 ? 'hLaugh' : 'hHope';
    switch (pose) {
      case 'sit': return this.introEnd - b < 2.2 ? 'hSurprise' : 'hSleep';
      case 'rise': return 'hDetermined';
      case 'won': return Math.floor(b / 2) % 3 === 2 ? 'hLaugh' : 'hHope';
      case 'stagger': return since < 0.7 ? 'hScared' : 'hSob';
      case 'hurt': return b - this.keeperHurtAt < 0.25 ? 'hSurprise' : 'hDizzy';
      case 'windup': case 'paw': return 'hGrit';
      case 'push': return 'hGrit';
      case 'throw': case 'run': case 'land': return 'hShout';
      case 'crouch': return 'hDetermined';
      case 'air': return 'hSurprise';
    }
    if (b - this.kLaughAt < 1.2) return 'hLaugh';
    // singing his verse: the mouth on the words
    const m = LyricsUI.mouthAt(this.songLines, b);
    if (m.index >= 0 && m.open > 0.12) return m.shout ? 'hShout' : m.open > 0.75 ? 'hSingA' : m.open > 0.5 ? 'hSingO' : m.open > 0.3 ? 'hSingE' : 'hHum';
    // blinks: every few seconds, an eighth of a second
    if (t > this.kBlinkAt + 0.13 && Math.random() < 0.012) this.kBlinkAt = t;
    if (t - this.kBlinkAt < 0.13) return 'hBlink';
    // talking: the mouth flaps on the quarter beats
    if (this.sayT > 0 && this.banner.text.startsWith('"')) return ['hTalk', 'hCalm', 'hTalk', 'hSingO'][Math.floor(b * 4) % 4];
    // between the lines: lonely, sadder verse by verse, beaten at the last; a glance at Tick
    if (this.gv >= GALLERY.length - 1) return Math.floor(b / 2) % 3 === 2 ? 'hHope' : 'hSob';
    if (this.gv >= 3) return Math.floor(b / 2) % 2 ? 'hSob' : 'hSigh';
    if (this.gv >= 1 && Math.floor(b / 4) % 3 === 2) return 'hSigh';
    if (Math.abs(this.tick.x - this.keeperX) > 320) return 'hSide';
    return 'hCalm';
  }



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
  private playing: { src: AudioBufferSourceNode; g: GainNode; when: number; end: number }[] = [];
  private bells: Bell[] = [];
  private onLadder: Ladder | null = null;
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
    const X = this.kXf;
    if (X) {
      // (the keeper round the ring: smaller far off, behind the lamp room round the back)
      x = X.ax + (x - X.ax) * X.s;
      y = X.ay + (y - X.ay) * X.s;
      w *= X.s;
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
      .setDepth((o.depth ?? 48) + (X ? X.dz : 0));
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
