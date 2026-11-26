import type { Editor } from './editor';
import { TRANSPARENT, colorToHex, inBounds, type Frame, type Sprite } from './model';
import { withMirror, type Point } from './tools';

/** Draws a frame with one `size` × `size` square per pixel. */
export function drawFrame(target: CanvasRenderingContext2D, frame: Frame, width: number, size: number, alpha = 1): void {
  target.globalAlpha = alpha;
  for (let i = 0; i < frame.length; i += 1) {
    const c = frame[i];
    if (c === TRANSPARENT) continue;
    target.fillStyle = colorToHex(c);
    target.fillRect((i % width) * size, Math.floor(i / width) * size, size, size);
  }
  target.globalAlpha = 1;
}

/** Draws a frame at 1 pixel per pixel; CSS scales the thumbnail up. */
export function drawThumb(canvas: HTMLCanvasElement, frame: Frame, sprite: Pick<Sprite, 'width' | 'height'>): void {
  const { width, height } = sprite;
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d');
  if (!c) return;
  const image = c.createImageData(width, height);
  for (let i = 0; i < frame.length; i += 1) {
    const color = frame[i];
    if (color === TRANSPARENT) continue;
    image.data[i * 4] = (color >> 16) & 255;
    image.data[i * 4 + 1] = (color >> 8) & 255;
    image.data[i * 4 + 2] = color & 255;
    image.data[i * 4 + 3] = 255;
  }
  c.putImageData(image, 0, 0);
}

export interface CanvasOptions {
  onion: boolean;
  grid: boolean;
}

function themeColors(): { light: string; dark: string; grid: string; axis: string } {
  const style = getComputedStyle(document.documentElement);
  return {
    light: style.getPropertyValue('--check-a').trim() || '#ffffff',
    dark: style.getPropertyValue('--check-b').trim() || '#e5e5e5',
    grid: style.getPropertyValue('--grid-line').trim() || 'rgba(0,0,0,0.12)',
    axis: style.getPropertyValue('--accent').trim() || '#ff6b4a',
  };
}

/** The big drawing canvas: fits the stage, draws the frame, onion skin, grid, mirror axis and cursor. */
export class CanvasView {
  /** Screen pixels per sprite pixel. */
  zoom = 16;
  /** The pixel under the mouse, or null. */
  hover: Point | null = null;
  private readonly ctx: CanvasRenderingContext2D;
  private checker: CanvasPattern | null = null;
  private checkerKey = '';

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly stage: HTMLElement,
    private readonly editor: Editor,
    private readonly options: CanvasOptions,
  ) {
    this.ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  }

  /** Picks the largest whole-number zoom that fits the stage, then redraws. */
  fit(): void {
    const { width, height } = this.editor.sprite;
    const rect = this.stage.getBoundingClientRect();
    const availW = Math.max(64, rect.width - 24);
    const availH = Math.max(64, rect.height - 24);
    this.zoom = Math.max(2, Math.floor(Math.min(availW / width, availH / height)));
    const dpr = window.devicePixelRatio || 1;
    this.canvas.style.width = `${width * this.zoom}px`;
    this.canvas.style.height = `${height * this.zoom}px`;
    this.canvas.width = Math.round(width * this.zoom * dpr);
    this.canvas.height = Math.round(height * this.zoom * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.render();
  }

  /** The sprite pixel under a pointer event (may be outside the sprite). */
  pixelAt(event: MouseEvent): Point {
    const rect = this.canvas.getBoundingClientRect();
    const { width, height } = this.editor.sprite;
    return {
      x: Math.floor(((event.clientX - rect.left) / rect.width) * width),
      y: Math.floor(((event.clientY - rect.top) / rect.height) * height),
    };
  }

  /** Call after the theme changes so the checkerboard picks up the new colours. */
  themeChanged(): void {
    this.checker = null;
    this.render();
  }

  render(): void {
    const { editor, ctx, zoom } = this;
    const { width, height, frames } = editor.sprite;
    const w = width * zoom;
    const h = height * zoom;
    const colors = themeColors();
    ctx.clearRect(0, 0, w, h);
    const pattern = this.checkerPattern(Math.max(4, Math.round(zoom / 2)), colors.light, colors.dark);
    ctx.fillStyle = pattern ?? colors.light;
    ctx.fillRect(0, 0, w, h);

    if (this.options.onion && frames.length > 1) {
      if (editor.frame > 0) drawFrame(ctx, frames[editor.frame - 1], width, zoom, 0.28);
      if (editor.frame < frames.length - 1) drawFrame(ctx, frames[editor.frame + 1], width, zoom, 0.12);
    }
    drawFrame(ctx, editor.currentFrame, width, zoom);
    this.drawPreview();
    if (this.options.grid && zoom >= 6) this.drawGrid(colors.grid, w, h);
    if (editor.mirror) this.drawAxis(colors.axis, w, h);
    this.drawCursor();
  }

  private drawPreview(): void {
    const { editor, ctx, zoom } = this;
    if (editor.preview.length === 0) return;
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = colorToHex(editor.color);
    for (const p of editor.preview) {
      if (inBounds(editor.sprite, p.x, p.y)) ctx.fillRect(p.x * zoom, p.y * zoom, zoom, zoom);
    }
    ctx.globalAlpha = 1;
  }

  private drawGrid(color: string, w: number, h: number): void {
    const { ctx, zoom } = this;
    const { width, height } = this.editor.sprite;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < width; x += 1) {
      ctx.moveTo(x * zoom + 0.5, 0);
      ctx.lineTo(x * zoom + 0.5, h);
    }
    for (let y = 1; y < height; y += 1) {
      ctx.moveTo(0, y * zoom + 0.5);
      ctx.lineTo(w, y * zoom + 0.5);
    }
    ctx.stroke();
  }

  private drawAxis(color: string, w: number, h: number): void {
    const { ctx } = this;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawCursor(): void {
    const { editor, ctx, zoom } = this;
    const cursor = editor.cursor ?? this.hover;
    if (!cursor) return;
    for (const c of withMirror([cursor], editor.sprite.width, editor.mirror)) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.strokeRect(c.x * zoom + 1, c.y * zoom + 1, zoom - 2, zoom - 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 1;
      ctx.strokeRect(c.x * zoom + 2.5, c.y * zoom + 2.5, zoom - 5, zoom - 5);
    }
  }

  private checkerPattern(cell: number, a: string, b: string): CanvasPattern | null {
    const key = `${cell}|${a}|${b}`;
    if (this.checker && this.checkerKey === key) return this.checker;
    const tile = document.createElement('canvas');
    tile.width = cell * 2;
    tile.height = cell * 2;
    const t = tile.getContext('2d');
    if (!t) return null;
    t.fillStyle = a;
    t.fillRect(0, 0, cell * 2, cell * 2);
    t.fillStyle = b;
    t.fillRect(cell, 0, cell, cell);
    t.fillRect(0, cell, cell, cell);
    this.checker = this.ctx.createPattern(tile, 'repeat');
    this.checkerKey = key;
    return this.checker;
  }
}
