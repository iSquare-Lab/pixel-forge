import { describe, expect, it } from 'vitest';
import { EXPORT_PIXEL_LIMIT, buildExport, gifDelay, planExport } from '../src/export';
import { createExampleSprite } from '../src/example';
import { ByteWriter } from '../src/gif';
import { createSprite } from '../src/model';
import { shortcutFor, type KeyPress } from '../src/shortcuts';

describe('export plans', () => {
  const example = createExampleSprite();

  it('describes each format', () => {
    expect(planExport('png', example, 8, 8, 2)).toMatchObject({
      width: 128,
      summary: '128 × 128 px · frame 3',
      fileName: 'pixel-forge-frame-3.png',
      problem: null,
    });
    expect(planExport('sheet', example, 2, 8, 0).summary).toBe('256 × 32 px · 8 × 1 frames');
    expect(planExport('gif', example, 4, 12, 0)).toMatchObject({
      summary: '64 × 64 px · 8 frames at 12 fps',
      fileName: 'pixel-forge-16x16.gif',
      slow: false,
    });
  });

  it('refuses a GIF too large to build in a page and warns about slow ones', () => {
    const big = createSprite(64, 64, 256);
    const huge = planExport('gif', big, 16, 8, 0);
    expect(huge.pixels).toBeGreaterThan(EXPORT_PIXEL_LIMIT);
    expect(huge.problem).not.toBeNull();
    const slow = planExport('gif', createSprite(64, 64, 8), 16, 8, 0);
    expect(slow.problem).toBeNull();
    expect(slow.slow).toBe(true);
  });

  it('refuses a sprite sheet wider or taller than a browser canvas', () => {
    expect(planExport('sheet', createSprite(64, 64, 64), 16, 8, 0).problem).not.toBeNull();
    expect(planExport('sheet', createSprite(64, 64, 8), 16, 8, 0).problem).toBeNull();
  });

  it('builds an animated GIF file', async () => {
    const plan = planExport('gif', example, 2, 8, 0);
    const blob = await buildExport(plan, example, 2, 8, 0);
    expect(blob.type).toBe('image/gif');
    const head = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()).subarray(0, 6));
    expect(head).toBe('GIF89a');
  });

  it('will not build a refused plan', async () => {
    const big = createSprite(64, 64, 256);
    await expect(buildExport(planExport('gif', big, 16, 8, 0), big, 16, 8, 0)).rejects.toThrow();
  });

  it('turns frames per second into GIF hundredths', () => {
    expect(gifDelay(8)).toBe(13);
    expect(gifDelay(24)).toBe(4);
    expect(gifDelay(1)).toBe(100);
  });
});

describe('ByteWriter', () => {
  it('grows past its first buffer and keeps every byte', () => {
    const w = new ByteWriter(16);
    for (let i = 0; i < 1000; i += 1) w.byte(i);
    w.bytesFrom(new Uint8Array([1, 2, 3]));
    w.u16(0x1234);
    const out = w.result();
    expect(out).toHaveLength(1005);
    expect(out[999]).toBe(999 & 0xff);
    expect([...out.subarray(1000)]).toEqual([1, 2, 3, 0x34, 0x12]);
    // A copy of exactly the written bytes, not a view into the larger growing buffer.
    expect(out.buffer.byteLength).toBe(1005);
    w.byte(7);
    expect(out).toHaveLength(1005);
  });
});

const key = (k: string, mods: Partial<KeyPress> = {}): KeyPress => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});

describe('keyboard shortcuts', () => {
  it('maps letters to tools and toggles', () => {
    expect(shortcutFor(key('b'), false)).toEqual({ action: 'tool', tool: 'pencil' });
    expect(shortcutFor(key('G', { shiftKey: true }), false)).toEqual({ action: 'tool', tool: 'fill' });
    expect(shortcutFor(key('i'), false)).toEqual({ action: 'tool', tool: 'picker' });
    expect(shortcutFor(key('m'), false)).toEqual({ action: 'mirror' });
    expect(shortcutFor(key(','), false)).toEqual({ action: 'previous-frame' });
    expect(shortcutFor(key('.'), false)).toEqual({ action: 'next-frame' });
    expect(shortcutFor(key('q'), false)).toBeNull();
  });

  it('maps Ctrl or Cmd + Z / Y to undo and redo', () => {
    expect(shortcutFor(key('z', { ctrlKey: true }), false)).toEqual({ action: 'undo' });
    expect(shortcutFor(key('Z', { metaKey: true, shiftKey: true }), false)).toEqual({ action: 'redo' });
    expect(shortcutFor(key('y', { ctrlKey: true }), false)).toEqual({ action: 'redo' });
    expect(shortcutFor(key('b', { ctrlKey: true }), false)).toBeNull();
    expect(shortcutFor(key('b', { altKey: true }), false)).toBeNull();
  });

  it('leaves keys alone while the user types in a field', () => {
    expect(shortcutFor(key('b'), true)).toBeNull();
    expect(shortcutFor(key('z', { ctrlKey: true }), true)).toBeNull();
  });
});
