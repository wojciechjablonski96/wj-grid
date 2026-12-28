# wj-grid #449: header menu on column groups

- **Author:** Wojciech Jablonski
- **Status:** Accepted
- **Date:** 2026-12-03
- **Issue:** [#449](https://github.com/wojciechjablonski96/wj-grid/issues/449); related
  [#450](https://github.com/wojciechjablonski96/wj-grid/issues/450) (groups in the chooser)
- **Builds on:** [#265 header menu](./wj-grid-265-header-menu.md),
  [#264 column groups](./wj-grid-264-column-groups.md),
  [#447 kept groups and group moves](./wj-grid-447-keep-together-group-moves.md),
  [#448 group resizing](./wj-grid-448-column-group-resizing.md)
- **Related designs:** [#263 pinning](./wj-grid-263-column-pinning.md),
  [#402 internal architecture](./wj-grid-402-internal-architecture.md)
- **Library rules:** [ADR-0007](../analysis/adr/0007-grid-library.md),
  [`CODING_STANDARDS.md`](../../projects/wj-grid/CODING_STANDARDS.md)

---

## Overview

Since #265 every column header with something to offer has a menu: a glyph at its end, and
Alt+ArrowDown, Shift+F10 or ContextMenu from the keyboard. A group header cell has none (#264
D10). Today the only ways to act on a group are a mouse drag (move, resize), the keyboard
shortcuts on the group cell (Enter to collapse, Ctrl+Enter to resize), and the Move group items
in the menus of its columns. A touch user can resize a group only column by column, and nobody
can pin a group in one step.

This design gives a group cell the same menu, with the items that act on a group:

- **Width:** Resize, Fit to content, Reset widths, Reset all widths (#448);
- **Pin:** Pin left, Pin right, Unpin, for every shown column of the group;
- **Column:** Move group (#447), Columns… (the chooser).

The menu opens, closes, places itself and moves focus as the column menu does. The popover
component and its keys do not change. What changes is what a menu belongs to: a column id
becomes a header target, the same column-or-fragment type that #448 introduced for resizing.

The behaviour follows the column group header menu of existing data grids, used as a reference for
behaviour only: a menu on the group header, pinning that applies to the whole group, and no sort
on a group. No code, text or option names come from another grid.

### Delivery

| PR | Content | Visible change |
| :--- | :--- | :--- |
| 0 | This design | none |
| 1 | `HeaderTarget`, the group menu with width, move and chooser items, its glyph, keys, texts and ARIA; the demo on `/dev/patterns` | a menu on group cells |
| 2 | Pin items for groups (`wouldPause` for several columns, one `pinning` write) | pin a group in one step |

### Terms

Terms from earlier designs, with the same meaning:

- **Fragment, fragment key** (#264 D9): a group header cell over one run of adjacent shown
  columns; its key is `groupId#ordinal`.
- **Origin column** (#264): the first shown column of a fragment. `GridFocus` keeps group focus
  as `(groupId, originColumnId)`.
- **Resize subject** (#448): the columns a resize changes, read once as it begins.
- **Menu contributor** (#265, #402): a part of the grid that builds and runs one group of menu
  items.

Terms this design adds:

- **Header target:** what a header cell stands for: a column, or a fragment of a group.
- **Group menu:** the header menu of a group cell.

## The Problem

A group cell is the natural place to act on a group, but it offers nothing a menu can reach:

- **Touch.** A finger cannot drag a group's resize handle well (it is 0.5 rem wide) and has no
  Ctrl+Enter. #448 left touch group resizing to this issue.
- **Pinning.** Pinning a group of four columns means opening four column menus. Each pin
  splits the group until the last column joins the others.
- **Discoverability.** Move group lives in the menus of the group's columns (#447 D7), where a
  user looking at the group cell will not look for it.

In the code, the menu is about one column:

- `HeaderMenuState.menuColumn` holds a column id; `openMenu`, `runMenuItem` and `menuAnchor`
  take one;
- `MenuContributor` has `offersItems(column)`, `menuItems(column)`, `runMenuItem(columnId, id)`;
- `HeaderMenuState.onKey` reacts only on a leaf header (`row === 0`);
- the menu glyph, `aria-haspopup` and the menu hint are on leaf headers only.

## Goals

- A menu on group cells, opened, used and closed the way a column menu is, from a mouse, a
  finger and the keyboard.
- Group resizing on touch, through Resize, Fit and Reset widths.
- Pinning a group in one step and one `pinning` write.
- No change to column menus, to grids without groups, or to `WjGridHeaderMenu`.

## Non-Goals

- **Hide group.** Hiding a group is a visibility feature and belongs with groups in the chooser
  (#450), which will add it to this menu.
- **Expand and Collapse items.** A collapsible group cell already toggles with Enter and with a
  tap on its glyph; an item would repeat them.
- **Group header customisation** (#451): menu options per group, icons, templates.
- **Moving Move group out of the column menu.** The column menu keeps it (#447 D7): from a
  column it is the only way to move an outer group whose cell is far away.
- **Sort on a group.** A group has no sort of its own.

## Decisions

- **D1. One target type for menus and resizing.** `ResizeTarget` (#448) moves to
  `core/logic/header-target.ts` as `HeaderTarget` and keeps its shape:
  `{ kind: 'column'; columnId }` or `{ kind: 'group'; key; groupId; originColumnId }`.
  `HeaderMenuState.menuColumn` becomes `menuTarget: HeaderTarget | null`. `WidthDraft` uses
  `HeaderTarget`; the name `ResizeTarget` goes.
- **D2. Contributors get group methods beside the column ones.** `MenuContributor` gains
  `offersGroupItems(fragment)`, `groupMenuItems(fragment)` and `runGroupMenuItem(fragment, id)`,
  where `fragment` is a `MenuFragment` (§ 2). The column methods do not change, so no column item
  changes. Taking a target in the existing methods was rejected (see Alternatives).
- **D3. Which items a group menu has**, in the menu order of #265:
  - `GridSorting`: none.
  - `ColumnResizing`, when the fragment has a resizable shown column: Resize, Fit to content,
    Reset widths (disabled when none of those columns has a `widths` entry), Reset all widths.
    They act on the fragment, as the group cell's handle and Ctrl+Enter do (#448 D4).
  - `ColumnPinning`, with `pinColumns` (PR 2): Pin left, Pin right, Unpin, on every shown column
    of the group, all fragments included (D5).
  - `MoveMode`, with `reorderColumns`: Move group for the cell's own group (not its parents),
    disabled when the group has no other legal place (#447).
  - `ColumnChooserState`, when the chooser is available: Columns….
- **D4. A group has a menu when some contributor offers it items.** Unlike a column, pin and
  move items alone give a group a menu: a group has no sort and no hide, so without them most
  groups in a grid that pins or reorders would have no menu, and touch users no way to pin or
  move them.
- **D5. Width acts on the fragment, pin and move on the whole group.** A resize changes what the
  cell spans (#448 D4). A pin or a move is a choice about the group: pinning only one fragment
  would keep the group split, which is rarely what the user asked for.
- **D6. Pin radios show the group's common side.** A side is checked when every shown column of
  the group is on it; when the columns differ, no radio is checked and Unpin is offered. Choosing
  the checked side writes nothing. A radio is disabled with the `pinNoSpace` hint when pinning
  the whole group to that side would pause it (`wouldPause` over several ids, § 5).
- **D7. ARIA.** A group cell with a menu gets `aria-haspopup="menu"`, the menu keys in
  `aria-keyshortcuts` (after `Control+Enter` when it is resizable) and the group menu hint in its
  description. A collapsible group cell already has `aria-expanded` for its open state (#264):
  there `aria-haspopup` is left out, since screen readers read `aria-expanded` with
  `aria-haspopup` as the state of the popup; the hint and `aria-keyshortcuts` still name the
  keys. This keeps the reason of #265 D15. To be confirmed with NVDA, JAWS and VoiceOver (see
  Verification).
- **D8. New texts, no changed ones.** `groupMenuLabel(header)` ("Details group menu"),
  `groupMenuHint` ("Alt+Down arrow or Shift+F10 for the group menu"), `menuResetWidths` ("Reset
  widths"), and `groupPinnedLeft`, `groupPinnedRight`, `groupUnpinned` (PR 2), in English and
  Italian. The column announcements cannot be reused: in Italian they agree with "colonna"
  (feminine) and a group is "gruppo" (masculine). Resize, Fit, Move group and Columns… reuse their
  texts.
- **D9. Focus after an item.** As for a column (#265): closing the menu gives focus back to the
  group cell, then the item runs. Resize keeps focus on the group cell (#448). After a pin, the
  group cell over the origin column becomes the active cell and is revealed, since the
  fragment's key can change when fragments merge. Move group enters move mode as from a column
  menu.
- **D10. The menu closes when its target goes.** As the column menu closes when its column is
  no longer shown, the group menu closes when its fragment key is no longer in the header plan
  (a column moved, hidden or pinned while it is open).

## Critical User Journeys (CUJs)

### CUJ 1: Resize a group on a phone (PR 1)

"Details" spans Amount and Date, both resizable. The user taps the menu glyph on the "Details"
cell; the menu "Details group menu" opens under it. They tap Resize: the menu closes, the group
cell is in resize mode and "Resizing Details…" is announced. They tap the header row where the
edge should go: the width is shared 2 : 3 between Amount and Date, and the mode confirms (#448).

### CUJ 2: Reset a group's widths by keyboard (PR 1)

On the "Details" cell the screen reader reads its label, "Ctrl+Enter to resize" and "Alt+Down
arrow or Shift+F10 for the group menu". Shift+F10 opens the menu with focus on Resize. Down
twice, Enter on Reset widths: focus is back on the group cell, the entries of Amount and Date
are removed in one write, and "Details width reset" is announced.

### CUJ 3: Pin a group (PR 2)

"Contact" spans Phone and Email, neither pinned. From the group menu the user chooses Pin left.
`pinning` gains `phone: 'start', email: 'start'` in one write, the "Contact" cell moves to the
start side with focus on it, and "Contact pinned left" is announced. The menu opened again shows
Pin left checked and Unpin.

### CUJ 4: Move a group from its cell (PR 1)

With `reorderColumns`, the user opens the "Contact" menu and chooses Move group: move mode starts
on "Contact", as from the Move group item of a column menu (#447).

### CUJ 5: A group with nothing to offer (PR 1)

"Totals" spans two columns that are not resizable, in a grid without `pinColumns`,
`reorderColumns` or the chooser. Its cell has no glyph, no `aria-haspopup`, and Shift+F10 does
nothing.

## Technical Plan (Architecture)

### 1. `HeaderTarget` (PR 1)

`core/logic/header-target.ts`:

```ts
export type HeaderTarget =
  | { readonly kind: 'column'; readonly columnId: string }
  | {
      readonly kind: 'group';
      readonly key: string;
      readonly groupId: string;
      readonly originColumnId: string;
    };

/** Whether two targets are the same column or the same fragment. */
export function sameTarget(a: HeaderTarget, b: HeaderTarget): boolean;
```

`width-draft.ts` imports it; `isDraftOf` uses `sameTarget`. The `ResizeTarget` name is replaced
in the resizing feature and its specs.

### 2. `MenuFragment` and the contributor contract (PR 1)

`core/contracts/menu-contributor.ts`:

```ts
/** A group cell whose menu is built: its fragment and the columns it spans (#449). */
export interface MenuFragment<T> {
  readonly target: Extract<HeaderTarget, { kind: 'group' }>;
  readonly header: string;
  /** The shown columns the fragment spans, in order. */
  readonly columns: readonly WjGridResolvedColumn<T>[];
}

export interface MenuContributor<T> {
  // unchanged: offersItems, menuItems, runMenuItem
  offersGroupItems(fragment: MenuFragment<T>): boolean;
  groupMenuItems(fragment: MenuFragment<T>): readonly MenuItem[];
  runGroupMenuItem(fragment: MenuFragment<T>, id: string): void;
}
```

`HeaderMenuState` builds a fragment from the header plan by key (`fragmentOf(key)`), the way
`ResizeWidths.groupSubject` reads a fragment. Each contributor's group items come from the pure
builder next to it, extended with a group variant: `groupWidthMenuItems`, `pinMenuItems` (whose
`side` is null when the group's columns differ), `groupMoveMenuItem` and `columnMenuItems`.

### 3. `HeaderMenuState` (PR 1)

- `menuTarget = signal<HeaderTarget | null>(null)`; `isOpen`, `close` read it.
- `menuItemsOf`: for a column target as today; for a group target the contributors'
  `groupMenuItems` of `fragmentOf(key)`, or none when the fragment is gone (D10).
- `menuLabel`: `menuLabel(header)` or `groupMenuLabel(header)`.
- `hasGroupMenu(fragment)`: some `offersGroupItems`.
- `openMenu(target)` toggles, refuses during a gesture or with the chooser open, as today; for a
  group it activates the group cell with `focus.activateGroup(groupId, originColumnId)`.
- `onKey`: on an active group cell, its fragment key (`fragmentKeyOf`, `group-navigation.ts`);
  with a menu and a menu key, opens it.
- `closeMenu` and `menuAnchor` find the cell of a target: `headerCellOf(columnId)` or
  `groupCellAt(groupId, originColumnId)`, as `ResizeWidths.cellOf` does.
- `runMenuItem(target, choice)` closes the menu, then calls `runMenuItem` or `runGroupMenuItem`
  when the target is still shown.

`WjGrid`'s effect that closes the menu when its column is gone reads `menuItemsOf`, which is
already empty for a gone fragment.

### 4. Contributors (PR 1, pins in PR 2)

- `ColumnResizing.runGroupMenuItem`: Resize enters resize mode on `groupSubject(key)` and puts
  focus on the group cell (the `handOverToMode` group path of #448); Fit and Reset widths call
  `fit(subject)` and `reset(subject)`; Reset all widths as for a column.
- `MoveMode.runGroupMenuItem`: `enterMoveMode(groupUnit(groupId, originColumnId))`.
- `ColumnChooserState.runGroupMenuItem`: `openChooser({ element: groupCell })`, so focus comes
  back to the group cell when the chooser closes.
- `GridSorting`: no group items.
- `ColumnPinning` (PR 2): see § 5.

### 5. Pinning a group (PR 2)

- `wouldPause(columns, sides, width, ids: readonly string[], side)`: the column version becomes
  the one-id case of it.
- `ColumnModel.pinMany(ids, pin)` writes all entries in one `pinning` update; `pin(id, pin)`
  calls it.
- The group's side (D6) is the side every shown column of the group has in `pinning`, else no
  side, with Unpin shown.
- After the write, focus goes to the group cell over the origin column (`activateGroup`), which
  is revealed where it lands, and the group announcement is made later, after the focus move,
  as for a column.

### 6. Template and view (PR 1)

- `GroupRowCell` gains `menu: boolean` (`hasGroupMenu` of its fragment), computed in
  `grid-view.ts` next to `resizable`.
- The group cell gets `class.has-menu`, the `menu-glyph` span (`data-wj-grid-no-sort`,
  `aria-hidden`, click opens its menu) before the resize handle, and the ARIA of D7. The
  `aria-describedby` list joins the resize hint and the group menu hint.
- `anyGroupMenu` renders the hidden `${gridId}-group-menu-hint` element, as `anyMenu` does for
  the column hint.
- `<wj-grid-header-menu>` takes `menu.menuTarget()`; its `column` input keeps its role (focus the
  first item when the menu changes) and receives the target's identity string.
- `ColumnDrag` already ignores presses on `[data-wj-grid-no-sort]`, so a press on the glyph
  never starts a group drag; `.menu-glyph` toggles the menu itself, as on a leaf header.

### 7. Interaction with other features

- **Resize mode and move mode:** the menu does not open while a gesture runs, as today.
- **Collapse:** collapsing a group changes its span but not its key: the open menu stays, and its
  items are rebuilt from the new fragment.
- **Kept groups (#447):** pinning a kept group pins all its columns, so it stays whole; Move
  group behaves as from a column menu.
- **Tooltip:** opening a group menu hides the cell tooltip, as for a column.

### 8. Invariants added to `features/header-menu/README.md`

- A menu belongs to one header target: a column or a group fragment.
- A group cell has a menu when a contributor offers it items; pin and move items alone count.
- Group width items act on the fragment's resizable shown columns; pin and move items on the
  whole group.
- A group menu closes when its fragment key leaves the header plan.
- A collapsible group cell never carries `aria-haspopup`.

## Risks

- **Two `aria-expanded` meanings avoided, at a cost.** A collapsible group cell does not say
  "menu" through `aria-haspopup`; only its description does. If screen reader testing shows the
  description is skipped, the fallback is `aria-haspopup` on every group cell with a menu,
  accepting the mixed reading. Tested before PR 1 merges.
- **A crowded group cell.** A narrow group cell now holds a label, a collapse glyph, a menu
  glyph and a resize handle. The label truncates first, as on a leaf header; the glyphs keep
  their size. Checked at 360 px and 200 % font size.
- **Pinning a large group can pause a side.** D6 disables the radio with the hint, as for a
  column, so nothing is written.

## Alternatives Considered

- **One method set taking a target** (`menuItems(target)` for both): every contributor would
  switch on the target kind, and the column paths, which are tested and stable, would change.
  Rejected by author: separate group methods leave column items untouched and keep each builder
  small.
- **A separate group menu state and component:** duplicates opening, closing, focus return and
  dismissal, which are the hard parts of #265. Rejected by author.
- **Pin and move items on the fragment only:** pinning one fragment keeps the group split and
  needs one menu per fragment to pin it whole. Rejected by author (D5).
- **`aria-haspopup` with `aria-expanded` on collapsible groups:** screen readers would read the
  group's open state as the menu's. Rejected by author (D7), following #265 D15.
- **Hide group in this issue:** needs rules for the always-shown column and hideable members,
  which #450 settles for the chooser. Deferred to #450.

## Detailed Implementation Plan

### PR 1: group menu with width, move and chooser items

- `core/logic/header-target.ts` (new): `HeaderTarget`, `sameTarget`; spec.
- `core/logic/width-draft.ts`: imports `HeaderTarget`, drops `ResizeTarget`.
- `features/resizing/*`: rename `ResizeTarget` to `HeaderTarget`; `ColumnResizing` implements the
  group contributor methods (§ 4); `width-menu-items.ts` gains `groupWidthMenuItems` with spec.
- `core/contracts/menu-contributor.ts`: `MenuFragment`, the three group methods.
- `features/sorting/grid-sorting.ts`, `features/pinning/column-pinning.ts` (until PR 2): group
  methods that offer nothing.
- `features/reordering/move-mode.ts`, `move-menu-items.ts`: the group's Move group item.
- `features/column-chooser/column-chooser-state.ts`, `column-menu-items.ts`: Columns… on a
  group.
- `features/header-menu/header-menu-state.ts`: § 3; `README.md`: § 8.
- `core/contracts/header-menu-port.ts`: `groupCellAt`, `activateGroup`, `headerPlan`.
- `core/i18n/wj-grid-texts.ts`: `groupMenuLabel`, `groupMenuHint`, `menuResetWidths`, English
  and Italian.
- `grid/grid-view.ts`: `menu` on `GroupRowCell`, `anyGroupMenu`.
- `grid/wj-grid.html`, `grid/wj-grid-groups.scss`: glyph, ARIA and hint on group cells.
- `grid/wj-grid-group-menu.spec.ts` (new): CUJ 1, 2, 4, 5; keys; focus return; closing when the
  fragment goes; ARIA of collapsible and plain group cells.
- `src/app/dev/patterns` demo: a group menu on the grouped grid.
- `src/README.md`: key map and keys table (menu keys on a group cell); the #264 invariant
  amended.

### PR 2: pin items for groups

- `core/logic/pin-layout.ts`: `wouldPause` over several ids; spec.
- `ColumnModel`: `pinMany`.
- `features/pinning/column-pinning.ts`, `pin-menu-items.ts`: group pin items (D6) and
  `runGroupMenuItem`; specs.
- `core/i18n/wj-grid-texts.ts`: `groupPinnedLeft`, `groupPinnedRight`, `groupUnpinned`.
- `grid/wj-grid-group-menu.spec.ts`: CUJ 3, a split group pinned whole, a disabled side.
- `docs/analysis/10-wj-grid.md`: #449 done.

## Verification Plan

- Unit specs for `sameTarget`, the group item builders and `wouldPause` with several ids.
- DOM specs for each CUJ, for the menu keys on a group cell, and for focus return after each
  item.
- By hand on `/dev/patterns`: 360, 840 and 1280 px; keyboard only; light and dark; 200 % font
  size; RTL (Pin left on the right side's labels stays physical, as for columns).
- Screen readers: NVDA with Firefox, JAWS with Chrome, VoiceOver with Safari. A plain group cell
  is read as having a menu; a collapsible one reads its open state and the menu hint, with no
  menu state read as the group's.
