# wj-grid #856: one set of icons, in the menus too

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, 2026-12-30)
- **Date:** 2026-12-30
- **Issue:** [#856](https://github.com/wojciechjablonski96/wj-grid/issues/856)
- **Amends:** the drawing of the sort arrow in [#260](wj-grid-260-sorting.md) (D7 stays); the glyph, the check mark and
  the non-goal "icons" of [#265](wj-grid-265-header-menu.md); the plus and minus of
  [#264](wj-grid-264-column-groups.md), chosen because a chevron needs mirroring, which the component now does; the funnel
  of [#273](wj-grid-273-filter-interface.md) (D4); the size of the paginator's icons in
  [#269](wj-grid-269-pagination.md); D2 of [#293](wj-grid-293-accessibility.md); the dots of
  [#858](wj-grid-858-drag-in-column-list.md); D1 and the non-goal "icons" of [#278](wj-grid-278-context-menu.md). The
  toggles of rows become the chevron that [#285](wj-grid-285-row-grouping.md) describes

Code paths are relative to `projects/wj-grid/src`.

## Overview

The grid draws the signs of its controls in six ways: borders, shadows, gradients, a clip path, the characters
`+` and `−`, and SVG. They differ in weight and size, and the items of the menus have none.

This design gives the grid one small set of line icons, drawn by us, and one component that shows them. Every sign of a
control comes from it. The items of the header menu and of the cell menu get an icon, and an app can give one to its own.

## Goals

- One set: the same box, stroke and line ends for every icon.
- A menu can be scanned by its icons, and its texts start at the same place whether or not an item has one.
- An app gives an icon to its item from any set of SVG files, with one string.
- Nothing changes for screen readers, the keys, the size of a pressable area or the width of a column.
- The grid's icons show in forced colours and under a strict Content Security Policy.

## Non-Goals

- Icons that an app replaces or adds elsewhere in the grid.
- The magnifier and the look of the fields and checkboxes: #859 does them, and adds the magnifier to this set.
- Signs that are not of a control: the corner of a changed cell, the triangle of an error, the ring of what is loading, the
  `!` of what failed, the fill handle and the line of the resize handle. They stay as they are. The triangle is a mask from
  a `data:` address, so a policy with `img-src 'self'` hides it already today: that is a separate issue.
- New custom properties. The icons take the colours that the signs have today.

## Decisions

### D1. The set: paths in one file, shown by one component

`core/logic/icon-paths.ts` holds `ICON_PATHS`, from the name of an icon to the `d` of one SVG path, and the type `IconName`,
its keys. Two lists stand next to it: `MIRRORED_ICONS` (D5) and `DOTTED_ICONS` (`more`, `grip`). The file imports nothing,
so another framework can use it (#796).

`WjGridIcon` (`core/icon/`, `<wj-grid-icon name="filter" />`) draws one:

- An `svg` with `viewBox="0 0 16 16"`, no fill, `stroke: currentcolor`, a stroke of 1.5, round ends and joins. It is 1 rem
  square everywhere, so every sign has the same weight. A dot is a line of almost no length, whose round ends draw it; the
  icons of `DOTTED_ICONS` alone have a stroke of 2.
- The host has `display: block`, `flex: none`, 1 rem in both directions and `aria-hidden="true"`. The names stay
  with the controls, as today.
- It takes the colour of the text around it. An SVG stroke in `currentcolor` keeps its colour in forced colours, where
  each place sets the system colour as it does today.
- It is not exported from `public-api.ts`. Its styles are in `@layer wj-grid`, as all of the library's.

**Why not CSS masks,** which would need no element? A mask is an image. Under a policy with `img-src 'self'` a `data:` image
is refused, and all the signs would vanish. SVG in the document is subject to no such rule.

**Size.** The sort arrow and the paginator's icons were in `em` and grew with the font of the grid. In `rem` they follow the
font size of the page, as every other sign does.

**Cost.** Three nodes for each icon. Rows with a tree, details, groups or a handle to move have one or two. The grid draws
them for the rows in view, or for every row with `growWithRows`, which is for short lists. It is measured before the merge
(Tests).

The drawings, looked at in 16 and in 56 pixels:

| Icon            | `d`                                                                             |
| :-------------- | :------------------------------------------------------------------------------ |
| `arrow-up`      | `M8 13V3.5M4.5 7 8 3.5 11.5 7`                                                  |
| `arrow-down`    | `M8 3v9.5M4.5 9 8 12.5 11.5 9`                                                  |
| `unsorted`      | `M5 6l3-3 3 3M5 10l3 3 3-3`                                                     |
| `more`          | `M8 3.5h.01M8 8h.01M8 12.5h.01`                                                 |
| `grip`          | `M6 3.5h.01M10 3.5h.01M6 8h.01M10 8h.01M6 12.5h.01M10 12.5h.01`                 |
| `filter`        | `M2.75 3.5h10.5L9.5 8.25v4.25l-3-1.5V8.25z`                                     |
| `filter-off`    | `M9.5 8l3.75-4.5H2.75L6.5 8.25V11M10 10l3.5 3.5M13.5 10 10 13.5`                |
| `chevron-up`    | `M3.5 10 8 5.5 12.5 10`                                                         |
| `chevron-down`  | `M3.5 6 8 10.5 12.5 6`                                                          |
| `chevron-left`  | `M10 3.5 5.5 8l4.5 4.5`                                                         |
| `chevron-right` | `M6 3.5 10.5 8 6 12.5`                                                          |
| `first`         | `M12 3.5 7.5 8l4.5 4.5M4 3.5v9`                                                 |
| `last`          | `M4 3.5 8.5 8 4 12.5M12 3.5v9`                                                  |
| `close`         | `M4 4l8 8M12 4l-8 8`                                                            |
| `check`         | `M3 8.5 6.5 12 13 4.5`                                                          |
| `plus`          | `M8 3v10M3 8h10`                                                                |
| `group`         | `M2.5 3.5h11M6 8h7.5M6 12.5h7.5`                                                |
| `group-off`     | `M2.5 3.5h11M6 8h1.5M6 12.5h1.5M10 8.5l3.5 3.5M13.5 8.5 10 12`                  |
| `width`         | `M2 8h12M5 5 2 8l3 3M11 5l3 3-3 3`                                              |
| `fit`           | `M2 3v10M14 3v10M4.75 8h6.5M7 5.75 4.75 8 7 10.25M9 5.75 11.25 8 9 10.25`       |
| `undo`          | `M6 3.5l-3 3 3 3M3 6.5h6.5a3.25 3.25 0 0 1 0 6.5H6`                             |
| `pin-left`      | `M3 3v10M13.5 8h-7M9.5 5l-3 3 3 3`                                              |
| `pin-right`     | `M13 3v10M2.5 8h7M6.5 5l3 3-3 3`                                                |
| `pin-off`       | `M6 2.5h4.5M10 2.5v4l2 3M4 9.5h5.5M6.5 6.5 4 9.5M8 9.5V14M2.5 2.5l11 11`        |
| `move`          | `M8 2v12M2 8h12M6 4l2-2 2 2M6 12l2 2 2-2M4 6 2 8l2 2M12 6l2 2-2 2`              |
| `move-to`       | `M7 3H3v10h4M6.5 8h7M10.5 5l3 3-3 3`                                            |
| `hide`          | `M2 8c1.5-2.7 3.5-4 6-4s4.5 1.3 6 4c-1.5 2.7-3.5 4-6 4s-4.5-1.3-6-4zM3 13 13 3` |
| `columns`       | `M2.5 3h11v10h-11zM6.25 3v10M9.75 3v10`                                         |
| `edit`          | `M3 13l.75-3L10.5 3.25l2.25 2.25L6 12.25zM9 4.75 11.25 7`                       |
| `copy`          | `M5.75 5.75h7.5v7.5h-7.5zM10.25 5.75v-3h-7.5v7.5h3`                             |
| `paste`         | `M6 3.5H3.5v10h9v-10H10M6 2.5h4v2H6zM6 8h4M6 10.5h4`                            |
| `fill-down`     | `M8 2.5v7M5 6.5l3 3 3-3M3 13h10`                                                |
| `select`        | `M3 5.5V3h2.5M10.5 3H13v2.5M13 10.5V13h-2.5M5.5 13H3v-2.5M6.5 6.5h3v3h-3z`      |

### D2. What takes its sign from the set

| Sign                                                           | Today          | Icon                                             |
| :------------------------------------------------------------- | :------------- | :----------------------------------------------- |
| Header sorted ascending, descending                            | borders        | `arrow-up`, `arrow-down`                         |
| Header that sorts, not sorted                                  | faint arrow up | `unsorted` (D3)                                  |
| Button of a header's menu                                      | shadows        | `more`                                           |
| Header with a filter                                           | clip path      | `filter`                                         |
| Column group in the header, closed and open                    | `+`, `−`       | `chevron-right`, turned (D4)                     |
| Group of rows, row of a tree, detail of a row                  | `+`, `−`       | `chevron-right`, turned (D4)                     |
| Handle of a row, and in the list of columns                    | gradient       | `grip`                                           |
| Move up and Move down in the list of columns                   | borders        | `chevron-up`, `chevron-down`                     |
| Remove a condition in the dialog of a column, clear the search | borders        | `close`                                          |
| Chosen item of a menu, chosen option of an editor              | borders        | `check`                                          |
| Paginator                                                      | SVG            | `first`, `chevron-left`, `chevron-right`, `last` |

Each icon is put in the element that is there today, which keeps its class, its size, its colour and its pressable area. The
faint colour of the unsorted sign and the opacity of a disabled one stay with that element, or move to the icon where they
are on a pseudo-element today. No column fits to another width. In detail:

- **Sort.** The room stays 1.25 rem. It also holds the number of the key, which stays in `::after`. The three signs are drawn
  between 4.5 and 11.5 of the 16 units across, and `margin-inline: -0.25rem` takes the empty sides away: sign, gap and number
  fit, with the widest digits too (bold DejaVu Sans, a default of Linux).
- **Filter.** The room stays 0.75 rem. The funnel is drawn between 2 and 14 in both directions, with `margin: -0.125rem`. The
  background, the clip path and `forced-color-adjust` of `.filter-mark` go, else a filled box would stay behind the icon. In
  forced colours it sets `color: CanvasText`.
- **Toggles of column groups and of rows.** The text `+` gives `.group-toggle` and `.row-group-toggle` their height and
  baseline. They keep an empty line, a zero-width space in `::before` with no alternative text, and the icon is placed over its
  middle. So neither the pressable area nor the label moves, and the label stays level with that of the sticky copy, which
  keeps its empty room.
- **Dots.** The handle stays 0.625 rem wide, with `margin-inline: -0.1875rem` on the icon, also in the copy that is dragged.
  The three dots of the menu button go from 3 to 2 pixels, the size of those of the handles.
- **Check marks.** The two are pseudo-elements today and get an element. In the options of an editor it stands where the
  drawing is, and the text keeps its padding. For the menu see D8.
- **Paginator.** `wj-grid-icon` takes the place of the `svg`, and the class `icon` goes with its rules and its mirror. The icon
  goes from 1.5 em to 1 rem. The buttons keep their 2.5 rem, and 3 rem for a finger.

The mixin `drag.dots` and the drawings in CSS are deleted.

### D3. The sign of a header that is not sorted always shows, and is another shape

It is a double chevron, up and down, as faint as the arrow today: at least 3:1 on the background (#260, D7).

- **Always, not only on hover.** A finger and a person who looks at the page see that the header sorts. One rule holds for
  every pointer.
- **Another shape.** The faint arrow up of today looks like "sorted ascending" but for its colour. The double chevron says
  "can be sorted" without relying on colour (WCAG 1.4.1).

### D4. Chevrons that turn

- **Rows** (groups, tree, details): a chevron towards the end of the line when closed, down when open.
- **Column groups:** a chevron towards the end of the line when closed, and towards the start when open, as the columns of
  the group go out sideways and not down.
- **From right to left** the closed chevron points to the left. An open row still points down.
- The turn takes 120 ms, like the other feedback of the buttons (#855), and none with `prefers-reduced-motion` or in forced
  colours, as there. A chevron
  that is drawn open does not turn as it appears.
- A row of a tree that is loading or has failed shows its ring or its `!`, as today. The template leaves the
  chevron out meanwhile.

### D5. Icons that are mirrored from right to left

Those with a direction along the line: `first`, `last`, `chevron-left`, `chevron-right`, `group`, `group-off` and `move-to`.
The component mirrors the icons of `MIRRORED_ICONS` under `:dir(rtl)`, as the paginator does now.
All the others are drawn the same: `pin-left` and `pin-right` name a physical side, as their labels do.
`undo` is not mirrored either: it goes back in time, not along the line.

The mirror is on the `svg` and the turn of D4 on the host, so the two do not mix. From right to left the turn to an open row
goes the other way, so that it ends pointing down.

### D6. The icons of the grid's menu items

Every item of the grid has one but the caption of the sort, which is a text and not a command. Items that do the same to one column and to more share it.

| Item                                        | Icon                                   |
| :------------------------------------------ | :------------------------------------- |
| Sort ascending, Sort descending             | `arrow-up`, `arrow-down`               |
| Add to sort                                 | `plus`                                 |
| Remove from sort                            | `unsorted`                             |
| Filter…                                     | `filter`                               |
| Remove filter, Clear all filters            | `filter-off`                           |
| Group by                                    | `group`                                |
| Stop grouping by, Stop grouping             | `group-off`                            |
| Resize                                      | `width`                                |
| Fit                                         | `fit`                                  |
| Reset width, Reset widths, Reset all widths | `undo`                                 |
| Pin left, Pin right                         | `pin-left`, `pin-right`                |
| Unpin                                       | `pin-off`                              |
| Move column, Move group, Move row           | `move`                                 |
| Hide column, Hide group                     | `hide`                                 |
| Columns…                                    | `columns`                              |
| Edit                                        | `edit`                                 |
| Copy, Paste, Fill down, Select up to here   | `copy`, `paste`, `fill-down`, `select` |
| Move to another grid                        | `move-to`                              |

The internal `MenuItem` gets `icon?: IconName`, set by the builder of each item, and `iconUrl?: string` for the items of the
app (D7). As `icon` is optional, a forgotten one compiles: the tests look for it (Tests).

### D7. An app gives its icon as the address of an SVG

```ts
export interface WjGridMenuItem {
  // …
  /**
   * The address of an SVG image, shown before the label in the colour of the text. It is
   * decoration: the label says it all.
   */
  readonly icon?: string;
}
```

```ts
{ label: 'Archive', icon: 'icons/archive.svg', run: () => this.archive(row) }
```

- **It is a CSS mask filled with `currentcolor`,** in a box of 1 rem. So it follows the colour of the item, disabled and in
  forced colours too, whether the file draws lines or shapes. Only the shape counts: an image of many colours becomes one,
  and one with an opaque background shows as a full square. The mask is centred, not repeated, and sized `contain`.
- **Forced colours** replace the background of an element, so the box has `forced-color-adjust: none`. `currentcolor` is then
  the system colour that the item sets: CanvasText, GrayText or HighlightText.
- **A string, as the item is data.** A template or a component would tie the public type to Angular (#796), markup in a
  string would have to be sanitised, and a class would not reach inside the grid. An address works with any set of SVG files.
- **The app's policy applies:** the address must be one that its `img-src` allows, and an image of another site needs CORS.
  An image that does not load leaves its place empty; the label stays. The mask is set in the style of the element, so a
  relative address starts from the base address of the page.
- The address goes between the quotes of `url("…")`. A quote, a backslash or a line break (`\n`, `\r`, `\f`) in it is
  percent-encoded, so an address cannot end the string and add CSS. A `#` in a `data:` address is for the app to encode. An
  empty string is no icon.

### D8. The layout of a menu

An item is a row: the icon, a column with the label (now always in an element) and the hint, and the check mark. The boxes of
the icon and of the check mark are one line high (`1lh`) and centre what they hold, so both stand on the first line of the
label. The item keeps its padding and its least height: 2.5 rem, 3 for a finger. The menu of a card is the same.

- **Icon:** a column of 1 rem at the start, then 0.75 rem of space. Every item keeps this room when one item of the menu has
  an `icon` or a non-empty `iconUrl`, so the texts line up. A menu where no item has one has no such column, as a cell menu
  with only items of the app, none with an icon.
- **Check mark:** 1 rem at the end of the chosen item, after 0.75 rem of space, in the full colour of the text. Today it is at
  the start, where the icon is now. Every item keeps its room in a menu with radios, so nothing moves when another is chosen.
- **The caption** of the sort and the separators have neither column. The caption starts at the edge, as the icons do.
- **Weight:** the icon has an opacity of 0.7, so the label stays what is read first. It is 1 on a disabled item, whose colour is
  pale already, on the item that has the focus, and in forced colours.

The list of options of an editor keeps its check mark at the start: it has no icons.

## Files

- `core/logic/icon-paths.ts`: new, with `ICON_PATHS`, `IconName`, `MIRRORED_ICONS` and `DOTTED_ICONS`.
- `core/icon/`: new, with the component `WjGridIcon` and a `README.md`.
- `core/styles/`: a mixin `turn` in `_button.scss` for the chevrons of D4; `_drag.scss` without `dots`.
- `core/model/wj-grid-menu.ts`: `icon`. `core/contracts/menu-contributor.ts`: `icon` and `iconUrl`.
- The files `*-menu-items.ts`, `cell-commands.ts`, `cell-editing.ts` and `row-moving.ts`: an icon for each item.
- `features/menu/`: the component of the menu and `app-menu-items.ts` (D7, D8).
- `grid/wj-grid.html` and the styles of the sort, header controls, groups, row groups, tree and moving rows (D2 to D4),
  with the filter mark in `wj-grid.scss`.
- Paginator, list of columns, filter dialog, quick filter, side panel and option search (D2).
- `projects/wj-grid-docs`: `cells/menu.mdx` says how an app gives an icon; `start/theme.mdx` no longer calls the sign of an
  unsorted header an arrow.
- `projects/wj-grid-examples`: the items of `cell-menu` have icons, from SVG files. The examples have no static files
  yet: `angular.json` gets their folder.
- `README.md` of the source ("How to add a menu item"), of `core/` and of `features/menu/`; `docs/designs/README.md`: a row
  for #856, and what it amends.

`npm run api:grid` updates the report: one optional field, so no app breaks.

## Tests

- `icon-paths.spec.ts`: every name of the two lists is in the set; every path, with half its stroke, is inside the box, the sort signs between 3 and
  13 across and `filter` between 2 and 14.
- `wj-grid-icon.spec.ts`: hidden from assistive technology, 1 rem square, the colour of the text, mirrored only from right to
  left and only for the listed names.
- `wj-grid-menu.spec.ts`: the icon of each kind of item; texts at the same place with and without an icon; no column when no
  item has one; the check mark at the end; the icon on the first line of a label with a hint; an address with a quote stays inside
  `url()`; the name of an item is its label. In forced colours, the icon of an app on a plain, a disabled and a focused item.
  It is `features/menu/wj-grid-menu.spec.ts`.
- The builders of the items: each is called in every state that adds an item, and every item but the caption has an icon. The specs
  that compare whole items (columns, pin, move, sort) get the field.
- `look-contrast.spec.ts`: the sign of D3 and the chevrons at 3:1 at least. `text-direction.spec.ts`: the chevrons closed and
  open in both directions.
  Its specs of the sort arrow and of the paginator read the new `svg`.
- In a real grid: in a header sorted as the second key the sign and the number do not overlap and stay in the room; a sorted
  and filtered column fits to the same width as before; both toggles keep their size, and the label of a column group is level
  with that of its sticky copy.
- By hand, with screenshots: light, dark, forced colours, right to left, 200 % text, a phone.
- **Speed:** the scroll check of the bench app ("Measure"), three runs before and three after, on its 50,000 rows, as it is and
  with rows that have details and a handle to move. The median count of dropped frames must not be higher. If it is, the
  handles of the rows go back to CSS with the same measures, and the mixin `drag.dots` stays.
- **Size:** the published file `fesm2022/wojciechjablonski-grid-angular.mjs` under `gzip`, 261 kB today (it is not minified; an
  app gets 120 to 140 kB), grows by 3 kB at most.

## Rejected

- **An icon font, or a package of icons.** The library has no dependency but Angular.
- **The sign of an unsorted header on hover only.** Cleaner at rest, but it needs another rule for touch, and hides that the
  header sorts from a person who looks at the page.
- **The app's icon by name, from our set.** The names would become public API, and the set is too small for the commands of an
  app.
- **The app's icon as the `d` of a path.** Many sets have icons of several paths, or filled ones, that our stroke would spoil.
- **Icons only on the first item of each part of a menu.** It leaves holes that look like mistakes.
