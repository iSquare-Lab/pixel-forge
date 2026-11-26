import { colorToHex, hexToColor } from '../model';
import { CUSTOM_ID, CUSTOM_LIMIT, PRESETS } from '../palettes';
import type { App } from './app';
import { $, toast } from './dom';

export interface PalettePanel {
  /** Shows a newly chosen colour in the fields and swatches. */
  showColor(color: number): void;
}

function swatchesHtml(colors: string[], current: string): string {
  return colors
    .map(
      (hex) =>
        `<button type="button" class="swatch" data-color="${hex}" style="--swatch:${hex}" aria-label="Use ${hex.toUpperCase()}" aria-pressed="${hex === current}" title="${hex.toUpperCase()}"></button>`,
    )
    .join('');
}

/**
 * The colour card, the palette card and, on phones, a strip of the same swatches right under the
 * canvas so drawing does not mean scrolling two screens down for a colour.
 */
export function initPalettePanel(app: App): PalettePanel {
  const { settings } = app;
  const colourInput = $<HTMLInputElement>('colour-input');
  const currentFill = $('current-fill');
  const hexInput = $<HTMLInputElement>('hex-input');
  const addColour = $<HTMLButtonElement>('add-colour');
  const select = $<HTMLSelectElement>('palette-select');
  const swatches = $('swatches');
  const strip = $('colour-strip');
  const stripSwatches = $('strip-swatches');
  const stripCurrent = $('strip-current');
  const note = $('palette-note');

  select.innerHTML = [
    ...PRESETS.map((p) => `<option value="${p.id}">${p.name}</option>`),
    `<option value="${CUSTOM_ID}">My palette</option>`,
  ].join('');

  const paletteColors = (): string[] =>
    settings.paletteId === CUSTOM_ID
      ? settings.custom
      : (PRESETS.find((p) => p.id === settings.paletteId) ?? PRESETS[0]).colors;

  function renderPalette(): void {
    select.value = settings.paletteId;
    const colors = paletteColors();
    const current = colorToHex(app.editor.color);
    swatches.innerHTML = swatchesHtml(colors, current);
    stripSwatches.innerHTML = swatchesHtml(colors, current);
    note.textContent =
      settings.paletteId === CUSTOM_ID
        ? `${colors.length} of ${CUSTOM_LIMIT} colours. Add the current colour with +; Delete removes a focused colour.`
        : 'Click a colour to draw with it. Pick any colour above and add it to My palette.';
  }

  const pickSwatch = (event: Event): void => {
    const s = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-color]');
    if (s) app.setColor(hexToColor(s.dataset.color ?? '') ?? app.editor.color);
  };
  swatches.addEventListener('click', pickSwatch);
  strip.addEventListener('click', pickSwatch);
  stripCurrent.addEventListener('click', () => colourInput.click());

  select.addEventListener('change', () => {
    settings.paletteId = select.value;
    renderPalette();
    app.save();
  });

  swatches.addEventListener('keydown', (event) => {
    const s = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-color]');
    if (!s || settings.paletteId !== CUSTOM_ID || (event.key !== 'Delete' && event.key !== 'Backspace')) return;
    event.preventDefault();
    const index = settings.custom.indexOf(s.dataset.color ?? '');
    if (index < 0) return;
    settings.custom.splice(index, 1);
    renderPalette();
    app.save();
    const buttons = swatches.querySelectorAll<HTMLButtonElement>('[data-color]');
    (buttons[Math.min(index, buttons.length - 1)] ?? select).focus();
    toast('Colour removed from My palette');
  });

  addColour.addEventListener('click', () => {
    const hex = colorToHex(app.editor.color);
    if (settings.custom.includes(hex)) {
      toast('Already in My palette');
    } else if (settings.custom.length >= CUSTOM_LIMIT) {
      toast(`My palette holds up to ${CUSTOM_LIMIT} colours`);
    } else {
      settings.custom.push(hex);
      toast(`${hex.toUpperCase()} added to My palette`);
    }
    settings.paletteId = CUSTOM_ID;
    renderPalette();
    app.save();
  });

  colourInput.addEventListener('input', () => {
    const c = hexToColor(colourInput.value);
    if (c !== null) app.setColor(c);
  });

  hexInput.addEventListener('change', () => {
    const c = hexToColor(hexInput.value);
    if (c === null) {
      hexInput.setAttribute('aria-invalid', 'true');
      toast('Use a hex colour like #57D18B');
      return;
    }
    hexInput.removeAttribute('aria-invalid');
    app.setColor(c);
    hexInput.value = colorToHex(c).toUpperCase();
  });

  renderPalette();

  return {
    showColor(color) {
      const hex = colorToHex(color);
      currentFill.style.background = hex;
      stripCurrent.style.setProperty('--swatch', hex);
      stripCurrent.setAttribute('aria-label', `Current colour ${hex.toUpperCase()}. Pick another colour`);
      colourInput.value = hex;
      if (document.activeElement !== hexInput) hexInput.value = hex.toUpperCase();
      for (const s of document.querySelectorAll<HTMLButtonElement>('.swatch[data-color]')) {
        s.setAttribute('aria-pressed', String(s.dataset.color === hex));
      }
    },
  };
}
