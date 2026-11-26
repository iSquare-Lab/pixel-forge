import type { Change } from '../editor';
import { drawThumb } from '../render';
import type { App } from './app';
import { $ } from './dom';

export interface FramesPanel {
  /** Rebuilds the frame list and the move/delete buttons. */
  render(): void;
  /** Redraws the current frame's thumbnail only. */
  updateThumb(): void;
  /** Moves to another frame (clamped) and redraws. */
  select(index: number): void;
}

export function initFramesPanel(app: App): FramesPanel {
  const list = $<HTMLOListElement>('frame-list');
  const count = $('frame-count');
  const left = $<HTMLButtonElement>('frame-left');
  const right = $<HTMLButtonElement>('frame-right');
  const del = $<HTMLButtonElement>('frame-del');

  const currentButton = (): HTMLButtonElement | null =>
    list.querySelector<HTMLButtonElement>(`[data-frame="${app.editor.frame}"]`);

  function render(): void {
    const { sprite, frame } = app.editor;
    count.textContent = String(sprite.frames.length);
    list.innerHTML = sprite.frames
      .map(
        (_, i) =>
          `<li><button type="button" class="frame${i === frame ? ' is-current' : ''}" data-frame="${i}" aria-current="${i === frame}" aria-label="Frame ${i + 1}"><canvas class="thumb" aria-hidden="true"></canvas><span class="frame-num" aria-hidden="true">${i + 1}</span></button></li>`,
      )
      .join('');
    list.querySelectorAll<HTMLCanvasElement>('canvas').forEach((c, i) => drawThumb(c, sprite.frames[i], sprite));
    currentButton()?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    del.disabled = sprite.frames.length <= 1;
    left.disabled = frame === 0;
    right.disabled = frame === sprite.frames.length - 1;
  }

  const panel: FramesPanel = {
    render,
    updateThumb() {
      const canvas = currentButton()?.querySelector('canvas');
      if (canvas) drawThumb(canvas, app.editor.currentFrame, app.editor.sprite);
    },
    select(index) {
      app.editor.selectFrame(index);
      render();
      app.render();
    },
  };

  list.addEventListener('click', (event) => {
    const b = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-frame]');
    if (!b) return;
    panel.select(Number(b.dataset.frame));
    currentButton()?.focus();
  });

  /**
   * Runs a frame action from one of the buttons. When that button ends up disabled (the last frame
   * deleted down to one, or a frame moved to the first or last slot), focus moves to the current
   * frame instead of falling back to the page.
   */
  const action = (button: HTMLButtonElement, run: () => Change): void => {
    button.addEventListener('click', () => {
      if (run() === 'none') return;
      app.framesChanged();
      if (button.disabled) currentButton()?.focus();
    });
  };
  action($('frame-add'), () => app.editor.addFrame());
  action($('frame-dup'), () => app.editor.duplicateFrame());
  action(del, () => app.editor.deleteFrame());
  action(left, () => app.editor.moveFrame(-1));
  action(right, () => app.editor.moveFrame(1));

  return panel;
}
