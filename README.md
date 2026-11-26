# Pixel Forge

![Pixel Forge in dark theme: the bouncing slime example being edited, with sparkles added on frame 3, onion skin, the frames strip and the live preview.](docs/screenshot-dark.png)

Pixel Forge is a small pixel art and sprite animation editor that runs entirely in the browser.

Screenshots: [dark theme](docs/screenshot-dark.png), [light theme with the Export dialog](docs/screenshot-light.png).

- **Canvas** from 8 × 8 to 64 × 64 pixels (New: start blank, or resize and keep the drawing centred).
- **Tools**: pencil, eraser, flood fill, line, rectangle (hold Shift for a filled one) and colour picker.
  Right click erases with any tool.
- **Mirror mode** draws both halves at once; **onion skin** shows the previous and next frames; pixel grid toggle.
- **Palettes**: Forge 16, Dusk 8, Moss 4, Ember 6 and Greys 6 (all made for this app), plus **My palette**, which you
  build yourself from any colour (native colour picker or hex). Delete removes a focused colour from My palette.
  On phones a strip of the palette sits right under the canvas.
- **Frames**: add, duplicate, delete and reorder, up to 256 per project; an animated preview plays at 1–24 frames per second.
- **Undo and redo** (Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z), up to 100 steps. Clicks that change nothing are not undo steps.
- **Export** the current frame as PNG, all frames as a sprite sheet PNG (up to 8 per row) or an animated GIF, at 1× to
  16× scale. The GIF encoder is written for this app (`src/gif.ts`). Exports too large to build in a browser tab
  (over 16.7 million pixels, or a side over 16,384 px) ask for a smaller scale.
- **Saved automatically** in this browser (localStorage key `pixel-forge:project`; the theme choice is
  `pixel-forge:theme`). If storage is blocked the editor still works and says so. A save that cannot be read is
  copied to `pixel-forge:project-backup` and the page says so, instead of losing it.
- The first visit opens an example animation (a bouncing slime, 8 frames, clearly labelled). The label stays while
  you draw on it, so nothing moves under the pointer. "Clear example" or New removes it; Undo brings it back.
- Keyboard: B pencil, E eraser, G fill, L line, R rectangle, I picker, M mirror, O onion skin, H grid, P play/pause,
  `,` and `.` previous/next frame. Arrow keys move between the tools in the tool bar. On the focused canvas, arrow
  keys move a cursor and Space or Enter uses the tool (line and rectangle take two presses; Escape cancels).
- Light and dark themes follow the system, and the moon/sun button switches them.

Layers are not included: the editor keeps one layer per frame.

## Run it

Node 22 or newer.

```sh
npm ci
npm run dev        # local development server
npm test           # unit tests (Vitest)
npm run lint       # oxlint, warnings fail
npm run typecheck  # TypeScript, no emit
npm run build      # type-check and build to dist/
npm run preview    # serve dist/
```

`dist/` is the folder that is served.

## Code map

- `src/editor.ts`: the editor without the page: strokes, shapes, fill, picker, keyboard drawing, frames, the
  example state and undo. Every action says what changed so the page redraws only that.
- `src/history.ts`: undo and redo stacks.
- `src/tools.ts`: flood fill (4-connected, iterative), Bresenham lines, rectangles, mirroring.
- `src/render.ts`: the drawing canvas (zoom, checkerboard, onion skin, grid, cursor) and thumbnails.
- `src/export.ts`: export sizes and limits, PNG, sprite sheet and GIF files.
- `src/gif.ts`: GIF89a encoder with a global colour table, LZW compression, transparency and a NETSCAPE2.0 loop.
- `src/spritesheet.ts`: sprite sheet layout.
- `src/storage.ts`: run-length encoded project format for localStorage, checked on load.
- `src/shortcuts.ts`: the keyboard shortcut map.
- `src/ui/`: the panels (tool bar, canvas input, palette, frames, preview, export dialog).
- `src/main.ts`: loads the project and wires the panels together.
- `src/example.ts`: the example animation, drawn as character grids.
- `tests/`: the editor (strokes, no-op clicks, keyboard drawing, frames, the example and undo), flood fill, lines,
  resize, sprite sheet layout, export plans and limits, shortcuts, colours and palettes, the GIF header and blocks,
  an independent LZW decoder that checks every pixel round-trips, storage and the example data.

`icon.svg` is the app icon; the page uses it as its favicon too. `docs/icon.png` is a 512 × 512 copy for places that need a bitmap.

## Sources and licences

- GIF format: CompuServe "Graphics Interchange Format Version 89a" specification (1990).
- Fonts: Silkscreen and Space Grotesk, bundled through `@fontsource` packages, SIL Open Font License 1.1.
- Icons: shapes adapted from Lucide, ISC licence.
- Palettes and the example sprite were made for this app.

The licence texts for the fonts and icons are in [`public/THIRD_PARTY_NOTICES.txt`](public/THIRD_PARTY_NOTICES.txt),
which ships with the built app.

## Licence

MIT, © 2026 iSquare Lab. See [LICENSE](LICENSE).
