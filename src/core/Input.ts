// Keyboard + gamepad input mapped to actions (data/config/controls.json).
// Presses are time-stamped with the audio clock so "on beat" judgement is exact.

import Phaser from 'phaser';
import { AudioEngine } from '../audio/AudioEngine';
import type { ControlsConfig } from './types';
import { touch } from '../ui/TouchControls';

export type Action = keyof ControlsConfig;
const ACTIONS: Action[] = ['left', 'right', 'up', 'down', 'jump', 'shoot', 'parry', 'dash', 'pause', 'confirm'];

// Standard gamepad mapping
const PAD_BUTTONS: Partial<Record<Action, number[]>> = {
  jump: [0],
  dash: [1, 5],
  shoot: [2, 7],
  parry: [3],
  pause: [9],
  confirm: [0, 9],
  up: [12],
  down: [13],
  left: [14],
  right: [15],
};

export class Input {
  private keys = new Map<Action, Phaser.Input.Keyboard.Key[]>();
  private pressed = new Map<Action, number>(); // action -> ctx time of press (pending)
  private padPrev = new Map<Action, boolean>();
  private padDown = new Map<Action, boolean>();
  /** The last on-screen (touch) press already taken: only newer ones count here. */
  private touchSeq = touch().lastSeq;

  constructor(private scene: Phaser.Scene, controls: ControlsConfig) {
    const kb = scene.input.keyboard;
    if (!kb) return;
    for (const action of ACTIONS) {
      const list: Phaser.Input.Keyboard.Key[] = [];
      for (const name of controls[action]) {
        const code = (Phaser.Input.Keyboard.KeyCodes as Record<string, number>)[name.toUpperCase()];
        if (code === undefined) {
          console.warn(`controls.json: unknown key "${name}" for ${action}`);
          continue;
        }
        const key = kb.addKey(code, true, false);
        key.on('down', (_k: Phaser.Input.Keyboard.Key, ev?: KeyboardEvent) => this.pressed.set(action, eventCtxTime(ev)));
        list.push(key);
      }
      this.keys.set(action, list);
    }
  }

  /** Call once per frame before reading input. */
  update(): void {
    const tc = touch();
    for (const p of tc.since(this.touchSeq)) {
      this.pressed.set(p.action, p.t);
      this.touchSeq = p.seq;
    }
    const pad = this.scene.input.gamepad?.total ? this.scene.input.gamepad.getPad(0) : null;
    for (const action of ACTIONS) {
      let down = false;
      if (pad) {
        for (const b of PAD_BUTTONS[action] ?? []) if (pad.buttons[b]?.pressed) down = true;
        const ax = pad.axes[0]?.getValue() ?? 0;
        const ay = pad.axes[1]?.getValue() ?? 0;
        if (action === 'left' && ax < -0.4) down = true;
        if (action === 'right' && ax > 0.4) down = true;
        if (action === 'up' && ay < -0.5) down = true;
        if (action === 'down' && ay > 0.5) down = true;
      }
      const prev = this.padPrev.get(action) ?? false;
      if (down && !prev) this.pressed.set(action, AudioEngine.get().ctx.currentTime);
      this.padPrev.set(action, down);
      this.padDown.set(action, down);
    }
  }

  isDown(action: Action): boolean {
    if (this.padDown.get(action) || touch().isDown(action)) return true;
    return (this.keys.get(action) ?? []).some((k) => k.isDown);
  }

  /** Returns the ctx time of the press if the action was pressed since last consumed, else null. */
  consume(action: Action): number | null {
    const t = this.pressed.get(action);
    if (t === undefined) return null;
    this.pressed.delete(action);
    return t;
  }

  clear(): void {
    this.pressed.clear();
  }
}

/**
 * Audio-clock time at which a key event actually happened. Phaser processes DOM
 * key events at the start of the next frame, so reading ctx.currentTime in the
 * handler would be up to a frame late; the event's own timestamp fixes that.
 */
function eventCtxTime(ev?: KeyboardEvent): number {
  const now = AudioEngine.get().ctx.currentTime;
  if (!ev || !ev.timeStamp) return now;
  const age = (performance.now() - ev.timeStamp) / 1000;
  return age > 0 && age < 0.25 ? now - age : now;
}
