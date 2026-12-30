# icon

## Overview

`WjGridIcon` draws the signs of the grid's controls and the icons of its menu items: one set of
lines, all of the same size and weight (#856, `docs/designs/wj-grid-856-icons.md`). The drawings are in
[`../logic/icon-paths.ts`](../logic/icon-paths.ts). Nothing here is exported from `../../public-api.ts`.

## Interface

- `<wj-grid-icon name="filter" />`: one icon, 1 rem square, in the colour of the text around it.
- `ICON_PATHS` (`icon-paths.ts`): the `d` of each icon in a box of 16 by 16; `IconName`: its keys.
- `MIRRORED_ICONS`, `DOTTED_ICONS` (same file): those mirrored from right to left, and those with a
  thicker line.

## How to add an icon

1. Draw one path of lines in the box of 16, at least 0.75 from its edges, and add it to `ICON_PATHS`.
2. Add its name to `MIRRORED_ICONS` when it points along the line of text.
3. `icon-paths.spec.ts` checks that it is inside its box.

## Invariants

- It is decoration (`aria-hidden="true"`): the control that shows it has the name.
- The mirror is on the `svg`. A turn, as of a chevron that opens, goes on the host, so the two do not mix.
- It is SVG in the document and not a mask or an image: it shows in forced colours and under a strict
  Content Security Policy.
- It has no other size: a smaller room takes a negative margin, as the sort sign does.

## Side Effects

- None.

## Verification

- Run: `ng test wj-grid --include='**/icon-paths.spec.ts' --include='**/wj-grid-icon.spec.ts'`
