import { FPS_MAX, FPS_MIN, MAX_FRAMES, MAX_SIZE, MIN_SIZE, TRANSPARENT, type Frame, type Sprite } from './model';
import { CUSTOM_ID, CUSTOM_LIMIT, PRESETS } from './palettes';

const DEFAULT_FPS = 8;
const DEFAULT_PALETTE = 'forge16';

export interface SavedProject {
  sprite: Sprite;
  fps: number;
  isExample: boolean;
  customPalette: string[];
  paletteId: string;
}

interface StoredShape {
  v: 1;
  w: number;
  h: number;
  fps: number;
  example: boolean;
  frames: string[];
  custom: string[];
  palette: string;
}

/** Run-length encodes a frame as "count*rrggbb" tokens ("-" for transparent), comma separated. */
export function encodeFrame(frame: Frame): string {
  const tokens: string[] = [];
  let i = 0;
  while (i < frame.length) {
    const color = frame[i];
    let run = 1;
    while (i + run < frame.length && frame[i + run] === color) run += 1;
    const value = color === TRANSPARENT ? '-' : (color & 0xffffff).toString(16).padStart(6, '0');
    tokens.push(run === 1 ? value : `${run}*${value}`);
    i += run;
  }
  return tokens.join(',');
}

export function decodeFrame(text: string, length: number): Frame | null {
  const frame = new Int32Array(length).fill(TRANSPARENT);
  let i = 0;
  for (const token of text.split(',')) {
    const star = token.indexOf('*');
    const count = star === -1 ? '1' : token.slice(0, star);
    const value = star === -1 ? token : token.slice(star + 1);
    if (!/^\d+$/.test(count)) return null;
    const run = Number(count);
    // A zero run adds no pixels, so "0*" can only come from damaged data.
    if (run < 1) return null;
    let color: number;
    if (value === '-') color = TRANSPARENT;
    else if (/^[0-9a-f]{6}$/.test(value)) color = Number.parseInt(value, 16);
    else return null;
    if (i + run > length) return null;
    frame.fill(color, i, i + run);
    i += run;
  }
  return i === length ? frame : null;
}

export function serializeProject(project: SavedProject): string {
  const data: StoredShape = {
    v: 1,
    w: project.sprite.width,
    h: project.sprite.height,
    fps: project.fps,
    example: project.isExample,
    frames: project.sprite.frames.map(encodeFrame),
    custom: project.customPalette,
    palette: project.paletteId,
  };
  return JSON.stringify(data);
}

export function deserializeProject(text: string): SavedProject | null {
  let data: Partial<StoredShape>;
  try {
    data = JSON.parse(text) as Partial<StoredShape>;
  } catch {
    return null;
  }
  if (!data || data.v !== 1) return null;
  const { w, h } = data;
  if (!Number.isInteger(w) || !Number.isInteger(h)) return null;
  const width = w as number;
  const height = h as number;
  if (width < MIN_SIZE || width > MAX_SIZE || height < MIN_SIZE || height > MAX_SIZE) return null;
  if (!Array.isArray(data.frames) || data.frames.length === 0 || data.frames.length > MAX_FRAMES) return null;
  const frames: Frame[] = [];
  for (const encoded of data.frames) {
    if (typeof encoded !== 'string') return null;
    const frame = decodeFrame(encoded, width * height);
    if (!frame) return null;
    frames.push(frame);
  }
  return {
    sprite: { width, height, frames },
    fps: readFps(data.fps),
    isExample: data.example === true,
    customPalette: readCustomPalette(data.custom),
    paletteId: readPaletteId(data.palette),
  };
}

/** The preview speed, rounded and kept inside the slider's range. */
function readFps(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_FPS;
  return Math.min(FPS_MAX, Math.max(FPS_MIN, Math.round(value)));
}

/** Valid "#rrggbb" colours, lowercased (swatches compare lowercase hex), without repeats, at most CUSTOM_LIMIT. */
function readCustomPalette(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const colors: string[] = [];
  for (const c of value) {
    if (typeof c !== 'string' || !/^#[0-9a-f]{6}$/i.test(c)) continue;
    const hex = c.toLowerCase();
    if (!colors.includes(hex)) colors.push(hex);
    if (colors.length === CUSTOM_LIMIT) break;
  }
  return colors;
}

function readPaletteId(value: unknown): string {
  if (value === CUSTOM_ID || PRESETS.some((p) => p.id === value)) return value as string;
  return DEFAULT_PALETTE;
}

export const PROJECT_KEY = 'pixel-forge:project';
/** Where a saved project that could not be read is kept, so a bad load never loses it. */
export const BACKUP_KEY = 'pixel-forge:project-backup';

export type LoadResult =
  | { status: 'loaded'; project: SavedProject }
  /** Nothing saved yet, or storage is blocked: start with the example. */
  | { status: 'empty' }
  /** A saved project could not be read; its text is kept under BACKUP_KEY (backedUp says if that worked). */
  | { status: 'damaged'; backedUp: boolean };

type ProjectStorage = Pick<Storage, 'getItem' | 'setItem'>;

function browserStorage(): ProjectStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadProject(storage: ProjectStorage | null = browserStorage()): LoadResult {
  let text: string | null;
  try {
    text = storage ? storage.getItem(PROJECT_KEY) : null;
  } catch {
    return { status: 'empty' };
  }
  if (!text) return { status: 'empty' };
  const project = deserializeProject(text);
  if (project) return { status: 'loaded', project };
  try {
    storage?.setItem(BACKUP_KEY, text);
    return { status: 'damaged', backedUp: true };
  } catch {
    return { status: 'damaged', backedUp: false };
  }
}

/** Returns false when storage is unavailable or full. */
export function saveProject(project: SavedProject, storage: ProjectStorage | null = browserStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(PROJECT_KEY, serializeProject(project));
    return true;
  } catch {
    return false;
  }
}
