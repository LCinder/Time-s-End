// One AudioContext for the whole game. Its clock (ctx.currentTime) is the
// master clock for rhythm: visuals and judgement are derived from it.
//
// Routing:  music ─► darkFilter ─┐
//           sfx ─────────────────┼─► vintage (HP + LP + soft clip) ─► master ─► speakers
//  (music and voice also pass a "silence" gate: the silence solos, MAIN.md idea 9)
//           crackle ─────────────┘

export class AudioEngine {
  private static instance: AudioEngine | null = null;

  readonly ctx: AudioContext;
  readonly master: GainNode;
  readonly music: GainNode;
  readonly sfx: GainNode;
  readonly voice: GainNode;
  private readonly darkFilter: BiquadFilterNode;
  private readonly silenceGate: GainNode;
  private readonly vintageIn: GainNode;
  private readonly crackleGain: GainNode;
  private readonly echoSend: GainNode;
  readonly noise: AudioBuffer;

  /** True once the context exists (it is created on the first user gesture). */
  static ready(): boolean {
    return AudioEngine.instance !== null;
  }

  static get(): AudioEngine {
    if (!AudioEngine.instance) AudioEngine.instance = new AudioEngine();
    return AudioEngine.instance;
  }

  private constructor() {
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.connect(ctx.destination);

    // "Old recording" chain
    this.vintageIn = ctx.createGain();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 120;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 6200;
    const shaper = ctx.createWaveShaper();
    shaper.curve = softClipCurve(0.6);
    this.vintageIn.connect(hp).connect(lp).connect(shaper).connect(this.master);

    this.darkFilter = ctx.createBiquadFilter();
    this.darkFilter.type = 'lowpass';
    this.darkFilter.frequency.value = 18000;
    this.darkFilter.connect(this.vintageIn);

    this.silenceGate = ctx.createGain();
    this.silenceGate.connect(this.darkFilter);
    this.music = ctx.createGain();
    this.music.connect(this.silenceGate);
    this.voice = ctx.createGain();
    this.voice.connect(this.silenceGate);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.vintageIn);

    // An echo for the band (the bottom of the lighthouse): a send into a feedback delay, off by default
    this.echoSend = ctx.createGain();
    this.echoSend.gain.value = 0;
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.34;
    const fb = ctx.createGain();
    fb.gain.value = 0.48;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2400;
    this.music.connect(this.echoSend);
    this.voice.connect(this.echoSend);
    this.echoSend.connect(delay).connect(tone).connect(fb).connect(delay);
    tone.connect(this.silenceGate);

    // White noise buffer reused by drums / steam / crashes
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // Vinyl crackle loop
    this.crackleGain = ctx.createGain();
    this.crackleGain.gain.value = 0;
    this.crackleGain.connect(this.vintageIn);
    const crackle = ctx.createBufferSource();
    crackle.buffer = makeCrackle(ctx);
    crackle.loop = true;
    crackle.connect(this.crackleGain);
    crackle.start();
  }

  configure(opts: { master: number; music: number; sfx: number; vintage: boolean }): void {
    this.master.gain.value = opts.master;
    this.music.gain.value = opts.music * 0.55;
    this.voice.gain.value = opts.music * 0.5;
    this.sfx.gain.value = opts.sfx * 0.6;
    this.crackleGain.gain.value = opts.vintage ? 0.05 : 0;
  }

  resume(): Promise<void> {
    // ('interrupted': iPhone, after a call or switching apps)
    return this.ctx.state !== 'running' && this.ctx.state !== 'closed' ? this.ctx.resume() : Promise.resolve();
  }

  /**
   * Phones only let a page start its sound from a finished gesture (lifting the finger, a click,
   * a key), not from the touch itself. Until the sound runs, every such gesture tries again and
   * plays a silent blip (what iPhone needs to really open the speaker). The levels wait for the
   * sound clock, so without this they never start on a phone.
   */
  static installUnlock(): void {
    const kick = (): void => {
      const e = AudioEngine.get();
      if (e.ctx.state === 'running') return;
      void e.ctx.resume().catch(() => {});
      try {
        const b = e.ctx.createBuffer(1, 1, 22050);
        const src = e.ctx.createBufferSource();
        src.buffer = b;
        src.connect(e.ctx.destination);
        src.start(0);
      } catch {
        /* nothing to do */
      }
    };
    for (const ev of ['touchend', 'pointerup', 'click', 'keydown', 'mousedown']) document.addEventListener(ev, kick, { capture: true, passive: true });
    // coming back to the page (a call, another app): wake it again on the next gesture
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) kick();
    });
  }

  /** 0 = normal, 1 = muffled (used in the tunnel). */
  setDark(amount: number): void {
    const f = 18000 * Math.pow(700 / 18000, Math.max(0, Math.min(1, amount)));
    this.darkFilter.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.08);
  }

  /** 0 = dry, 1 = a deep echo on the band (far down a stone tower). */
  setEcho(amount: number): void {
    this.echoSend.gain.setTargetAtTime(Math.max(0, Math.min(1, amount)) * 0.8, this.ctx.currentTime, 0.1);
  }

  /** Silence the band (music + voice) between two scheduler times, with short fades. */
  silence(fromCtx: number, toCtx: number): void {
    const g = this.silenceGate.gain;
    g.setTargetAtTime(0, fromCtx, 0.03);
    g.setTargetAtTime(1, toCtx, 0.03);
  }

  /** Bring the band back immediately (restart / quit during a silence). */
  unsilence(): void {
    const g = this.silenceGate.gain;
    g.cancelScheduledValues(this.ctx.currentTime);
    g.setTargetAtTime(1, this.ctx.currentTime, 0.02);
  }

  /** Seconds between ctx.currentTime and the moment that sound reaches the ears. */
  outputLatency(): number {
    const c = this.ctx as AudioContext & { outputLatency?: number };
    return (c.outputLatency || 0) + (c.baseLatency || 0);
  }
}

function softClipCurve(amount: number): Float32Array {
  const n = 1024;
  const curve = new Float32Array(n);
  const k = 1 + amount * 4;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  return curve;
}

function makeCrackle(ctx: AudioContext): AudioBuffer {
  const len = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    let v = (Math.random() * 2 - 1) * 0.04; // hiss
    if (Math.random() < 0.0009) v += (Math.random() * 2 - 1) * 0.9; // pops
    d[i] = v;
  }
  // smooth the pops a bit
  for (let i = 1; i < len; i++) d[i] = d[i] * 0.6 + d[i - 1] * 0.4;
  return buf;
}
