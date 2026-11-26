import type { Change } from '../editor';
import { colorToHex, inBounds } from '../model';
import type { CanvasView } from '../render';
import type { App } from './app';
import { $, toast } from './dom';

export interface CanvasInput {
  /** Shows the canvas size in the status bar (after the size changed or the pointer left). */
  showSize(): void;
}

const MOVES: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * Mouse, pen, touch and keyboard drawing on the big canvas. The status bar shows the pixel under the
 * pointer silently; only keyboard moves are announced, through a separate live region.
 */
export function initCanvasInput(app: App, view: CanvasView): CanvasInput {
  const { editor } = app;
  const canvas = view.canvas;
  const status = $('status-pos');
  const announcer = $('canvas-announce');
  let pointerId: number | null = null;

  const sizeLabel = (): string => `${editor.sprite.width} × ${editor.sprite.height}`;
  const announce = (text: string): void => {
    status.textContent = text;
    announcer.textContent = text;
  };

  /** Handles what a press or stroke changed. */
  function changed(change: Change): void {
    if (change === 'pixels') app.pixelsChanged();
    else if (change === 'picked') {
      app.setTool('pencil');
      app.setColor(editor.color);
      toast(`Picked ${colorToHex(editor.color).toUpperCase()}`);
    } else if (change === 'transparent') toast('That pixel is transparent');
    else app.render();
  }

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  canvas.addEventListener('pointerdown', (event) => {
    if ((event.button !== 0 && event.button !== 2) || pointerId !== null) return;
    event.preventDefault();
    editor.hideCursor();
    const change = editor.begin(view.pixelAt(event), event.button === 2, event.shiftKey);
    if (editor.drawing) {
      pointerId = event.pointerId;
      canvas.setPointerCapture(event.pointerId);
    }
    changed(change);
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = view.pixelAt(event);
    const inside = inBounds(editor.sprite, p.x, p.y);
    const moved = !view.hover || view.hover.x !== p.x || view.hover.y !== p.y;
    view.hover = inside ? p : null;
    if (event.pointerId === pointerId) editor.move(p, event.shiftKey);
    if (moved || event.pointerId === pointerId) app.render();
    if (moved) status.textContent = inside ? `x ${p.x}, y ${p.y}` : sizeLabel();
  });

  const finish = (event: PointerEvent): void => {
    if (event.pointerId !== pointerId) return;
    pointerId = null;
    changed(editor.end());
  };
  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', finish);
  // If the browser drops the capture without a pointerup, the stroke still ends.
  canvas.addEventListener('lostpointercapture', finish);
  canvas.addEventListener('pointerleave', () => {
    if (pointerId !== null) return;
    view.hover = null;
    status.textContent = sizeLabel();
    app.render();
  });

  canvas.addEventListener('focus', () => {
    // Pointer clicks focus the canvas too; only show the keyboard cursor for keyboard focus.
    if (!canvas.matches(':focus-visible')) return;
    editor.showCursor();
    app.render();
  });
  canvas.addEventListener('blur', () => {
    editor.hideCursor();
    app.render();
  });

  canvas.addEventListener('keydown', (event) => {
    const move = MOVES[event.key];
    if (move) {
      event.preventDefault();
      const p = editor.moveCursor(move[0], move[1], event.shiftKey);
      announce(`x ${p.x}, y ${p.y}`);
      app.render();
      return;
    }
    if (event.key === 'Escape' && editor.cancelShape()) {
      event.preventDefault();
      announce('Cancelled');
      app.render();
      return;
    }
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    const change = editor.press(event.shiftKey);
    if (change === 'anchor' && editor.anchor) {
      announce(`Start set at x ${editor.anchor.x}, y ${editor.anchor.y}. Move and press Space again to draw.`);
      app.render();
      return;
    }
    changed(change);
  });

  return {
    showSize() {
      status.textContent = sizeLabel();
    },
  };
}
