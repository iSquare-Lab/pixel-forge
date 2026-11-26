import { icons } from '../icons';
import { drawFrame } from '../render';
import type { App } from './app';
import { $ } from './dom';

export interface Preview {
  /** Shows the current frame while paused; call after any drawing change. */
  refresh(): void;
  togglePlay(): void;
}

/** The small animated preview with play/pause and the speed slider. */
export function initPreview(app: App): Preview {
  const canvas = $<HTMLCanvasElement>('preview');
  const play = $<HTMLButtonElement>('play');
  const fps = $<HTMLInputElement>('fps');
  const fpsOut = $<HTMLOutputElement>('fps-out');
  const ctx = canvas.getContext('2d');
  const { settings } = app;
  let index = 0;
  let lastTick = 0;

  function draw(): void {
    if (!ctx) return;
    const { width, height, frames } = app.editor.sprite;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.clearRect(0, 0, width, height);
    drawFrame(ctx, frames[index % frames.length], width, 1);
  }

  function tick(time: number): void {
    if (settings.playing) {
      const interval = 1000 / settings.fps;
      if (time - lastTick >= interval) {
        lastTick = time - ((time - lastTick) % interval);
        index = (index + 1) % app.editor.sprite.frames.length;
        draw();
      }
    }
    window.requestAnimationFrame(tick);
  }

  function renderPlayButton(): void {
    play.innerHTML = settings.playing ? icons.pause : icons.play;
    play.setAttribute('aria-label', settings.playing ? 'Pause preview' : 'Play preview');
  }

  const preview: Preview = {
    refresh() {
      if (settings.playing) index = Math.min(index, app.editor.sprite.frames.length - 1);
      else index = app.editor.frame;
      draw();
    },
    togglePlay() {
      settings.playing = !settings.playing;
      if (!settings.playing) preview.refresh();
      renderPlayButton();
    },
  };

  play.addEventListener('click', preview.togglePlay);
  fps.value = String(settings.fps);
  fpsOut.textContent = `${settings.fps} fps`;
  fps.addEventListener('input', () => {
    settings.fps = Number(fps.value);
    fpsOut.textContent = `${settings.fps} fps`;
    app.save();
  });

  renderPlayButton();
  draw();
  window.requestAnimationFrame(tick);
  return preview;
}
