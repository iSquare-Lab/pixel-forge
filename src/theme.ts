export type Theme = 'light' | 'dark';

const KEY = 'pixel-forge:theme';

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function write(value: string): void {
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    // Storage may be blocked; the toggle still works for this visit.
  }
}

export function currentTheme(): Theme {
  const forced = document.documentElement.dataset.theme;
  if (forced === 'light' || forced === 'dark') return forced;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Browser UI colours, matching --bg in style.css. */
const THEME_COLORS: Record<Theme, string> = { light: '#f3f1ec', dark: '#121019' };

/**
 * There is one theme-color meta per system scheme, and the browser uses the one whose media query
 * matches. That one gets the chosen theme's colour; the other keeps its own.
 */
function syncThemeColor(theme: Theme): void {
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const own: Theme = meta.media.includes('dark') ? 'dark' : 'light';
    meta.content = !meta.media || window.matchMedia(meta.media).matches ? THEME_COLORS[theme] : THEME_COLORS[own];
  }
}

export function initTheme(listener: (theme: Theme) => void): () => void {
  const onChange = (theme: Theme): void => {
    syncThemeColor(theme);
    listener(theme);
  };
  const stored = read();
  if (stored === 'light' || stored === 'dark') document.documentElement.dataset.theme = stored;
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => onChange(currentTheme()));
  onChange(currentTheme());
  return () => {
    const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    write(next);
    onChange(next);
  };
}
