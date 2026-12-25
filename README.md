<div align="center">

<img src="icons/icon.svg" width="88" alt="Wallspace icon">

# Wallspace

**An endless whiteboard for thinking out loud. Pens on the shelf, nothing to sign up for.**

Free, works offline, installs to your home screen, and needs no account.

[**Open Wallspace →**](https://avishjain1.github.io/whiteboard/)

<img src="docs/screenshots/board.png" width="760" alt="The first board, a trip being planned">

</div>

## Why

Online whiteboards want an account and a team before you can draw a box. Wallspace is just the board: open it, pick up a marker, and what you draw stays on your device.

## Features

- **Pens that feel like pens.** Six markers and four highlighters. Strokes are smoothed, corners stay sharp, and a stylus that senses pressure changes the width of the line.
- **Shapes with a hand-drawn edge.** Rectangles, ovals, diamonds, lines and arrows, with fills. Double-click any shape to write in it.
- **Arrows that hold on.** Start or end an arrow on something and it follows when you move it.
- **Sticky notes** that shrink their writing to fit.
- **Pictures.** Drop, paste or pick them.
- **Tidy without trying.** Things snap into line with their neighbours as you drag. Hold Ctrl to switch that off.
- **Groups and layers.** Group things so they move as one. Put work on layers you can hide, lock and reorder.
- **Room to move.** Pan, pinch and zoom from 8% to 600%.
- **Many boards**, with starting points: three columns, a mind map, pros and cons, a week.
- **Take it with you.** Export the board, or only what's selected, as PNG, SVG or a file that opens again in Wallspace.
- **Whiteboard or blackboard**, undo that goes back 200 steps, and full offline use.

New here? A guided tour starts the first time you open it, and lives in Settings after that.

## Screenshots

<img src="docs/screenshots/draw.png" width="49%" alt="A sticky note selected, with an arrow attached">
<img src="docs/screenshots/columns.png" width="49%" alt="Three columns on the blackboard">
<img src="docs/screenshots/layers.png" width="49%" alt="Two layers, one shown on top">
<img src="docs/screenshots/boards.png" width="49%" alt="All boards, and templates to start from">
<img src="docs/screenshots/phone.png" width="24%" alt="A board on a phone">
<img src="docs/screenshots/phone-hi.png" width="24%" alt="Picking a highlighter on a phone">

## Shortcuts

| Key | Does |
| --- | --- |
| `V` `H` | Select, move the board (or hold `Space`) |
| `P` `M` `E` | Marker, highlighter, eraser |
| `R` `O` `D` `L` `A` | Rectangle, oval, diamond, line, arrow |
| `T` `N` | Text, sticky note |
| `Ctrl Z`, `Ctrl Shift Z` | Undo, redo |
| `Ctrl D`, or drag with `Alt` | Duplicate |
| `Ctrl G`, `Ctrl Shift G` | Group, ungroup |
| `]` `[` | Bring to front, send to back |
| `+` `-` `0` `1` | Zoom in, zoom out, actual size, fit everything |
| `Shift` | Straight lines, square shapes, several selections |

## How it's built

- `js/shapes.js` is the whole model, with no DOM: outlines, hit testing, attached arrows, stretching, snapping, text wrapping, checking files and SVG export. The canvas and the SVG draw from the same paths.
- `js/app.js` runs the two canvases (one for the board, one for whatever is moving), the tools, and saving.
- `js/templates.js` has the first board and the templates.
- Things on the board are never altered in place, so each undo step is only a list of references.
- Boards and pictures are kept in IndexedDB.

## Limits

- One person at a time. There's no live collaboration, and if the same board is open in two tabs, the last one to save wins.
- The eraser removes whole strokes and shapes, not parts of them. Notes, text and pictures are deleted by selecting them.
- Boards live in one browser. Clearing its site data deletes them, so export a Wallspace file for anything you want to keep.
- The drawing itself can't be read by a screen reader. The words on the board are offered as a list, and the board can be panned and selections moved from the keyboard, but drawing needs a pointer.

## Run it locally

```bash
git clone https://github.com/AvishJain1/whiteboard.git
cd whiteboard
npm start   # serves http://localhost:8080 (needs Python 3)
npm test    # runs the logic tests (Node 20+)
```

There is nothing to install or build. If you change a file, bump `VERSION` in `sw.js` so installed copies update.

Fonts are bundled under the SIL Open Font License; the licence texts are in `fonts/`.
