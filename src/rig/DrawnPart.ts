// A hand-drawn part redrawn on every drawing instead of a picture moved around.
//
// The drawing (cleaned up by tools/art/flatten.py and turned into outlines by
// tools/art/vectorize.py, public/art/vector/<name>.json) is filled again into its own little
// canvas 12 times a second. Every point goes through a deformation (squash, bulge, lean, smear:
// anything a 1930s animator would do to the drawing) and a soft wobble that changes from
// drawing to drawing, so no two drawings are the same, while the character stays on model.

import Phaser from 'phaser';

export interface VectorArt {
  w: number;
  h: number;
  layers: { c: string; p: number[][] }[];
}

/** Bends a point of the drawing. u, v: -1 … 1 across the drawing's box (v down); returns the new u, v. */
export type Deform = (u: number, v: number) => { u: number; v: number };

const cache = new Map<string, VectorArt>();

/** Load vector drawings (missing ones are skipped). */
export async function loadVectorArt(names: string[]): Promise<void> {
  await Promise.all(
    names.map(async (n) => {
      if (cache.has(n)) return;
      try {
        const r = await fetch(`art/vector/${n}.json`);
        if (r.ok) cache.set(n, (await r.json()) as VectorArt);
      } catch {
        /* no vector art: the game keeps the picture */
      }
    }),
  );
}

export function vectorArt(name: string): VectorArt | undefined {
  return cache.get(name);
}

let uid = 0;

export class DrawnPart {
  readonly key: string;
  private tex: Phaser.Textures.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private art: VectorArt;
  private s: number;
  private pad: number;
  /** wobble size in drawing pixels */
  boil = 1.6;

  /**
   * @param name the vector drawing
   * @param width its width on the canvas, in px (draw at about twice its size on screen)
   * @param room extra room around it for bulges and smears, as a fraction of the size
   */
  constructor(scene: Phaser.Scene, name: string, width: number, room = 0.35) {
    const art = vectorArt(name);
    if (!art) throw new Error(`no vector art ${name}`);
    this.art = art;
    this.s = width / art.w;
    this.pad = Math.ceil(Math.max(art.w, art.h) * this.s * room);
    this.key = `drawn:${name}:${uid++}`;
    const cw = Math.ceil(art.w * this.s) + this.pad * 2;
    const ch = Math.ceil(art.h * this.s) + this.pad * 2;
    const t = scene.textures.createCanvas(this.key, cw, ch);
    if (!t) throw new Error('canvas');
    this.tex = t;
    this.ctx = t.getContext();
  }

  /** The drawing's own size, in its px. */
  get w(): number {
    return this.art.w;
  }
  get h(): number {
    return this.art.h;
  }

  /** The scale to show it `h` px tall on screen. */
  scaleForH(h: number): number {
    return h / (this.art.h * this.s);
  }

  /** Wobble by about `px` screen pixels when shown `shownW` px wide. */
  boilOnScreen(px: number, shownW: number): this {
    this.boil = (px * this.art.w) / shownW;
    return this;
  }

  static has(name: string): boolean {
    return cache.has(name);
  }

  /** Where a point of the drawing (its own px) is on the canvas, as a fraction (for setOrigin). */
  origin(px: number, py: number): { x: number; y: number } {
    return { x: (this.pad + px * this.s) / this.tex.width, y: (this.pad + py * this.s) / this.tex.height };
  }

  /** The scale to show it `w` px wide on screen. */
  scaleFor(w: number): number {
    return w / (this.art.w * this.s);
  }

  /** Draw it again: a new drawing, bent by `deform`, with a wobble picked by `seed`. */
  draw(seed: number, deform: Deform | null): void {
    const { ctx, art, s, pad } = this;
    ctx.clearRect(0, 0, this.tex.width, this.tex.height);
    const hw = art.w / 2;
    const hh = art.h / 2;
    const b = this.boil;
    // a smooth wobble field: the whole outline drifts a little, differently each drawing
    const p1 = seed * 2.17;
    const p2 = seed * 3.71 + 1.3;
    for (const layer of art.layers) {
      ctx.beginPath();
      for (const path of layer.p) {
        const n = path.length / 2;
        const xs = new Array<number>(n);
        const ys = new Array<number>(n);
        for (let i = 0; i < n; i++) {
          let x = path[i * 2];
          let y = path[i * 2 + 1];
          x += Math.sin(y * 0.09 + p1) * b + Math.sin(x * 0.21 + p2 * 1.7) * b * 0.35;
          y += Math.cos(x * 0.08 + p2) * b + Math.cos(y * 0.19 + p1 * 1.3) * b * 0.35;
          if (deform) {
            const d = deform((x - hw) / hw, (y - hh) / hh);
            x = d.u * hw + hw;
            y = d.v * hh + hh;
          }
          xs[i] = pad + x * s;
          ys[i] = pad + y * s;
        }
        // a smooth inked curve through the points (each corner rounded off), not a polygon
        ctx.moveTo((xs[n - 1] + xs[0]) / 2, (ys[n - 1] + ys[0]) / 2);
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          ctx.quadraticCurveTo(xs[i], ys[i], (xs[i] + xs[j]) / 2, (ys[i] + ys[j]) / 2);
        }
        ctx.closePath();
      }
      ctx.fillStyle = layer.c;
      ctx.fill('evenodd');
      // a hair of the same colour round each shape closes the seams between tones
      ctx.strokeStyle = layer.c;
      ctx.lineWidth = 1;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    this.tex.refresh();
  }

  destroy(): void {
    this.tex.destroy();
  }
}
