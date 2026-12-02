// On-screen controls for phones and tablets: a pad on the left (left, right, up, down) and
// buttons on the right (A jump / confirm, B dash, X shoot, Y parry) plus pause, drawn in the
// game's style (cream discs with an ink rim, Rye letters). They are plain DOM over the canvas,
// so several fingers work at once and every press keeps the moment it happened (turned into
// the audio clock like a key press, so "on the beat" is judged just as exactly).
//
// Shown on touch screens only (or with ?touch=1). Every Input reads the presses made since it
// was created (Input.update), so scenes need no changes.

import { AudioEngine } from '../audio/AudioEngine';
import type { Action } from '../core/Input';

interface Press {
  action: Action;
  t: number;
  seq: number;
}

class Touch {
  readonly enabled: boolean;
  private down = new Set<Action>();
  private presses: Press[] = [];
  private seq = 0;

  constructor() {
    const q = new URLSearchParams(window.location.search).get('touch');
    this.enabled = q === '1' || (q !== '0' && (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window));
    if (this.enabled) this.build();
  }

  get lastSeq(): number {
    return this.seq;
  }

  isDown(a: Action): boolean {
    return this.down.has(a);
  }

  /** Presses after `seq` (oldest first). */
  since(seq: number): Press[] {
    return this.presses.filter((p) => p.seq > seq);
  }

  private press(a: Action, ev: Event): void {
    this.down.add(a);
    this.presses.push({ action: a, t: ctxTime(ev), seq: ++this.seq });
    if (this.presses.length > 64) this.presses.splice(0, this.presses.length - 64);
  }

  private release(a: Action): void {
    this.down.delete(a);
  }

  private build(): void {
    const css = document.createElement('style');
    css.textContent = `
      html, body { touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; overscroll-behavior: none; }
      .tc { position: fixed; inset: 0; pointer-events: none; z-index: 10; font-family: Rye, serif; }
      .tc-btn, .tc-pad { position: absolute; pointer-events: auto; touch-action: none; border-radius: 50%;
        background: rgba(246, 243, 234, 0.42); border: 4px solid rgba(20, 20, 20, 0.75); box-sizing: border-box;
        color: rgba(20, 20, 20, 0.85); display: flex; align-items: center; justify-content: center; }
      .tc-btn.on, .tc-pad .on { background: rgba(246, 243, 234, 0.85); }
      .tc-btn span { font-size: calc(var(--s) * 0.36); line-height: 1; }
      .tc-btn small { position: absolute; bottom: 12%; font-size: calc(var(--s) * 0.14); font-family: Georgia, serif; letter-spacing: 0.05em; }
      .tc-pad { border-radius: 50%; }
      .tc-pad i { position: absolute; width: 34%; height: 34%; border-radius: 30%; display: flex; align-items: center; justify-content: center;
        font-style: normal; font-size: calc(var(--p) * 0.13); }
      .tc-turn { position: fixed; inset: 0; z-index: 20; background: #f6f3ea; color: #141414; display: none;
        align-items: center; justify-content: center; text-align: center; font-family: Rye, serif; font-size: 7vw; padding: 8vw; }
      @media (orientation: portrait) { .tc-turn { display: flex; } }
    `;
    document.head.appendChild(css);
    const root = document.createElement('div');
    root.className = 'tc';
    document.body.appendChild(root);

    const turn = document.createElement('div');
    turn.className = 'tc-turn';
    turn.textContent = 'Turn your phone sideways ⟳';
    document.body.appendChild(turn);

    // sizes follow the shorter side of the screen
    const unit = (): number => Math.min(window.innerWidth, window.innerHeight);
    const btn = (label: string, sub: string, actions: Action[], pos: () => { right?: number; left?: number; bottom?: number; top?: number; size: number }) => {
      const el = document.createElement('div');
      el.className = 'tc-btn';
      el.innerHTML = `<span>${label}</span>${sub ? `<small>${sub}</small>` : ''}`;
      root.appendChild(el);
      const place = (): void => {
        const p = pos();
        el.style.width = el.style.height = `${p.size}px`;
        el.style.setProperty('--s', `${p.size}px`);
        for (const k of ['right', 'left', 'bottom', 'top'] as const) el.style[k] = p[k] !== undefined ? `${p[k]}px` : '';
      };
      place();
      window.addEventListener('resize', place);
      const ids = new Set<number>();
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture?.(e.pointerId);
        ids.add(e.pointerId);
        el.classList.add('on');
        for (const a of actions) this.press(a, e);
      });
      const up = (e: PointerEvent): void => {
        ids.delete(e.pointerId);
        if (ids.size) return;
        el.classList.remove('on');
        for (const a of actions) this.release(a);
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    };

    const u = unit;
    const gap = () => u() * 0.04;
    // right hand: A big at the bottom right, B to its left, X and Y above
    btn('A', 'JUMP', ['jump', 'confirm'], () => ({ right: gap(), bottom: gap(), size: u() * 0.36 }));
    btn('B', 'DASH', ['dash'], () => ({ right: gap() + u() * 0.39, bottom: gap() * 0.6, size: u() * 0.27 }));
    btn('Y', 'PARRY', ['parry'], () => ({ right: gap() + u() * 0.03, bottom: gap() + u() * 0.4, size: u() * 0.23 }));
    btn('X', 'SHOOT', ['shoot'], () => ({ right: gap() + u() * 0.33, bottom: gap() + u() * 0.33, size: u() * 0.21 }));
    btn('II', '', ['pause'], () => ({ right: gap(), top: gap() * 0.6, size: u() * 0.16 }));

    // left hand: a pad, the direction follows the finger (slide from left to right without lifting)
    const pad = document.createElement('div');
    pad.className = 'tc-pad';
    const arrows: Record<string, HTMLElement> = {};
    for (const [a, ch, l, t] of [
      ['left', '◀', 0, 33],
      ['right', '▶', 66, 33],
      ['up', '▲', 33, 0],
      ['down', '▼', 33, 66],
    ] as const) {
      const i = document.createElement('i');
      i.textContent = ch;
      i.style.left = `${l}%`;
      i.style.top = `${t}%`;
      pad.appendChild(i);
      arrows[a] = i;
    }
    root.appendChild(pad);
    const placePad = (): void => {
      const s = u() * 0.54;
      pad.style.width = pad.style.height = `${s}px`;
      pad.style.setProperty('--p', `${s}px`);
      pad.style.left = `${gap()}px`;
      pad.style.bottom = `${gap()}px`;
    };
    placePad();
    window.addEventListener('resize', placePad);
    const held = new Map<number, Set<Action>>();
    const setDirs = (id: number, next: Set<Action>, ev: Event): void => {
      const prev = held.get(id) ?? new Set<Action>();
      for (const a of prev) if (!next.has(a)) {
        this.release(a);
        arrows[a]?.classList.remove('on');
      }
      for (const a of next) if (!prev.has(a)) {
        this.press(a, ev);
        arrows[a]?.classList.add('on');
      }
      held.set(id, next);
    };
    const dirsAt = (e: PointerEvent): Set<Action> => {
      const r = pad.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const out = new Set<Action>();
      if (Math.hypot(dx, dy) < 0.22) return out; // the middle: nothing
      if (dx < -0.38) out.add('left');
      if (dx > 0.38) out.add('right');
      if (dy < -0.45) out.add('up');
      if (dy > 0.45) out.add('down');
      return out;
    };
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      pad.setPointerCapture?.(e.pointerId);
      setDirs(e.pointerId, dirsAt(e), e);
    });
    pad.addEventListener('pointermove', (e) => {
      if (held.has(e.pointerId)) setDirs(e.pointerId, dirsAt(e), e);
    });
    const padUp = (e: PointerEvent): void => {
      setDirs(e.pointerId, new Set(), e);
      held.delete(e.pointerId);
    };
    pad.addEventListener('pointerup', padUp);
    pad.addEventListener('pointercancel', padUp);

    // no page scroll, pinch zoom or double-tap zoom while playing
    document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('dblclick', (e) => e.preventDefault());
    // the first touch wakes the sound and asks for full screen in landscape (where allowed)
    const wake = (): void => {
      const d = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
      try {
        if (!document.fullscreenElement && d.requestFullscreen) {
          d.requestFullscreen()
            .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.('landscape').catch(() => {}))
            .catch(() => {});
        }
      } catch {
        /* not allowed here (an embedded page, iPhone Safari): fine */
      }
    };
    document.addEventListener('pointerup', wake, { once: true });

    // on a phone there is no console: any error shows on screen (to send a screenshot of it)
    const err = document.createElement('div');
    err.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:30;background:#8a1010;color:#fff;font:12px monospace;padding:6px 10px;white-space:pre-wrap;display:none;pointer-events:auto';
    document.body.appendChild(err);
    const show = (m: string): void => {
      err.style.display = 'block';
      err.textContent = `${err.textContent ? err.textContent + '\n' : ''}${m}`.slice(-600);
    };
    window.addEventListener('error', (e) => show(`Error: ${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`));
    window.addEventListener('unhandledrejection', (e) => show(`Error: ${String((e.reason as Error)?.message ?? e.reason)}`));
    err.addEventListener('click', () => {
      err.style.display = 'none';
      err.textContent = '';
    });
  }
}

/** The audio-clock time a pointer event happened at. */
function ctxTime(ev: Event): number {
  const now = AudioEngine.get().ctx.currentTime;
  if (!ev.timeStamp) return now;
  const age = (performance.now() - ev.timeStamp) / 1000;
  return age > 0 && age < 0.25 ? now - age : now;
}

let instance: Touch | null = null;

/** The on-screen controls (built on first use). */
export function touch(): Touch {
  if (!instance) instance = new Touch();
  return instance;
}
