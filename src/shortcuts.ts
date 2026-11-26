import { TOOLS, type Tool } from './editor';

export type Shortcut =
  | { action: 'tool'; tool: Tool }
  | { action: 'undo' | 'redo' | 'mirror' | 'onion' | 'grid' | 'play' | 'previous-frame' | 'next-frame' };

export interface KeyPress {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

const LETTERS: Record<string, Shortcut> = {
  m: { action: 'mirror' },
  o: { action: 'onion' },
  h: { action: 'grid' },
  p: { action: 'play' },
  ',': { action: 'previous-frame' },
  '.': { action: 'next-frame' },
};

/**
 * Maps a key press to an editor shortcut. `typing` is true while a text field or select has focus:
 * then nothing is a shortcut, so letters and Ctrl+Z reach the field.
 */
export function shortcutFor(press: KeyPress, typing: boolean): Shortcut | null {
  if (typing) return null;
  const key = press.key.toLowerCase();
  if (press.ctrlKey || press.metaKey) {
    if (press.altKey) return null;
    if (key === 'z') return { action: press.shiftKey ? 'redo' : 'undo' };
    if (key === 'y') return { action: 'redo' };
    return null;
  }
  if (press.altKey) return null;
  const tool = TOOLS.find((t) => t.key.toLowerCase() === key);
  if (tool) return { action: 'tool', tool: tool.id };
  return LETTERS[key] ?? null;
}
