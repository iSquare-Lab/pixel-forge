import { encodeGif } from './gif';
import type { Sprite } from './model';
import { drawFrame } from './render';
import { layoutSheet } from './spritesheet';

export type ExportFormat = 'png' | 'sheet' | 'gif';

/** Frames per row in a sprite sheet. */
export const SHEET_COLUMNS = 8;
/**
 * The most output pixels one export may have (all GIF frames together, or the whole sheet). Past this
 * the page would stall for many seconds and browsers refuse canvases this large (Safari's limit).
 */
export const EXPORT_PIXEL_LIMIT = 16_777_216;
/** Longest side browsers draw reliably on one canvas. */
export const EXPORT_SIDE_LIMIT = 16_384;
/** Above this a GIF takes a few seconds to build. */
export const EXPORT_SLOW_PIXELS = 4_194_304;

export interface ExportPlan {
  format: ExportFormat;
  /** Size of the image (one GIF frame, or the whole sheet). */
  width: number;
  height: number;
  /** Output pixels across every frame written. */
  pixels: number;
  /** One line for the dialog, e.g. "128 × 128 px · 8 frames at 8 fps". */
  summary: string;
  /** Why the export cannot run at this scale, or null. */
  problem: string | null;
  /** True when the export will make the page pause for a moment. */
  slow: boolean;
  fileName: string;
}

export function planExport(format: ExportFormat, sprite: Sprite, scale: number, fps: number, frame: number): ExportPlan {
  const { width, height, frames } = sprite;
  let plan: Omit<ExportPlan, 'problem' | 'slow'>;
  if (format === 'sheet') {
    const layout = layoutSheet(frames.length, width, height, SHEET_COLUMNS, scale);
    plan = {
      format,
      width: layout.width,
      height: layout.height,
      pixels: layout.width * layout.height,
      summary: `${layout.width} × ${layout.height} px · ${layout.columns} × ${layout.rows} frames`,
      fileName: `pixel-forge-sheet-${frames.length}f.png`,
    };
  } else if (format === 'gif') {
    plan = {
      format,
      width: width * scale,
      height: height * scale,
      pixels: width * scale * height * scale * frames.length,
      summary: `${width * scale} × ${height * scale} px · ${frames.length} frames at ${fps} fps`,
      fileName: `pixel-forge-${width}x${height}.gif`,
    };
  } else {
    plan = {
      format,
      width: width * scale,
      height: height * scale,
      pixels: width * scale * height * scale,
      summary: `${width * scale} × ${height * scale} px · frame ${frame + 1}`,
      fileName: `pixel-forge-frame-${frame + 1}.png`,
    };
  }
  const tooLarge =
    plan.pixels > EXPORT_PIXEL_LIMIT || plan.width > EXPORT_SIDE_LIMIT || plan.height > EXPORT_SIDE_LIMIT;
  return {
    ...plan,
    problem: tooLarge ? 'Too large to build in the browser. Choose a smaller scale.' : null,
    slow: !tooLarge && format === 'gif' && plan.pixels > EXPORT_SLOW_PIXELS,
  };
}

/** GIF frame delay in hundredths of a second for a preview speed in frames per second. */
export function gifDelay(fps: number): number {
  return Math.round(100 / fps);
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG encoding failed'))), 'image/png');
  });
}

/** Builds the file for a plan. PNG and sprite sheets need a DOM canvas; GIFs do not. */
export async function buildExport(plan: ExportPlan, sprite: Sprite, scale: number, fps: number, frame: number): Promise<Blob> {
  if (plan.problem) throw new Error(plan.problem);
  const { width, height, frames } = sprite;
  if (plan.format === 'gif') {
    const bytes = encodeGif({ width, height, frames, delayCs: gifDelay(fps), scale });
    return new Blob([bytes as BlobPart], { type: 'image/gif' });
  }
  const out = document.createElement('canvas');
  out.width = plan.width;
  out.height = plan.height;
  const c = out.getContext('2d');
  if (!c) throw new Error('Canvas unavailable');
  if (plan.format === 'sheet') {
    const layout = layoutSheet(frames.length, width, height, SHEET_COLUMNS, scale);
    frames.forEach((f, i) => {
      c.save();
      c.translate(layout.cells[i].x, layout.cells[i].y);
      drawFrame(c, f, width, scale);
      c.restore();
    });
  } else {
    drawFrame(c, frames[frame], width, scale);
  }
  return canvasToBlob(out);
}

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
