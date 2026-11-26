import type { Editor, Tool } from '../editor';

/** View settings that are not part of the drawing. */
export interface Settings {
  onion: boolean;
  grid: boolean;
  fps: number;
  playing: boolean;
  paletteId: string;
  custom: string[];
}

/** What every panel can reach: the editor, the settings and the shared redraw hooks. */
export interface App {
  editor: Editor;
  settings: Settings;
  /** Redraws the canvas only: cursor, shape preview, toggles. */
  render(): void;
  /** The current frame's pixels changed. */
  pixelsChanged(): void;
  /** Frames, the size or the whole drawing changed (also after undo and redo). */
  framesChanged(): void;
  setTool(tool: Tool): void;
  setColor(color: number): void;
  undo(): void;
  redo(): void;
  /** Saves to this browser shortly. */
  save(): void;
}
