import { History } from './history';
import {
  MAX_FRAMES,
  TRANSPARENT,
  cloneSprite,
  createFrame,
  createSprite,
  framesEqual,
  inBounds,
  resizeSprite,
  type Frame,
  type Sprite,
} from './model';
import { floodFill, linePoints, rectPoints, withMirror, type Point } from './tools';

/**
 * The editor without the page: the drawing, the tools, strokes, keyboard drawing, frames and undo.
 * Every method returns what changed so the page can redraw only what it needs.
 */

export type Tool = 'pencil' | 'eraser' | 'fill' | 'line' | 'rect' | 'picker';

export const TOOLS: readonly { id: Tool; label: string; key: string }[] = [
  { id: 'pencil', label: 'Pencil', key: 'B' },
  { id: 'eraser', label: 'Eraser', key: 'E' },
  { id: 'fill', label: 'Fill', key: 'G' },
  { id: 'line', label: 'Line', key: 'L' },
  { id: 'rect', label: 'Rectangle', key: 'R' },
  { id: 'picker', label: 'Colour picker', key: 'I' },
];

/**
 * pristine: the untouched example. edited: the example with changes, still labelled for this visit and
 * saved as the user's own drawing. none: the user's own drawing.
 */
export type ExampleState = 'pristine' | 'edited' | 'none';

export interface Snapshot {
  sprite: Sprite;
  frame: number;
  example: ExampleState;
}

/**
 * none: nothing to redraw beyond the cursor or preview. pixels: the current frame changed.
 * frames: the frame list, the size or the whole drawing changed. picked: the colour was picked from
 * the canvas. transparent: the picker hit a transparent pixel. anchor: a keyboard line or rectangle
 * got its first corner.
 */
export type Change = 'none' | 'pixels' | 'frames' | 'picked' | 'transparent' | 'anchor';

export const HISTORY_LIMIT = 100;

interface Stroke {
  tool: Tool;
  color: number;
  start: Point;
  last: Point;
  filled: boolean;
  before: Snapshot;
}

const isShape = (tool: Tool): boolean => tool === 'line' || tool === 'rect';

function shapePoints(tool: Tool, a: Point, b: Point, filled: boolean): Point[] {
  return tool === 'rect' ? rectPoints(a.x, a.y, b.x, b.y, filled) : linePoints(a.x, a.y, b.x, b.y);
}

export class Editor {
  sprite: Sprite;
  frame = 0;
  tool: Tool = 'pencil';
  color: number;
  mirror = false;
  example: ExampleState;
  /** Pixels of a line or rectangle being drawn: shown, not yet applied. */
  preview: Point[] = [];
  /** The keyboard cursor while the canvas is driven from the keyboard. */
  cursor: Point | null = null;
  /** First corner of a line or rectangle drawn from the keyboard. */
  anchor: Point | null = null;
  readonly history = new History<Snapshot>(HISTORY_LIMIT);
  private stroke: Stroke | null = null;

  constructor(init: { sprite: Sprite; isExample: boolean; color: number }) {
    this.sprite = init.sprite;
    this.example = init.isExample ? 'pristine' : 'none';
    this.color = init.color;
  }

  get currentFrame(): Frame {
    return this.sprite.frames[this.frame];
  }

  /** The flag that is saved: only the untouched example opens as the example next time. */
  get isExample(): boolean {
    return this.example === 'pristine';
  }

  get drawing(): boolean {
    return this.stroke !== null;
  }

  setTool(tool: Tool): void {
    this.tool = tool;
    this.anchor = null;
    this.preview = [];
  }

  /* ---------- pointer strokes ---------- */

  /** Starts a stroke at p. `erase` turns any tool into the eraser (right click); `filled` is Shift. */
  begin(p: Point, erase = false, filled = false): Change {
    const tool: Tool = erase ? 'eraser' : this.tool;
    if (tool === 'picker') return this.pick(p);
    const color = tool === 'eraser' ? TRANSPARENT : this.color;
    if (tool === 'fill') {
      if (!inBounds(this.sprite, p.x, p.y)) return 'none';
      const before = this.snapshot();
      const { width, height } = this.sprite;
      let changed = floodFill(this.currentFrame, width, height, p.x, p.y, color);
      if (this.mirror) changed += floodFill(this.currentFrame, width, height, width - 1 - p.x, p.y, color);
      if (changed === 0) return 'none';
      this.commit(before);
      return 'pixels';
    }
    this.stroke = { tool, color, start: p, last: p, filled, before: this.snapshot() };
    if (isShape(tool)) this.preview = this.mirrored(shapePoints(tool, p, p, filled));
    else this.plot([p], color);
    return 'none';
  }

  move(p: Point, filled = false): void {
    const stroke = this.stroke;
    if (!stroke) return;
    if (isShape(stroke.tool)) {
      stroke.filled = filled;
      this.preview = this.mirrored(shapePoints(stroke.tool, stroke.start, p, filled));
    } else {
      this.plot(linePoints(stroke.last.x, stroke.last.y, p.x, p.y), stroke.color);
    }
    stroke.last = p;
  }

  /** Applies a line or rectangle and records the stroke for undo, unless it changed nothing. */
  end(): Change {
    const stroke = this.stroke;
    if (!stroke) return 'none';
    this.stroke = null;
    if (isShape(stroke.tool)) {
      this.plot(shapePoints(stroke.tool, stroke.start, stroke.last, stroke.filled), stroke.color);
      this.preview = [];
    }
    if (framesEqual(stroke.before.sprite.frames[stroke.before.frame], this.currentFrame)) return 'none';
    this.commit(stroke.before);
    return 'pixels';
  }

  /* ---------- keyboard drawing ---------- */

  /** Puts the keyboard cursor in the middle of the canvas unless it is already there. */
  showCursor(): Point {
    this.cursor ??= { x: Math.floor(this.sprite.width / 2), y: Math.floor(this.sprite.height / 2) };
    return this.cursor;
  }

  hideCursor(): void {
    this.cursor = null;
    this.anchor = null;
    this.preview = [];
  }

  moveCursor(dx: number, dy: number, filled = false): Point {
    const from = this.showCursor();
    const to = {
      x: Math.min(this.sprite.width - 1, Math.max(0, from.x + dx)),
      y: Math.min(this.sprite.height - 1, Math.max(0, from.y + dy)),
    };
    this.cursor = to;
    if (this.anchor && isShape(this.tool)) this.preview = this.mirrored(shapePoints(this.tool, this.anchor, to, filled));
    return to;
  }

  /** Space or Enter: uses the tool at the cursor. Lines and rectangles take two presses. */
  press(filled = false): Change {
    const p = this.showCursor();
    if (!isShape(this.tool)) {
      const change = this.begin(p, false, filled);
      return this.drawing ? this.end() : change;
    }
    if (!this.anchor) {
      this.anchor = p;
      this.preview = this.mirrored(shapePoints(this.tool, p, p, filled));
      return 'anchor';
    }
    const before = this.snapshot();
    this.plot(shapePoints(this.tool, this.anchor, p, filled), this.color);
    this.anchor = null;
    this.preview = [];
    if (framesEqual(before.sprite.frames[before.frame], this.currentFrame)) return 'none';
    this.commit(before);
    return 'pixels';
  }

  /** Escape: drops the first corner of a keyboard line or rectangle. */
  cancelShape(): boolean {
    if (!this.anchor) return false;
    this.anchor = null;
    this.preview = [];
    return true;
  }

  /* ---------- frames ---------- */

  selectFrame(index: number): void {
    this.frame = Math.max(0, Math.min(this.sprite.frames.length - 1, index));
  }

  /** False once the project holds MAX_FRAMES frames. */
  get canAddFrame(): boolean {
    return this.sprite.frames.length < MAX_FRAMES;
  }

  addFrame(): Change {
    if (!this.canAddFrame) return 'none';
    return this.structural(() => {
      this.sprite.frames.splice(this.frame + 1, 0, createFrame(this.sprite.width, this.sprite.height));
      this.frame += 1;
    });
  }

  duplicateFrame(): Change {
    if (!this.canAddFrame) return 'none';
    return this.structural(() => {
      this.sprite.frames.splice(this.frame + 1, 0, this.currentFrame.slice());
      this.frame += 1;
    });
  }

  deleteFrame(): Change {
    if (this.sprite.frames.length <= 1) return 'none';
    return this.structural(() => {
      this.sprite.frames.splice(this.frame, 1);
      this.frame = Math.min(this.frame, this.sprite.frames.length - 1);
    });
  }

  moveFrame(delta: number): Change {
    const to = this.frame + delta;
    if (to < 0 || to >= this.sprite.frames.length || delta === 0) return 'none';
    return this.structural(() => {
      const frames = this.sprite.frames;
      [frames[this.frame], frames[to]] = [frames[to], frames[this.frame]];
      this.frame = to;
    });
  }

  /* ---------- whole drawing ---------- */

  /** Empties the canvas at the same size and drops the example label. Undo brings both back. */
  clearExample(): Change {
    return this.replace(createSprite(this.sprite.width, this.sprite.height));
  }

  /** Starts a blank canvas; nothing happens when the canvas already is a blank one of that size. */
  newBlank(size: number): Change {
    const { width, height, frames } = this.sprite;
    const blank = frames.length === 1 && frames[0].every((c) => c === TRANSPARENT);
    if (blank && width === size && height === size && this.example === 'none') return 'none';
    return this.replace(createSprite(size, size));
  }

  /** Resizes every frame, keeping the drawing centred. */
  resize(size: number): Change {
    if (size === this.sprite.width && size === this.sprite.height) return 'none';
    return this.replace(resizeSprite(this.sprite, size, size), this.frame);
  }

  undo(): boolean {
    const previous = this.history.undo(this.snapshot());
    if (!previous) return false;
    this.restore(previous);
    return true;
  }

  redo(): boolean {
    const next = this.history.redo(this.snapshot());
    if (!next) return false;
    this.restore(next);
    return true;
  }

  /* ---------- internals ---------- */

  snapshot(): Snapshot {
    return { sprite: cloneSprite(this.sprite), frame: this.frame, example: this.example };
  }

  private restore(snapshot: Snapshot): void {
    this.setDrawing(snapshot.sprite, snapshot.frame);
    this.example = snapshot.example;
  }

  private setDrawing(sprite: Sprite, frame: number): void {
    this.stroke = null;
    this.anchor = null;
    this.preview = [];
    this.sprite = sprite;
    this.frame = Math.min(frame, sprite.frames.length - 1);
    if (this.cursor && !inBounds(sprite, this.cursor.x, this.cursor.y)) this.cursor = null;
  }

  /** Records `before` for undo; the first change to the untouched example makes it an edited example. */
  private commit(before: Snapshot): void {
    this.history.record(before);
    if (this.example === 'pristine') this.example = 'edited';
  }

  private structural(change: () => void): Change {
    const before = this.snapshot();
    change();
    this.commit(before);
    return 'frames';
  }

  /** Swaps in a new drawing. It is the user's own from now on, so the example label goes. */
  private replace(sprite: Sprite, frame = 0): Change {
    this.history.record(this.snapshot());
    this.setDrawing(sprite, frame);
    this.example = 'none';
    return 'frames';
  }

  private pick(p: Point): Change {
    if (!inBounds(this.sprite, p.x, p.y)) return 'none';
    const color = this.currentFrame[p.y * this.sprite.width + p.x];
    if (color === TRANSPARENT) return 'transparent';
    this.color = color;
    this.setTool('pencil');
    return 'picked';
  }

  private mirrored(points: Point[]): Point[] {
    return withMirror(points, this.sprite.width, this.mirror);
  }

  private plot(points: Point[], color: number): void {
    const frame = this.currentFrame;
    for (const p of this.mirrored(points)) {
      if (inBounds(this.sprite, p.x, p.y)) frame[p.y * this.sprite.width + p.x] = color;
    }
  }
}
