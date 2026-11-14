# wj-grid

A data grid for Angular, published as `@wojciechjablonski/grid`. Work in progress (`0.x`):
the roadmap is in [`docs/analysis/10-wj-grid.md`](../../../docs/analysis/10-wj-grid.md).

Peer dependencies are `@angular/core` and `@angular/common` only; no runtime dependency.

```ts
import { WjGrid } from '@wojciechjablonski/grid';
```

## Texts and locale

The grid has no text of its own: every word comes from `WjGridIntl`, with the locale that
formats dates and numbers. By default it speaks English and formats with the app's `LOCALE_ID`.
Both are signals, so a change updates open grids without a reload.

```ts
import { WJ_GRID_EN, WJ_GRID_IT, WjGridIntl } from '@wojciechjablonski/grid';

const intl = inject(WjGridIntl);
intl.use(WJ_GRID_IT); // Italian texts, `it` locale
intl.use(WJ_GRID_EN, { yes: 'True' }); // one key changed, the rest kept
```

Call `use` from an `effect` on the app's active language to follow it. Another language is a
`WjGridTextSet` with every key of `WjGridTexts`; a key that needs parameters is a function, and
a plural is written inside it with `Intl.PluralRules`.

A `boolean` column shows the `yes` and `no` texts unless it has a `format`.

## Accessibility and keyboard

The grid is a WAI-ARIA `grid` with a single Tab stop: Tab enters it on the active cell and the
next Tab leaves it. Name it with `ariaLabel` or `ariaLabelledby`; an `aria-label` written on
`<wj-grid>` itself does not name the grid (a dev-mode warning reminds you). A column with
`rowHeader: true` announces its cell as the row's header.

| Key                                    | Moves to                                                                    |
| -------------------------------------- | --------------------------------------------------------------------------- |
| Arrow keys                             | the next cell, stopping at the edges (left and right swap in right-to-left) |
| Home / End                             | the first / last cell of the row                                            |
| Ctrl+Home                              | the first header cell, with the view back at the top                        |
| Ctrl+End                               | the last cell of the last row                                               |
| PageUp / PageDown                      | a page of fully visible rows minus one, in the same column                  |
| Ctrl+Enter                             | on a resizable header: resize mode (see [Resizing](#resizing))              |
| Alt+Down arrow, Shift+F10, ContextMenu | on a header with a menu: the menu (see [Header menu](#header-menu))         |

Move mode, entered with Move column in the header menu (see
[Hiding and moving columns](#hiding-and-moving-columns)), takes these keys on the header:

| Key in move mode              | Does                                                                  |
| ----------------------------- | --------------------------------------------------------------------- |
| Left / Right                  | one shown position towards the start / end (swapped in right-to-left) |
| Home / End                    | the first / last shown position                                       |
| Enter, Tab, focus leaving     | confirms: writes `order` when the columns changed places              |
| Escape                        | cancels: the column goes back, nothing is written                     |
| Up, Down, PageUp, PageDown, … | ignored                                                               |

While a column is dragged with the mouse, Escape cancels the drag and every other key is
ignored.

Cmd counts as Ctrl on every platform. Space, Shift+Space and Shift with an arrow key are
reserved for selection (a later phase): the grid stops them from scrolling and does nothing yet.
Navigation works over all rows, rendered or not, and focus survives scrolling: the active row
stays rendered while it is out of view.

Set `rowId` so focus follows a row when the data is replaced or re-sorted; without it a row is
identified by its object. If the focused row is removed, focus moves to the row now at its
position.

### Interactive cells

Widgets in a `cell` template (buttons, links, inputs) are kept out of the page's Tab order, so
the grid stays one Tab stop however many rows it shows:

| Key             | In a cell with widgets                                        |
| --------------- | ------------------------------------------------------------- |
| Enter or F2     | moves focus to the cell's first widget                        |
| Tab / Shift+Tab | the next / previous widget of the cell, wrapping at both ends |
| Escape or F2    | back to the cell                                              |

A click on a widget enters the cell too, and focus leaving the cell goes back to navigation.
Inside a cell every other key belongs to the content; outside, a key typed into a widget is the
widget's as well. Content that handles a key the grid would use calls `preventDefault()` on its
`keydown`, and the grid leaves it alone.

Tab cycling holds focus inside the cell on purpose; Escape always releases it (WCAG 2.1.2, no
keyboard trap). Widgets a template adds later (`@if`, `@defer`) are taken out of the Tab order
when they appear.

### Truncated text

Text cut off with an ellipsis is never lost. When a text cell or a header does not fit its
column, a tooltip shows its full text:

- after a short hover, staying open while the pointer is on the cell or on the tooltip;
- at once when the cell gets keyboard focus or is tapped; it follows the cell when the grid
  scrolls to reveal it, and a resting pointer does not take it over;
- closed by Escape (which does nothing else that time, WCAG 1.4.13), by focus leaving, or by
  scrolling for a hover tooltip;
- closed and suppressed while a column is resized, moved or dragged; Escape in resize mode
  cancels the resize, in move mode or during a drag the move.

The tooltip is hidden from screen readers: the cell's accessible name already is its full text,
since CSS truncation does not change the text. Cells with a `cell` template get no tooltip:
their content belongs to the app.

## Sorting

A column with `sortable: true` sorts. The sort is the two-way `sort` model, a list of
`{ columnId, direction }` keys, primary first: bind it with `[(sort)]` to read, set or save it.

```html
<wj-grid [columns]="columns" [rows]="rows" [(sort)]="sort" ariaLabel="Shifts" />
```

| On a sortable header       | Sort becomes                                                        |
| -------------------------- | ------------------------------------------------------------------- |
| Enter or click             | this column alone, ascending; if already sorted, reversed           |
| Shift+Enter or Shift+click | this column added ascending; if ascending, descending; else removed |

- A `text` column sorts by its text as shown (its `format`), with `Intl.Collator` of the active
  locale (numeric, case and accents ignored); `number`, `date` and `boolean` columns by value. A
  column's `compare(a, b, rowA, rowB)` replaces the default for non-empty values.
- Empty values (`null`, `undefined`, `''`, and values that are not of the column's type) come
  last in both directions; rows equal on every key keep the input order. With no key the rows
  are in input order: remove the last key with Shift+Enter to get back to it.
- Keys of a column missing from `columns` or not sortable stay in `sort` but have no effect, so
  a saved sort survives a column that comes back.
- The primary key's header carries `aria-sort`; every sortable header is described by the hint
  (`sortHint`) and, for a secondary key, its position (`sortKey`). A sort made from the header
  is announced (`sortedBy`, `notSorted`); setting `sort` from code is silent.
- With a sortable or resizable column the header row is at least 48 px tall (at a 16 px root).
- The [header menu](#header-menu) sorts with any pointer: Sort ascending, Sort descending, Add
  to sort and Remove from sort, under a caption naming the whole sort, keys on columns hidden by
  `hideBelow` included.

## Resizing

A column with `resizable: true` can be resized by the user. The widths are the two-way `widths`
model, a `Record<string, number>` of widths in rem by column id: bind it with `[(widths)]` to
read, set or save it.

```html
<wj-grid [columns]="columns" [rows]="rows" [(widths)]="widths" ariaLabel="Shifts" />
```

- **Drag** the handle at the inline end of the header (8 px wide). Widths move in steps of
  1/16 rem.
- **Two clicks**, for those who cannot drag (WCAG 2.5.7): a click on the handle enters resize
  mode, and a click in the header row places the edge there and confirms. A press anywhere else
  in the grid confirms.
- **Fit**: a double-click on the handle, or End in resize mode, sets the width that shows the
  header and the cells whole (rounded up to 1/16 rem, within the bounds). A double-click confirms
  at once; End leaves the mode open, so Escape still undoes it.
- **Touch**: open the [header menu](#header-menu) with the glyph and choose Resize; a tap in the
  header row then places the edge, as the second click does. The handles do not take a finger,
  so a finger moving on a header scrolls the grid sideways.
- **Menu**: Fit to content, Reset width and Reset all widths are also in the
  [header menu](#header-menu), for every pointer.
- **Keys** on a resizable header:

| Key                       | In resize mode                                               |
| ------------------------- | ------------------------------------------------------------ |
| Ctrl+Enter                | enters resize mode (from navigation); confirms (in the mode) |
| Left / Right              | 0.5 rem narrower / wider (swapped in right-to-left)          |
| Shift+Left / Shift+Right  | 4 rem narrower / wider                                       |
| Home                      | the minimum width                                            |
| End                       | fits the header and the rendered cells                       |
| Enter, Tab, focus leaving | confirms                                                     |
| Delete / Backspace        | back to the declared width (removes the entry)               |
| Escape                    | cancels, back to the width before the mode                   |

- An entry overrides the column's `width`, `flex`, `minWidth` and `maxWidth`. It is shown
  clamped to its bounds and never written back clamped. The minimum is `minWidth`, else
  min(5 rem, `width`), else 5 rem; the maximum is `maxWidth`, else 100 rem.
- Entries of a hidden, unknown or non-resizable column stay in `widths` without effect, so saved
  widths survive a column that comes back. A value that is not a finite number above zero is
  ignored, with a dev-mode warning.
- The grid writes `widths` once per finished resize. A resize made by the user is announced, as
  a percentage of the grid's width; setting `widths` from code is silent. Resizable headers are
  described by the hint (`resizeHint`). An app resets all widths with `widths.set({})`.
- A fit measures only the rows rendered at that moment, not those scrolled out of view, so a
  longer value further down may still be truncated. A cell template is measured by its laid-out
  content: content that stretches to the cell (a block, `width: 100%`) has no width of its own
  to fit. A header fitted in one language may be truncated in another.
- When every shown column is resized and they add up to less than the grid, the empty space
  stays at the end of the rows.
- The 8 px handle is below the 24 px target size of WCAG 2.5.8; the header menu's 24 px glyph
  (48 px after a finger) offers every width command as the alternative.

## Header menu

A header has a menu when its column is `sortable`, `resizable` or can be hidden, and on the
always-shown column when the [column chooser](#column-chooser) is available. It opens from the
three-dot glyph at its end (a click or a tap) or, on the focused header, with Alt+Down arrow,
Shift+F10 or the ContextMenu key (Option+Down arrow on macOS). The glyph toggles the menu and never sorts. It opens while the grid
is loading or shows an error. Its items:

| Item             | Does                                                                                                  |
| ---------------- | ----------------------------------------------------------------------------------------------------- |
| Sort ascending   | a radio: sorts by the column ascending; a key keeps its place, else the column becomes the only key   |
| Sort descending  | the same, descending                                                                                  |
| Add to sort      | adds the column as the last key, ascending; only when the column is not a key and another one is      |
| Remove from sort | removes the column's key; only when the column is a key                                               |
| Resize           | enters resize mode on the header, as Ctrl+Enter does                                                  |
| Fit to content   | fits the column, the same width as End in resize mode, and confirms                                   |
| Reset width      | removes the column's entry from `widths`; unavailable without one                                     |
| Reset all widths | removes the entries of every resizable column, hidden ones too, in one write; unavailable without any |
| Move column      | enters move mode on the header; only with `reorderColumns`, unavailable when one column is shown      |
| Hide column      | hides the column (`visibility[id] = false`); only on a column the user can hide                       |
| Columns…         | opens the [column chooser](#column-chooser); whenever the chooser is available                        |

| Key in the menu | Does                                                       |
| --------------- | ---------------------------------------------------------- |
| Down / Up       | next / previous item, wrapping; unavailable items included |
| Home / End      | first / last item                                          |
| Enter, Space    | chooses the item, unless it is unavailable                 |
| Escape, Alt+Up  | closes, back to the header                                 |
| Tab, Shift+Tab  | closes and moves on from the header                        |

- Sort items come first, on a sortable column, under a caption with the whole sort (`sortedBy`,
  `notSorted`) that describes the two radios; the radio of the column's direction is checked, and
  choosing it changes nothing. Keys of unknown or non-sortable columns stay in `sort`. A sort
  from the menu is announced as one from the header.
- Reset all widths keeps the entries of unknown and non-resizable columns.
- Items come in three groups, sort, width and column, with a separator between groups. Hide
  column moves focus to the header now at the column's place, else the previous one, and
  announces `columnHidden`.
- The menu opens on its first item and closes after a choice, with focus back on the header. A
  press outside closes it and focus goes where the press went; a scroll of the grid or the page,
  or a resize of the window, closes it onto the header. It stays open, and keeps focus on its
  item, when `rows`, `sort`, `widths` or the language change.
- After a finger the items are 48 px tall. The menu is a popover in the top layer, so no
  scrolling ancestor clips it.
- A header with a menu has `aria-haspopup="menu"`, its opener keys in `aria-keyshortcuts` and
  the hint `menuHint` in its description. The menu is named by `menuLabel`; an unavailable item
  has `aria-disabled` and stays focusable. A reset is announced (`widthReset`, `widthsReset`).

## Hiding and moving columns

The order of the columns and which ones the user hid are two two-way models, saved by the app
like `sort` and `widths`:

```html
<wj-grid [columns]="columns" [rows]="rows" [(order)]="order" [(visibility)]="visibility" />
```

```ts
columns = [
  { id: 'name', header: 'Name', field: 'name', rowHeader: true },
  { id: 'unit', header: 'Home unit', field: 'unit', hideable: true },
  { id: 'notes', header: 'Notes', field: 'notes', hideable: true, visible: false },
];
order = signal<readonly string[]>([]); // e.g. ['unit', 'name', 'notes']
visibility = signal<Readonly<Record<string, boolean>>>({}); // e.g. { notes: true }
```

- `order` lists column ids; `[]`, the default, means the declared order, so a change of
  `columns` applies at once until the order is set. A declared column missing from `order` goes
  after its nearest declared predecessor already placed, else before its nearest declared
  successor, else at the end. Unknown ids stay in `order`, so a column that comes back finds its
  place; a repeated id counts once, the first, with a dev-mode warning.
- A column is hidden by the user only when it is `hideable`: `visibility[id]` wins, else the
  column's `visible`, else it is shown. Entries of other or unknown columns stay in
  `visibility` without effect. A column with `visible: false` that cannot be hidden is shown,
  with a dev-mode warning.
- The always-shown column (the row header, else the first declared column) is never hidden, even
  when `hideable`; it can be moved.
- The grid never writes `order` or `visibility` on load or when `columns` change, and changing
  them does not sort the rows again. Focus stays on its column when the order changes; on a
  column that hides it moves to the column now at its place, on the same row.
- `reorderColumns` opts the grid into moving columns by the user: Move up and Move down in the
  column chooser, Move column in the header menu, and a mouse drag of the header.
- **Move mode** (Move column): the header is outlined and moves one shown position per arrow
  press, focus following it; hidden columns keep their place in `order`. Enter confirms, Escape
  cancels (see [Accessibility and keyboard](#accessibility-and-keyboard)). With a pointer or a
  finger, a click or tap on another header places the column before or after it, by the half
  hit, and confirms without sorting; a click anywhere else in the grid confirms. Panning the
  header row on touch keeps the mode on, so an off-screen header can be reached first. The
  order is written once, on confirm, and only when it changed.
- **Mouse drag:** press a header and move the mouse sideways by 4 px or more: a line shows
  where the column will go, before or after the header under the pointer by the half hit, and
  near either edge of the grid it scrolls. Releasing writes `order` once, when it changed, and
  does not sort; a smaller movement is a click and sorts as before. Escape cancels, and so does
  a resize of the grid. Only a mouse drags: a finger or a pen pans the header row, and moves
  columns through move mode and the column chooser. No drag starts from the menu glyph or the
  resize handle.

### Column chooser

A modal dialog that lists every declared column, hidden ones too, in display order. It is
available when a column can be hidden or `reorderColumns` is on, and opens from the Columns…
item of a header menu or from the app (see [API](#api)).

- Each column has a checkbox that shows or hides it at once; there is no Apply. A column that
  cannot be hidden stays checked, `aria-disabled`, with the reason `chooserCannotHide`; a
  column that `hideBelow` hides now says `chooserHiddenForSpace` and still keeps the user's
  choice.
- With `reorderColumns`, each row has Move up and Move down, which move the column one place
  among all declared columns and announce its position (`chooserPosition`). Edge buttons are
  `aria-disabled` and keep focus.
- Reset columns writes `order = []` and `visibility = {}` in one step and leaves `widths` and
  `sort`; it is `aria-disabled` when both are already empty.
- Escape or Done closes it. Focus goes back to the header whose menu opened it, else to the
  element that had focus when the app opened it, else to the grid's active cell. While it is
  open no header menu opens. It announces from its own live region, as the modal makes the rest
  of the page inert.

## API

The grid emits a small command object, `WjGridApi<T>`, once through its `apiReady` output after
its first render. Keep it to open the column chooser from a button of the app, for example for
screen reader users on touch, where the header menu is hard to reach:

```html
<button type="button" (click)="gridApi?.openColumnChooser()">Columns</button>
<wj-grid [columns]="columns" [rows]="rows" (apiReady)="gridApi = $event" />
```

- `openColumnChooser()` ends a resize in progress (keeping its width) and closes an open menu
  first. It does nothing while the chooser is open, and when no column can be hidden and
  `reorderColumns` is off (a warning in dev mode).
- Calls after the grid is destroyed do nothing.

## Size and narrow screens

The grid takes its height **and its width** from its parent: give it a height, and in a flex row
`flex: 1` or a width (the host has `contain: inline-size`, so its columns never widen it).

A column with `hideBelow` (in rem) is hidden while the grid itself is narrower than that, so the
same rule holds on a phone and in a narrow pane of a wide screen, and follows the user's font
size:

```ts
columns = [
  { id: 'name', header: 'Name', field: 'name', rowHeader: true },
  { id: 'unit', header: 'Home unit', field: 'unit', hideBelow: 26 },
  { id: 'contract', header: 'Contract', field: 'contract' },
  { id: 'status', header: 'Status', field: 'status', hideBelow: 38 },
];
```

- A hidden column is not rendered, not counted in `aria-colcount` and skipped by the arrow keys;
  `data-col` and `aria-colindex` count the shown columns only. Focus on a column that hides moves
  to the column now at its place, on the same row.
- The row-header column (or the first declared column when none is) never hides; a `hideBelow`
  on it is ignored with a dev-mode warning.
- `hideBelow` wins over `visibility`: a column the user chose to show still hides on a narrow
  grid.
- Hide only what is secondary or shown elsewhere: the grid does not show hidden values anywhere.
- On touch screens prefer `density="spacious"`, so rows are comfortable targets for a finger.
- Restored `widths` are shown as they are: on a grid narrower than the resized columns, the grid
  scrolls sideways.

## Develop

From `client/`:

```bash
npm run build:grid   # package with ng-packagr, output in dist/wj-grid
ng test wj-grid      # specs, in Chromium through Playwright
ng lint wj-grid
```

The specs run in a real browser: run `npx playwright install chromium` once.

## Contributing

Licensed under the [MIT licence](LICENSE). Contributions are accepted under the
[Developer Certificate of Origin](https://developercertificate.org): sign every commit off with
`git commit -s`, which adds a `Signed-off-by:` line. There is no CLA. Code and text copied from
another grid are not accepted.

## Theming

All styles read `--wj-grid-*` custom properties; without a theme the grid uses neutral colours
that follow `color-scheme` (set `color-scheme: light dark` on `html` for the system, or `light`
or `dark` on the grid or an ancestor) and the forced-colors (high contrast) mode. Set the
properties on `wj-grid` or any ancestor.

### Overriding styles

Every style the package ships, the component styles and the theme files, sits in one cascade
layer named `wj-grid`. A style of your app outside any layer wins over it whatever its
specificity, so a plain selector is enough and `!important` is never needed:

```css
wj-grid {
  --wj-grid-background: white; /* wins over the Material theme file too */
}

wj-grid .cell {
  padding-inline: 0.5rem;
}
```

If your app orders its own layers (Tailwind, for example), declare the grid's layer in that order
before any style loads, or it lands where the grid's styles first appear (when the grid is
first rendered), possibly after yours:

```css
@layer wj-grid, base, components, utilities;
```

| Property                                | What                                                                        |
| --------------------------------------- | --------------------------------------------------------------------------- |
| `--wj-grid-color`                       | text                                                                        |
| `--wj-grid-background`                  | body background                                                             |
| `--wj-grid-font`                        | `font` shorthand (default `inherit`)                                        |
| `--wj-grid-border-color`                | row lines                                                                   |
| `--wj-grid-header-border-color`         | line under the header (stronger than the row lines)                         |
| `--wj-grid-header-background`           | header row (opaque: rows scroll under it)                                   |
| `--wj-grid-header-color`                | header text                                                                 |
| `--wj-grid-header-font-weight`          | header weight (default `600`)                                               |
| `--wj-grid-header-sorted-color`         | header text of a sorted column (default: the header text)                   |
| `--wj-grid-header-hover-background`     | hovered sortable header (opaque)                                            |
| `--wj-grid-sort-indicator-color`        | sort arrow and key position (default `currentColor`)                        |
| `--wj-grid-sort-indicator-active-color` | sort arrow of a sorted column (default: `--wj-grid-sort-indicator-color`)   |
| `--wj-grid-row-hover-background`        | hovered row                                                                 |
| `--wj-grid-row-stripe-background`       | odd rows when `striped`                                                     |
| `--wj-grid-cell-padding`                | inline padding of a cell (default `0.75rem`)                                |
| `--wj-grid-state-color`                 | text of the empty, loading and error states                                 |
| `--wj-grid-scrollbar-color`             | `scrollbar-color`: thumb and track (default `auto`)                         |
| `--wj-grid-focus-ring-color`            | focus ring of a cell (default `currentColor`; `Highlight` in forced colors) |
| `--wj-grid-tooltip-background`          | tooltip of a truncated text                                                 |
| `--wj-grid-tooltip-color`               | tooltip text                                                                |
| `--wj-grid-resize-handle-width`         | width of a resize handle (default `0.5rem`)                                 |
| `--wj-grid-resize-handle-color`         | resize handle line at rest                                                  |
| `--wj-grid-resize-handle-active-color`  | resize handle line on hover, while dragging and in resize mode              |
| `--wj-grid-menu-glyph-color`            | header menu glyph at rest (full header colour on hover and focus)           |
| `--wj-grid-menu-background`             | header menu                                                                 |
| `--wj-grid-menu-color`                  | header menu text                                                            |
| `--wj-grid-menu-focus-background`       | focused item of the header menu                                             |
| `--wj-grid-menu-shadow`                 | `box-shadow` of the header menu                                             |
| `--wj-grid-dialog-shadow`               | `box-shadow` of the column chooser                                          |
| `--wj-grid-dialog-border-radius`        | corner radius of the column chooser (default `0.75rem`)                     |
| `--wj-grid-accent-color`                | column chooser checkboxes and Reset/Done buttons (default: none)            |

Breaking changes in `0.x` (phase 1, #258):

- the grid's roles changed from `table`/`cell` to `grid`/`gridcell`;
- `boolean` columns show "Yes"/"No" (the `WjGridIntl` texts) instead of "true"/"false".

To look like Material 3, load `theme/material.scss` once in the global styles:

```scss
@use '@wojciechjablonski/grid/theme/material';
```
