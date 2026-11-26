import { describe, expect, it } from 'vitest';
import { Editor, HISTORY_LIMIT } from '../src/editor';
import { createExampleSprite } from '../src/example';
import { History } from '../src/history';
import { MAX_FRAMES, TRANSPARENT, createSprite } from '../src/model';

const RED = 0xff0000;
const BLUE = 0x0000ff;

function blank(size = 8): Editor {
  return new Editor({ sprite: createSprite(size, size), isExample: false, color: RED });
}

const example = (): Editor => new Editor({ sprite: createExampleSprite(), isExample: true, color: RED });

const at = (editor: Editor, x: number, y: number): number => editor.currentFrame[y * editor.sprite.width + x];

/** Draws a pencil (or current tool) stroke through the given points. */
function stroke(editor: Editor, points: [number, number][], options: { erase?: boolean; filled?: boolean } = {}) {
  const [first, ...rest] = points;
  editor.begin({ x: first[0], y: first[1] }, options.erase, options.filled);
  for (const [x, y] of rest) editor.move({ x, y }, options.filled);
  return editor.end();
}

describe('History', () => {
  it('undoes and redoes in order, and a new change clears redo', () => {
    const h = new History<number>();
    h.record(1);
    h.record(2);
    expect(h.undo(3)).toBe(2);
    expect(h.undo(2)).toBe(1);
    expect(h.undo(1)).toBeNull();
    expect(h.redo(1)).toBe(2);
    expect(h.canRedo).toBe(true);
    h.record(2);
    expect(h.canRedo).toBe(false);
  });

  it('keeps only the newest entries', () => {
    const h = new History<number>(3);
    for (let i = 0; i < 5; i += 1) h.record(i);
    expect(h.size).toBe(3);
    expect(h.undo(5)).toBe(4);
    expect(h.undo(4)).toBe(3);
    expect(h.undo(3)).toBe(2);
    expect(h.undo(2)).toBeNull();
  });
});

describe('pencil and eraser strokes', () => {
  it('draws a connected stroke and undoes it in one step', () => {
    const e = blank();
    expect(stroke(e, [[0, 0], [3, 0]])).toBe('pixels');
    expect([0, 1, 2, 3].map((x) => at(e, x, 0))).toEqual([RED, RED, RED, RED]);
    expect(e.history.size).toBe(1);
    expect(e.undo()).toBe(true);
    expect(at(e, 2, 0)).toBe(TRANSPARENT);
    expect(e.redo()).toBe(true);
    expect(at(e, 2, 0)).toBe(RED);
  });

  it('records no undo step when a stroke changes nothing', () => {
    const e = blank();
    stroke(e, [[1, 1]]);
    expect(e.history.size).toBe(1);
    // Same colour over the same pixel, and erasing empty pixels: nothing changes.
    expect(stroke(e, [[1, 1]])).toBe('none');
    expect(stroke(e, [[5, 5], [6, 6]], { erase: true })).toBe('none');
    expect(e.history.size).toBe(1);
  });

  it('keeps redo after a click that changed nothing', () => {
    const e = blank();
    stroke(e, [[1, 1]]);
    e.undo();
    expect(e.history.canRedo).toBe(true);
    stroke(e, [[4, 4]], { erase: true });
    expect(e.history.canRedo).toBe(true);
  });

  it('erases with right click whatever the tool is', () => {
    const e = blank();
    stroke(e, [[2, 2]]);
    e.setTool('rect');
    expect(stroke(e, [[2, 2]], { erase: true })).toBe('pixels');
    expect(at(e, 2, 2)).toBe(TRANSPARENT);
  });

  it('mirrors strokes across the vertical axis', () => {
    const e = blank();
    e.mirror = true;
    stroke(e, [[1, 3]]);
    expect(at(e, 1, 3)).toBe(RED);
    expect(at(e, 6, 3)).toBe(RED);
  });
});

describe('lines, rectangles, fill and picker', () => {
  it('previews a line while dragging and applies it on release', () => {
    const e = blank();
    e.setTool('line');
    e.begin({ x: 0, y: 0 });
    e.move({ x: 3, y: 3 });
    expect(e.preview).toHaveLength(4);
    expect(at(e, 1, 1)).toBe(TRANSPARENT);
    expect(e.end()).toBe('pixels');
    expect(e.preview).toEqual([]);
    expect([0, 1, 2, 3].map((i) => at(e, i, i))).toEqual([RED, RED, RED, RED]);
  });

  it('draws an outline rectangle, or a filled one with Shift', () => {
    const e = blank();
    e.setTool('rect');
    stroke(e, [[0, 0], [2, 2]]);
    expect(at(e, 1, 1)).toBe(TRANSPARENT);
    stroke(e, [[4, 4], [6, 6]], { filled: true });
    expect(at(e, 5, 5)).toBe(RED);
  });

  it('fills an area as one undo step and skips a fill that changes nothing', () => {
    const e = blank(4);
    e.setTool('fill');
    expect(e.begin({ x: 0, y: 0 })).toBe('pixels');
    expect(e.currentFrame.every((c) => c === RED)).toBe(true);
    expect(e.begin({ x: 1, y: 1 })).toBe('none');
    expect(e.history.size).toBe(1);
    expect(e.begin({ x: 9, y: 9 })).toBe('none');
  });

  it('picks a colour and switches back to the pencil', () => {
    const e = blank();
    e.color = BLUE;
    stroke(e, [[3, 3]]);
    e.color = RED;
    e.setTool('picker');
    expect(e.begin({ x: 0, y: 0 })).toBe('transparent');
    expect(e.begin({ x: 3, y: 3 })).toBe('picked');
    expect(e.color).toBe(BLUE);
    expect(e.tool).toBe('pencil');
    expect(e.history.size).toBe(1);
  });
});

describe('keyboard drawing', () => {
  it('moves a cursor that stays on the canvas', () => {
    const e = blank();
    expect(e.showCursor()).toEqual({ x: 4, y: 4 });
    for (let i = 0; i < 10; i += 1) e.moveCursor(-1, 0);
    expect(e.cursor).toEqual({ x: 0, y: 4 });
    e.moveCursor(0, 99);
    expect(e.cursor).toEqual({ x: 0, y: 7 });
  });

  it('draws one pixel per press with the pencil, and records only real changes', () => {
    const e = blank();
    e.showCursor();
    expect(e.press()).toBe('pixels');
    expect(at(e, 4, 4)).toBe(RED);
    expect(e.press()).toBe('none');
    expect(e.history.size).toBe(1);
  });

  it('draws a line with two presses and cancels with Escape', () => {
    const e = blank();
    e.setTool('line');
    e.showCursor();
    expect(e.press()).toBe('anchor');
    e.moveCursor(2, 0);
    expect(e.preview).toHaveLength(3);
    expect(e.cancelShape()).toBe(true);
    expect(e.preview).toEqual([]);
    expect(e.press()).toBe('anchor');
    e.moveCursor(-2, 0);
    expect(e.press()).toBe('pixels');
    expect([4, 5, 6].map((x) => at(e, x, 4))).toEqual([RED, RED, RED]);
    expect(e.anchor).toBeNull();
  });
});

describe('the example', () => {
  it('keeps its label while being edited but is saved as the user’s drawing', () => {
    const e = example();
    expect(e.isExample).toBe(true);
    stroke(e, [[0, 15]]);
    expect(e.example).toBe('edited');
    expect(e.isExample).toBe(false);
  });

  it('comes back with its label when Clear example is undone', () => {
    const e = example();
    const before = e.sprite.frames.map((f) => f.slice());
    e.clearExample();
    expect(e.example).toBe('none');
    expect(e.sprite.frames).toHaveLength(1);
    e.undo();
    expect(e.example).toBe('pristine');
    expect(e.isExample).toBe(true);
    expect(e.sprite.frames).toEqual(before);
    e.redo();
    expect(e.example).toBe('none');
  });

  it('skips New when the canvas already is blank at that size', () => {
    const e = blank(16);
    expect(e.newBlank(16)).toBe('none');
    expect(e.history.size).toBe(0);
    expect(e.newBlank(32)).toBe('frames');
    expect(e.history.size).toBe(1);
    stroke(e, [[0, 0]]);
    expect(e.newBlank(32)).toBe('frames');
  });

  it('is replaced by New and by Resize', () => {
    const e = example();
    e.newBlank(32);
    expect(e.example).toBe('none');
    expect(e.sprite.width).toBe(32);
    e.undo();
    expect(e.example).toBe('pristine');
    expect(e.resize(16)).toBe('none');
    expect(e.resize(24)).toBe('frames');
    expect(e.example).toBe('none');
  });
});

describe('frames', () => {
  it('adds, duplicates, moves and deletes frames with undo', () => {
    const e = blank();
    stroke(e, [[0, 0]]);
    e.duplicateFrame();
    expect(e.frame).toBe(1);
    expect(at(e, 0, 0)).toBe(RED);
    e.addFrame();
    expect(e.sprite.frames).toHaveLength(3);
    expect(e.moveFrame(1)).toBe('none');
    expect(e.moveFrame(-2)).toBe('frames');
    expect(e.frame).toBe(0);
    expect(at(e, 0, 0)).toBe(TRANSPARENT);
    e.deleteFrame();
    expect(e.sprite.frames).toHaveLength(2);
    e.undo();
    expect(e.sprite.frames).toHaveLength(3);
  });

  it(`stops adding and duplicating at ${MAX_FRAMES} frames`, () => {
    const e = blank();
    for (let i = 1; i < MAX_FRAMES - 1; i += 1) e.addFrame();
    expect(e.sprite.frames).toHaveLength(MAX_FRAMES - 1);
    expect(e.canAddFrame).toBe(true);
    expect(e.duplicateFrame()).toBe('frames');
    expect(e.sprite.frames).toHaveLength(MAX_FRAMES);
    expect(e.canAddFrame).toBe(false);
    const steps = e.history.size;
    expect(e.addFrame()).toBe('none');
    expect(e.duplicateFrame()).toBe('none');
    expect(e.sprite.frames).toHaveLength(MAX_FRAMES);
    expect(e.history.size).toBe(steps);
    e.deleteFrame();
    expect(e.canAddFrame).toBe(true);
  });

  it('never deletes the last frame', () => {
    const e = blank();
    expect(e.deleteFrame()).toBe('none');
    expect(e.history.size).toBe(0);
  });

  it(`keeps at most ${HISTORY_LIMIT} undo steps`, () => {
    const e = blank();
    for (let i = 0; i < HISTORY_LIMIT + 20; i += 1) e.addFrame();
    expect(e.history.size).toBe(HISTORY_LIMIT);
  });
});
