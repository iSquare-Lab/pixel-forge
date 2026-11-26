import { describe, expect, it } from 'vitest';
import { EXAMPLE_SHAPES, createExampleSprite } from '../src/example';
import { TRANSPARENT } from '../src/model';
import { MAX_FRAMES } from '../src/model';
import {
  BACKUP_KEY,
  PROJECT_KEY,
  decodeFrame,
  deserializeProject,
  encodeFrame,
  loadProject,
  saveProject,
  serializeProject,
} from '../src/storage';

describe('example sprite', () => {
  it('has 16-pixel rows in every shape', () => {
    for (const shape of Object.values(EXAMPLE_SHAPES)) for (const row of shape) expect(row).toHaveLength(16);
  });

  it('is 16 × 16 with 8 frames that all contain pixels', () => {
    const sprite = createExampleSprite();
    expect(sprite.width).toBe(16);
    expect(sprite.frames).toHaveLength(8);
    for (const frame of sprite.frames) expect(frame.some((c) => c !== TRANSPARENT)).toBe(true);
  });
});

describe('project storage', () => {
  it('run-length encodes frames and decodes them back', () => {
    const sprite = createExampleSprite();
    for (const frame of sprite.frames) {
      const text = encodeFrame(frame);
      expect(decodeFrame(text, 256)).toEqual(frame);
    }
    expect(encodeFrame(new Int32Array([TRANSPARENT, TRANSPARENT, 0xff0000]))).toBe('2*-,ff0000');
  });

  it('round-trips a whole project', () => {
    const sprite = createExampleSprite();
    const text = serializeProject({ sprite, fps: 10, isExample: true, customPalette: ['#123456'], paletteId: 'dusk8' });
    const back = deserializeProject(text);
    expect(back?.sprite.frames).toEqual(sprite.frames);
    expect(back).toMatchObject({ fps: 10, isExample: true, customPalette: ['#123456'], paletteId: 'dusk8' });
  });

  it('rejects damaged data', () => {
    expect(deserializeProject('not json')).toBeNull();
    expect(deserializeProject('{"v":1,"w":4,"h":4,"frames":["16*-"]}')).toBeNull();
    expect(deserializeProject('{"v":1,"w":8,"h":8,"frames":["63*-"]}')).toBeNull();
    expect(decodeFrame('2*zzzzzz', 2)).toBeNull();
  });
});

describe('loading a saved project', () => {
  const frames = ['64*-'];
  const load = (extra: Record<string, unknown>) =>
    deserializeProject(JSON.stringify({ v: 1, w: 8, h: 8, frames, example: false, ...extra }));

  it('keeps the preview speed inside the slider range (1 to 24)', () => {
    expect(load({ fps: 30 })?.fps).toBe(24);
    expect(load({ fps: 0 })?.fps).toBe(1);
    expect(load({ fps: 12.4 })?.fps).toBe(12);
    expect(load({ fps: 'fast' })?.fps).toBe(8);
    expect(load({})?.fps).toBe(8);
  });

  it('falls back to Forge 16 for an unknown palette', () => {
    expect(load({ palette: 'dusk8' })?.paletteId).toBe('dusk8');
    expect(load({ palette: 'custom' })?.paletteId).toBe('custom');
    expect(load({ palette: 'gone' })?.paletteId).toBe('forge16');
    expect(load({ palette: 7 })?.paletteId).toBe('forge16');
  });

  it('lowercases My palette colours and drops invalid ones and repeats', () => {
    expect(load({ custom: ['#ABCDEF', '#abcdef', 'red', 5, '#123456'] })?.customPalette).toEqual(['#abcdef', '#123456']);
  });

  it('rejects run lengths that are not plain numbers', () => {
    expect(decodeFrame('3abc*-', 3)).toBeNull();
    expect(decodeFrame('+3*-', 3)).toBeNull();
    expect(decodeFrame('0*-,3*-', 3)).toBeNull();
    expect(decodeFrame('3*-', 3)).toEqual(new Int32Array([TRANSPARENT, TRANSPARENT, TRANSPARENT]));
  });
});

const savedWithFrames = (count: number) =>
  JSON.stringify({ v: 1, w: 8, h: 8, frames: Array.from({ length: count }, () => '64*-') });

describe('frame limit and damaged saves', () => {
  it(`loads up to ${MAX_FRAMES} frames and rejects more`, () => {
    expect(deserializeProject(savedWithFrames(MAX_FRAMES))?.sprite.frames).toHaveLength(MAX_FRAMES);
    expect(deserializeProject(savedWithFrames(MAX_FRAMES + 1))).toBeNull();
  });

  class FakeStorage {
    items = new Map<string, string>();
    failWrites = false;
    failReads = false;
    getItem(key: string): string | null {
      if (this.failReads) throw new Error('blocked');
      return this.items.get(key) ?? null;
    }
    setItem(key: string, value: string): void {
      if (this.failWrites) throw new Error('full');
      this.items.set(key, value);
    }
  }

  it('says when nothing is saved or storage is blocked', () => {
    const storage = new FakeStorage();
    expect(loadProject(storage)).toEqual({ status: 'empty' });
    storage.failReads = true;
    expect(loadProject(storage)).toEqual({ status: 'empty' });
    expect(loadProject(null)).toEqual({ status: 'empty' });
  });

  it('round-trips through storage', () => {
    const storage = new FakeStorage();
    const sprite = createExampleSprite();
    expect(saveProject({ sprite, fps: 8, isExample: true, customPalette: [], paletteId: 'forge16' }, storage)).toBe(true);
    const result = loadProject(storage);
    expect(result.status).toBe('loaded');
    expect(saveProject({ sprite, fps: 8, isExample: true, customPalette: [], paletteId: 'forge16' }, null)).toBe(false);
  });

  it('keeps a copy of a save it cannot read instead of dropping it', () => {
    const storage = new FakeStorage();
    const damaged = savedWithFrames(MAX_FRAMES + 1);
    storage.items.set(PROJECT_KEY, damaged);
    expect(loadProject(storage)).toEqual({ status: 'damaged', backedUp: true });
    expect(storage.items.get(BACKUP_KEY)).toBe(damaged);
    expect(storage.items.get(PROJECT_KEY)).toBe(damaged);
    storage.failWrites = true;
    expect(loadProject(storage)).toEqual({ status: 'damaged', backedUp: false });
  });
});
