import { describe, expect, it } from 'vitest';
import { TRANSPARENT, cloneSprite, colorToHex, createSprite, framesEqual, hexToColor } from '../src/model';
import { CUSTOM_DEFAULT, CUSTOM_ID, CUSTOM_LIMIT, PRESETS } from '../src/palettes';

describe('colours', () => {
  it('reads #rrggbb, rrggbb and #rgb, in any case', () => {
    expect(hexToColor('#57D18B')).toBe(0x57d18b);
    expect(hexToColor('57d18b')).toBe(0x57d18b);
    expect(hexToColor(' #fa0 ')).toBe(0xffaa00);
  });

  it('rejects anything else', () => {
    for (const bad of ['', '#', '#12345', '#1234567', 'red', '#ggg000', '#12 456']) expect(hexToColor(bad)).toBeNull();
  });

  it('writes lowercase #rrggbb with leading zeros', () => {
    expect(colorToHex(0x0000ff)).toBe('#0000ff');
    expect(colorToHex(0xabcdef)).toBe('#abcdef');
    expect(hexToColor(colorToHex(0x012345))).toBe(0x012345);
  });
});

describe('sprites', () => {
  it('clones deeply, so editing the copy leaves the original alone', () => {
    const sprite = createSprite(8, 8, 2);
    const copy = cloneSprite(sprite);
    copy.frames[1][3] = 0xff0000;
    expect(sprite.frames[1][3]).toBe(TRANSPARENT);
    expect(framesEqual(sprite.frames[0], copy.frames[0])).toBe(true);
    expect(framesEqual(sprite.frames[1], copy.frames[1])).toBe(false);
  });
});

describe('palettes', () => {
  it('have unique ids and names that do not clash with My palette', () => {
    const ids = PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain(CUSTOM_ID);
  });

  it('use lowercase #rrggbb colours without repeats (swatches compare them as text)', () => {
    for (const colors of [...PRESETS.map((p) => p.colors), CUSTOM_DEFAULT]) {
      for (const c of colors) expect(c).toMatch(/^#[0-9a-f]{6}$/);
      expect(new Set(colors).size).toBe(colors.length);
    }
    expect(CUSTOM_DEFAULT.length).toBeLessThanOrEqual(CUSTOM_LIMIT);
  });
});
