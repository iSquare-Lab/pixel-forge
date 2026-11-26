import '@fontsource-variable/space-grotesk/wght.css';
import '@fontsource/silkscreen/latin-400.css';
import './style.css';
import { Editor, type Tool } from './editor';
import { EXAMPLE_FPS, createExampleSprite } from './example';
import { icons, logo } from './icons';
import { SIZES } from './model';
import { CUSTOM_DEFAULT } from './palettes';
import { CanvasView } from './render';
import { shortcutFor } from './shortcuts';
import { BACKUP_KEY, loadProject, saveProject } from './storage';
import { initTheme, type Theme } from './theme';
import type { App, Settings } from './ui/app';
import { initCanvasInput } from './ui/canvas-input';
import { $, isTyping, toast } from './ui/dom';
import { initExportDialog } from './ui/export-dialog';
import { initFramesPanel } from './ui/frames-panel';
import { initPalettePanel } from './ui/palette-panel';
import { initPreview } from './ui/preview';
import { initToolbar } from './ui/toolbar';

/* ---------- state ---------- */

const loaded = loadProject();
const saved = loaded.status === 'loaded' ? loaded.project : null;
const editor = new Editor({
  sprite: saved?.sprite ?? createExampleSprite(),
  isExample: saved ? saved.isExample : true,
  color: 0x57d18b,
});
const settings: Settings = {
  onion: true,
  grid: true,
  fps: saved?.fps ?? EXAMPLE_FPS,
  playing: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  paletteId: saved?.paletteId ?? 'forge16',
  custom: saved?.customPalette.length ? saved.customPalette : [...CUSTOM_DEFAULT],
};

for (const slot of document.querySelectorAll<HTMLElement>('[data-icon]')) {
  slot.outerHTML = icons[slot.dataset.icon as keyof typeof icons] ?? '';
}
$('brand-mark').innerHTML = logo;

const els = {
  undo: $<HTMLButtonElement>('undo'),
  redo: $<HTMLButtonElement>('redo'),
  saveStatus: $('save-status'),
  banner: $('example-banner'),
  theme: $<HTMLButtonElement>('theme'),
  newDialog: $<HTMLDialogElement>('new-dialog'),
  newSize: $<HTMLSelectElement>('new-size'),
};

const view = new CanvasView($<HTMLCanvasElement>('canvas'), $('stage'), editor, settings);

/* ---------- saving ---------- */

let saveTimer = 0;
function save(): void {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    const ok = saveProject({
      sprite: editor.sprite,
      fps: settings.fps,
      isExample: editor.isExample,
      customPalette: settings.custom,
      paletteId: settings.paletteId,
    });
    els.saveStatus.textContent = ok ? 'Saved in this browser' : 'Not saved: browser storage is unavailable';
    els.saveStatus.classList.toggle('is-warning', !ok);
  }, 400);
}

/* ---------- the app the panels share ---------- */

function updateHistoryButtons(): void {
  els.undo.disabled = !editor.history.canUndo;
  els.redo.disabled = !editor.history.canRedo;
}

/**
 * The example banner stays put while the example is being edited, so the canvas never moves under
 * the pointer mid-stroke. It goes only when the drawing is replaced (Clear example, New), and Undo
 * brings it back with the drawing.
 */
function showBanner(): void {
  els.banner.hidden = editor.example === 'none';
}

const app: App = {
  editor,
  settings,
  render: () => view.render(),
  pixelsChanged() {
    view.render();
    frames.updateThumb();
    preview.refresh();
    updateHistoryButtons();
    save();
  },
  framesChanged() {
    showBanner();
    view.fit();
    frames.render();
    preview.refresh();
    canvasInput.showSize();
    updateHistoryButtons();
    save();
  },
  setTool(tool: Tool) {
    editor.setTool(tool);
    toolbar.showTool(tool);
    view.canvas.dataset.tool = tool;
    view.render();
  },
  setColor(color: number) {
    editor.color = color;
    palette.showColor(color);
    if (editor.tool === 'eraser' || editor.tool === 'picker') app.setTool('pencil');
  },
  undo() {
    if (editor.undo()) app.framesChanged();
  },
  redo() {
    if (editor.redo()) app.framesChanged();
  },
  save,
};

const toolbar = initToolbar(app);
const palette = initPalettePanel(app);
const frames = initFramesPanel(app);
const preview = initPreview(app);
const canvasInput = initCanvasInput(app, view);
initExportDialog(app);

els.undo.addEventListener('click', app.undo);
els.redo.addEventListener('click', app.redo);

/* ---------- new canvas and example ---------- */

els.newSize.innerHTML = SIZES.map((s) => `<option value="${s}">${s} × ${s}</option>`).join('');

$('new-btn').addEventListener('click', () => {
  els.newSize.value = String(editor.sprite.width);
  els.newDialog.showModal();
});

els.newDialog.addEventListener('close', () => {
  const choice = els.newDialog.returnValue;
  const size = Number(els.newSize.value);
  els.newDialog.returnValue = '';
  if (choice === 'blank') {
    if (editor.newBlank(size) === 'none') {
      toast(`The canvas is already blank at ${size} × ${size}`);
      return;
    }
    app.framesChanged();
    toast(`New ${size} × ${size} canvas`);
  } else if (choice === 'resize' && editor.resize(size) !== 'none') {
    app.framesChanged();
    toast(`Canvas resized to ${size} × ${size}`);
  }
});

$('clear-example').addEventListener('click', () => {
  editor.clearExample();
  app.framesChanged();
  view.canvas.focus();
  toast('Example cleared. Undo brings it back.');
});

/* ---------- keyboard shortcuts ---------- */

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || document.querySelector('dialog[open]')) return;
  const shortcut = shortcutFor(event, isTyping(event.target));
  if (!shortcut) return;
  if (shortcut.action === 'undo' || shortcut.action === 'redo') event.preventDefault();
  switch (shortcut.action) {
    case 'tool':
      app.setTool(shortcut.tool);
      break;
    case 'undo':
      app.undo();
      break;
    case 'redo':
      app.redo();
      break;
    case 'mirror':
      toolbar.toggleMirror();
      break;
    case 'onion':
      toolbar.toggleOnion();
      break;
    case 'grid':
      toolbar.toggleGrid();
      break;
    case 'play':
      preview.togglePlay();
      break;
    case 'previous-frame':
      frames.select(editor.frame - 1);
      break;
    case 'next-frame':
      frames.select(editor.frame + 1);
      break;
  }
});

/* ---------- theme and start ---------- */

const toggleTheme = initTheme((theme: Theme) => {
  els.theme.innerHTML = theme === 'dark' ? icons.sun : icons.moon;
  els.theme.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  view.themeChanged();
});
els.theme.addEventListener('click', toggleTheme);

new ResizeObserver(() => view.fit()).observe($('stage'));

app.setTool('pencil');
app.setColor(editor.color);
showBanner();
canvasInput.showSize();
els.saveStatus.textContent = saved ? 'Saved in this browser' : 'Changes save in this browser';
if (loaded.status === 'damaged') {
  const notice = $('load-notice');
  $('load-notice-text').textContent = loaded.backedUp
    ? `Your saved drawing could not be read, so the example opened instead. The saved copy is kept in this browser under "${BACKUP_KEY}".`
    : 'Your saved drawing could not be read, so the example opened instead.';
  notice.hidden = false;
  $('load-notice-close').addEventListener('click', () => {
    notice.hidden = true;
    view.canvas.focus();
  });
}
view.fit();
frames.render();
updateHistoryButtons();
