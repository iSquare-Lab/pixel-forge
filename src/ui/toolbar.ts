import { TOOLS, type Tool } from '../editor';
import { icons } from '../icons';
import type { App } from './app';
import { $ } from './dom';

export interface Toolbar {
  showTool(tool: Tool): void;
  toggleMirror(): void;
  toggleOnion(): void;
  toggleGrid(): void;
}

const press = (button: HTMLElement, on: boolean): void => button.setAttribute('aria-pressed', String(on));

/**
 * The tool rail: one Tab stop, arrow keys (and Home/End) move between its buttons, as a toolbar
 * should. It runs vertically on wide screens and horizontally on phones.
 */
export function initToolbar(app: App): Toolbar {
  const rail = $('rail');
  const toolButtons = $('tool-buttons');
  const mirror = $<HTMLButtonElement>('toggle-mirror');
  const onion = $<HTMLButtonElement>('toggle-onion');
  const grid = $<HTMLButtonElement>('toggle-grid');

  toolButtons.innerHTML = TOOLS.map(
    (t) =>
      `<button type="button" class="tool" data-tool="${t.id}" aria-pressed="false" aria-label="${t.label}" aria-keyshortcuts="${t.key}" title="${t.label} (${t.key})">${icons[t.id]}<span class="tool-key" aria-hidden="true">${t.key}</span></button>`,
  ).join('');

  const buttons = (): HTMLButtonElement[] => [...rail.querySelectorAll<HTMLButtonElement>('button.tool')];

  /** Roving tabindex: only the given button is in the Tab order. */
  const makeTabStop = (target: HTMLButtonElement): void => {
    for (const b of buttons()) b.tabIndex = b === target ? 0 : -1;
  };

  const horizontal = window.matchMedia('(max-width: 680px)');
  const orient = (): void => rail.setAttribute('aria-orientation', horizontal.matches ? 'horizontal' : 'vertical');
  horizontal.addEventListener('change', orient);
  orient();

  rail.addEventListener('keydown', (event) => {
    const list = buttons();
    const index = list.indexOf(event.target as HTMLButtonElement);
    if (index < 0) return;
    const step: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    let next: number;
    if (event.key in step) next = (index + step[event.key] + list.length) % list.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = list.length - 1;
    else return;
    event.preventDefault();
    makeTabStop(list[next]);
    list[next].focus();
  });
  rail.addEventListener('focusin', (event) => {
    if (event.target instanceof HTMLButtonElement) makeTabStop(event.target);
  });

  toolButtons.addEventListener('click', (event) => {
    const b = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-tool]');
    if (b) app.setTool(b.dataset.tool as Tool);
  });

  const toolbar: Toolbar = {
    showTool(tool) {
      for (const b of toolButtons.querySelectorAll<HTMLButtonElement>('[data-tool]')) press(b, b.dataset.tool === tool);
    },
    toggleMirror() {
      app.editor.mirror = !app.editor.mirror;
      press(mirror, app.editor.mirror);
      app.render();
    },
    toggleOnion() {
      app.settings.onion = !app.settings.onion;
      press(onion, app.settings.onion);
      app.render();
    },
    toggleGrid() {
      app.settings.grid = !app.settings.grid;
      press(grid, app.settings.grid);
      app.render();
    },
  };

  mirror.addEventListener('click', toolbar.toggleMirror);
  onion.addEventListener('click', toolbar.toggleOnion);
  grid.addEventListener('click', toolbar.toggleGrid);
  press(mirror, app.editor.mirror);
  press(onion, app.settings.onion);
  press(grid, app.settings.grid);
  makeTabStop(buttons()[0]);
  return toolbar;
}
