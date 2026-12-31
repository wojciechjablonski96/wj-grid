# sparkline

## Overview

`WjGridSparkline` (`wj-grid-sparkline.ts`, #890) draws a series of numbers in a line of text, as a line, an area or
columns. It is public and is for the `cell` template of a column, but knows nothing of the grid: it works in a card, in
the detail of a row and outside a grid too.

## Interface

- Selector `wj-grid-sparkline`. Inputs `values` (required), `type`, `min`, `max` and `text`. It writes nothing.
- The drawing is `sparklinePaths` (`../../core/logic/sparkline.ts`): the text of one path, or two for an area.
- The words are `wjGridSparklineText` (`../../core/logic/sparkline-text.ts`), which is public: the same function is the
  `format` of the column, for copies, files and the search.
- `--wj-grid-sparkline-color` (`../../core/styles/_tokens.scss`): the colour, by default the accent.

## Invariants

- Nothing is measured: the `svg` is stretched to its box, and only the line keeps its thickness.
- The words are in the page once, as `aria-label` of the host. The tooltip of the grid reads them there
  (`../tooltip/`). Without words the host has no role and is hidden from assistive technology.
- A blank keeps its place and is drawn as a gap: never as zero, and never joined over.
- The paths and the words follow the inputs: a list changed in place is not seen.

## Side Effects

- None.

## Verification

- `wj-grid-sparkline.spec.ts` on a page, `../../grid/cell-sparkline.spec.ts` in a grid,
  `../../core/logic/sparkline.spec.ts` for the paths and `sparkline-text.spec.ts` for the words.
