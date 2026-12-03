# wj-grid #448: column group resizing

- **Author:** Wojciech Jablonski
- **Status:** Accepted
- **Date:** 2026-12-03
- **Issue:** [#448](https://github.com/wojciechjablonski96/rota/issues/448); related
  [#449](https://github.com/wojciechjablonski96/rota/issues/449) (group header menu)
- **Builds on:** [#264 column groups](./wj-grid-264-column-groups.md),
  [#261 resizing](./wj-grid-261-resizing.md),
  [#445 split column resizing](./wj-grid-445-split-column-resizing.md)
- **Related designs:** [#447 kept groups and group moves](./wj-grid-447-keep-together-group-moves.md),
  [#263 pinning](./wj-grid-263-column-pinning.md)
- **Library rules:** [ADR-0007](../analysis/adr/0007-wj-ui-library.md),
  [`CODING_STANDARDS.md`](../../client/projects/wj-grid/CODING_STANDARDS.md)

---

## Overview

Since #261 a user can resize one column: drag the edge of its header, double-click the edge to
fit, or use keyboard resize mode (Ctrl+Enter). Since #264 columns can sit under group headers,
but a group header cell has no edge to drag and no Ctrl+Enter (#264 D10). Widening a group of
four columns means resizing four columns, one at a time.

This design lets a user resize a group header cell the way they resize a column header:

- drag the trailing edge of the group cell;
- double-click that edge to fit every column under it;
- press Ctrl+Enter on the group cell for keyboard resize mode, with the keys of column resize
  mode.

The new group width is shared among the **resizable shown columns under the cell**, in
proportion to their widths when the resize began, each kept within its own minimum and maximum.
Columns that are not resizable keep their width. The result is written to `widths` once, when
the resize ends, as one entry per changed column. `widths` stays a map of column ids to widths:
nothing about groups is saved.

The behaviour follows AG Grid's group header resize, which is used as a reference for behaviour
only: proportional sharing, columns that are not resizable left alone, no handle on a group
without a resizable column, and a double-click on the edge that fits the group's columns. No
code, text or option names come from another grid. Keys follow wj-grid's own contract
([`src/README.md`](../../client/projects/wj-grid/src/README.md)).

### Delivery

| PR | Content | Visible change |
| :--- | :--- | :--- |
| 0 | A resize target (column or group fragment), a width draft of several columns, `resizeMany`, the pure `distributeWidth` | none |
| 1 | The handle on group cells: drag and double-click fit; the demo on `/dev/patterns` | group resize with a mouse or pen |
| 2 | Keyboard group resize mode: Ctrl+Enter on a group cell, the resize hint on group cells | group resize by keyboard |

### Terms

Terms from earlier designs, with the same meaning:

- **Fragment, fragment key** (#264 D9): a group header cell over one run of adjacent shown
  columns; its key is `groupId#ordinal`.
- **Shown column** (#264 D5): a column the grid draws, after `hideBelow`, `visibility` and
  collapse.
- **Bounds** (#261): a column's `min` and `max` width in rem (`WjGridBounds`).
- **Draft** (#261): the width shown during a resize, never written to `widths` before it ends.

Terms this design adds:

- **Resize target:** what one resize changes: one column, or one fragment of a group.
- **Children of a fragment:** the shown columns the fragment spans, inner groups' columns
  included. Its **resizable children** are those with `resizable`; the others are its **fixed
  children** for the length of the resize.
- **Group width:** the sum of the solved widths of a fragment's children, the width its cell is
  drawn at (#264 § 4).

## The Problem

A user who finds a group of columns too narrow has to find each column's edge, in a header row
that groups make taller and busier, and drag them one by one. Keeping their proportions by hand
is hard. A keyboard user has to enter resize mode on each column in turn.

In the code, everything about a resize is about one column:

- `WidthDraft` holds one `columnId` and one `width`;
- `Press`, `ResizeMode` and `ModeOutcome` hold one column id and one original width;
- `ColumnModel.resize` writes one entry of `widths`;
- `ResizeWidths.widthAt`, `fitWidth` and `currentWidth` read one header cell;
- group cells carry `data-wj-grid-group`, never `data-wj-grid-cell`, so no column feature reaches
  them (#264 D11).

## Goals

- Resize a group fragment with a mouse or pen by its edge, and fit its columns with a
  double-click on that edge.
- Resize a group fragment by keyboard, with the keys and the announcements of column resize mode.
- One write of `widths` per finished resize, as for a column.
- Exact, testable sharing: a pure `distributeWidth`.
- No change for grids without groups, and no change to column resizing.

## Non-Goals

- **A header menu on group cells** (#449): Resize, Fit and Reset items for a group, and with
  them group resizing on touch. Until #449 a finger resizes the columns of a group one at a time,
  through each column's menu, as it does today.
- **A group width model.** `widths` keeps column ids only; a group's width is always the sum of
  its children's.
- **Shift-drag variants** (resize only the last column, or move width between neighbours).
- **Resizing hidden children.** A collapsed group, or a group with a column hidden by
  `visibility` or `hideBelow`, resizes the columns it shows; the others keep their entries.

## Decisions

- **D1. One target type for both resizes.** `ResizeTarget` is
  `{ kind: 'column'; columnId }` or `{ kind: 'group'; key; groupId; originColumnId }`. The press,
  resize mode, the draft and the outcomes carry a target instead of a column id. Column resizing
  keeps its code paths: only the type of the id changes. Two parallel group classes were
  rejected (see Alternatives).
- **D2. The draft holds widths by column.** `WidthDraft` becomes
  `{ target; widths: Readonly<Record<string, number>>; inMode }`. A column resize has one entry,
  a group resize one per resizable child. `ColumnModel.resizedWidth` reads `draft.widths[id]`, so
  the solver, the layout and the group cells follow the draft with no other change.
- **D3. Proportional sharing from the start of the resize.** Every step computes the children's
  widths from their widths when the resize began, never from the previous frame or step, so the
  ratios never drift and a step back gives the widths back. See § 2.
- **D4. Only the fragment's resizable shown children change.** A split group resizes the
  fragment that was grabbed; fixed children keep their width; hidden children keep their
  entries. A fragment with no resizable child has no handle and no Ctrl+Enter.
- **D5. Flexible children become fixed,** as a resized column does today: the resize writes an
  entry for each resizable child whose width changed. A child whose width the sharing leaves as
  it was gets no entry, so a flexible child at its limit stays flexible.
- **D6. The group's bounds** are the fixed children's widths plus the sum of the resizable
  children's minimums, and plus the sum of their maximums (`Infinity` when one has none). Home
  goes to the minimum; an arrow that reaches a bound announces it, as for a column.
- **D7. Fit on a group fits each resizable child** with `fitWidth`, the same measure as a
  column's End and double-click. The group width that results is announced.
- **D8. Reset on a group** (Delete or Backspace in group resize mode) removes the `widths`
  entries of the fragment's resizable children, in one write.
- **D9. The texts of column resizing are reused,** with the group's header as the name: every
  width text already takes a `header` argument and says nothing about columns, except
  `resizeHint`, which names only the keys. No text is added, so no app translation breaks.
- **D10. The handle is on the trailing edge of the group cell,** as on a leaf header, with the
  same size, `data-wj-grid-no-sort` and the same pointer rules: mouse and pen, primary button.
  `ColumnDrag` already ignores presses on `.resize-handle` and `[data-wj-grid-no-sort]`, so a
  press on the handle never starts a group move.

## Critical User Journeys (CUJs)

### CUJ 1: Widen a group with the mouse (PR 1)

The "Details" group spans Amount (8 rem) and Date (12 rem), both resizable. The user drags the
trailing edge of "Details" 5 rem towards the end. The edge follows the pointer, Amount becomes
10 rem and Date 15 rem, and "Width set: Details, 25% of the grid width" is announced on release.
`widths` gains `amount: 10, date: 15` in one write.

### CUJ 2: Fit a group (PR 1)

The user double-clicks the edge of "Details". Amount and Date each get the width that shows
their header and their rendered cells whole; "Details fitted, …" is announced. Neither press of
the double-click dragged, as for a column.

### CUJ 3: Resize a group by keyboard, then cancel (PR 2)

On the "Details" group cell the screen reader reads its label and "Ctrl+Enter to resize". The
user presses Ctrl+Enter: "Resizing Details. Left and Right arrows change the width…". Right
arrow, three times: the group widens by 1.5 rem, shared 2 : 3, and the width is announced after
the keys stop. Escape puts both columns back and announces the cancel; nothing is written.

### CUJ 4: A group with a column that is not resizable (PR 1)

"Shift" spans Start (resizable), End (resizable) and Break (not resizable, 6 rem). Dragging the
edge of "Shift" changes Start and End only; the group can never be narrower than 6 rem plus the
minimums of Start and End.

### CUJ 5: A split group (PR 1)

Pinning has cut "Contact" in two: Phone is pinned to the start, Email is not. The user resizes
the unpinned "Contact" fragment: only Email changes.

## Technical Plan (Architecture)

### 1. The target and the draft (PR 0)

`core/logic/width-draft.ts` (`ColumnReads.draft` keeps its type, now imported from there):

```ts
export type ResizeTarget =
  | { readonly kind: 'column'; readonly columnId: string }
  | {
      readonly kind: 'group';
      readonly key: string; // fragment key, e.g. 'details#0'
      readonly groupId: string;
      readonly originColumnId: string;
    };

export interface WidthDraft {
  readonly target: ResizeTarget;
  /** The width shown for each column the resize changes, in rem. */
  readonly widths: Readonly<Record<string, number>>;
  readonly inMode: boolean;
}
```

`ColumnCommands` gains `resizeMany(widths: Readonly<Record<string, number>>)`, which writes all
entries in one `widths` update, and `resetWidths(ids: readonly string[])`, which removes them in
one write (a no-op when none is present). `resize` and `resetWidth` stay and call them.

The same file has `columnDraft(columnId, width, inMode)`, `isColumnDraft(draft, columnId)` and
`draftedWidth(draft, columnId)`, so the column paths read and write the new shape in one call.
The template's `.resizing` class on a leaf header reads `resizingColumn()`, the column of a
column target; a group cell gets `.resizing` when `draft.target.key === item.key` (PR 1). A
draft is stale when one of its columns is no longer shown.

### 2. `distributeWidth` (PR 0)

A pure function in `core/logic/group-widths.ts`:

```ts
export interface SharedChild {
  readonly id: string;
  /** Its width when the resize began, in rem. */
  readonly width: number;
  readonly bounds: WjGridBounds;
}

/** The children's widths that sum to `total`, in proportion to `width`, within their bounds. */
export function distributeWidth(
  children: readonly SharedChild[],
  total: number,
): Readonly<Record<string, number>>;
```

1. `total` is first clamped to the sum of the minimums and the sum of the maximums.
2. **Share.** Each open child gets `total_open × width / Σ width_open`, where `total_open` is the
   total minus the frozen children's widths. A child whose share crosses a bound is frozen at
   that bound; when the minimums add more width than the maximums take away, only the minimums
   freeze, then the rest is shared again. Each round freezes at least one child, as in
   `columnWidths` (#264 § 4).
3. **Round.** Every width is rounded down to 1/16 rem, the unit of resized widths
   (`roundNearest` in `resize-width.ts`), and the 1/16 rem steps that are left go to the children
   with the largest remainders, ties to the earlier child, never past a maximum. The sum is
   exactly `total` rounded to 1/16 rem, so the group edge lands where the pointer or the key put
   it.

The result has every child; the commit leaves out the entries that did not change (D5, § 6).

### 3. Reading a target (PR 1)

A resize reads its target once, as it begins, into a `ResizeSubject`
(`features/resizing/resize-subject.ts`): the target, its header (D9), its width and bounds, the
resizable children with their `currentWidth` and bounds, and the fixed children's total. A
column is a subject with one child and nothing fixed, so one code path serves both.
`ResizeWidths` (`features/resizing/resize-widths.ts`) builds subjects and reads through them:

| Read | Column | Group fragment |
| :--- | :--- | :--- |
| `currentSubject(column)` / `groupSubject(key)` | `currentWidth`, `column.bounds` | the sum of the children's `currentWidth`; bounds by D6 |
| `widthAt(subject, x)` | `pointerWidth` from the header cell | `pointerWidth` from the group cell's rect, with the group's bounds |
| `fitWidths(subject)` | `{ [id]: fitWidth(column) }` | each resizable child's `fitWidth`, fixed children left out (D7) |
| `draftWidths(subject, width)` | `{ [id]: width }` | the fixed children's width subtracted, then `distributeWidth` over the children (D3) |
| `cellOf(target)` | `headerCellOf(id)` | `groupCellAt(groupId, originColumnId)` |

The press and resize mode keep the subject; every draft is computed from it, never from the
previous draft.

The children of a fragment come from the header plan (`GroupCell.firstColumn`, `span`) over
`ColumnModel.resolved()`; a fragment that is no longer in the plan (a model update during the
resize) ends the resize as a stale draft does today.

### 4. Pointer (PR 1)

- `wj-grid.html` renders `span.resize-handle` in a group cell when the fragment has a resizable
  child (`GroupRowCell.resizable`, computed in `grid-view.ts`). Its `pointerdown` calls
  `resizing.onGroupHandlePointerDown(event, item.key)` and its `dblclick` calls
  `onGroupHandleDblClick(item.key)`.
- `HandleDrag` keeps its code; `Press.columnId` and `Press.original` become `Press.subject`.
  Every frame sets the draft to `draftWidths(subject, widthAt(subject, x))`.
- A click without a drag hands over to group resize mode on the group cell, as a click on a
  column handle does; until PR 2 lands, a click without a drag does nothing.
- A double-click fits (D7) unless either press dragged, as for a column.
- `ColumnDrag` ignores the handle (D10); the group cell's own press still moves the group.

### 5. Keyboard (PR 2)

- `ResizeMode.onShortcut` also accepts the active group cell: Ctrl+Enter enters group resize mode
  when the fragment has a resizable child. On every other group cell Ctrl+Enter does nothing, as
  today.
- `applyResizeKey` is unchanged: it works on one number, the group width, with the group's
  bounds. Each step's width becomes a draft through `draftWidths`.
- End sets the draft to `fitWidths`; Delete and Backspace reset (D8); Enter and Tab confirm;
  Escape cancels.
- A press on a header cell, leaf or group, places the group's trailing edge under the pointer and
  confirms, as `placeEdge` does for a column.
- Focus stays on the group cell; focus leaving it confirms (`isFocusOutside` compares with
  `cellOf(target)`).
- `revealEdge` scrolls the group cell's trailing edge into view.
- A group cell with a resizable child gets `aria-describedby` with the resize hint, and
  `aria-keyshortcuts="Control+Enter"`.

### 6. Writing (PR 1)

`ColumnResizing.commit(subject, widths)` calls `resizeMany` with the entries that differ from
the subject's children (`changedWidths`); when none does, it writes nothing and announces
nothing. It announces `widthSet(subject.header, share(subjectWidth(subject, widths)))`.
Cancel, finish and the dragged flags are unchanged.

### 7. Interaction with other features

| Feature | Effect |
| :--- | :--- |
| Pinning (#263) | A stuck fragment resizes through `pinnedWidth`, which reads `resizedWidth`, so its children follow the draft. Each side's fragments are separate targets. |
| Collapse (#264) | A closed group resizes its shown children. Opening it later shows the hidden ones at their own widths. |
| Kept groups and moves (#447) | No change: a resize never changes `order`. A press on the handle is not a group move press. |
| Reset all widths | Unchanged: it removes every declared resizable column's entry, the ones a group resize wrote included. |
| Column chooser, header menu | Unchanged. The group menu is #449. |
| `hideBelow` | A resize that hides a column through `hideBelow` behaves as a column resize does today: the column hides after the write. |

### 8. Invariants added to `features/resizing/README.md`

- A resize changes one target; a group target changes only the resizable shown children of its
  fragment.
- Every draft of a group resize is computed from the widths when the resize began.
- The children's widths sum to the group width asked for, rounded to 1/16 rem and within the
  group's bounds.
- A finished resize writes `widths` once, with only the entries that changed.

## Risks

- **The edge can trail the pointer** when a fixed child or a column before the group is
  flexible: the flexible columns shrink as the group grows. Column resizing has the same effect
  today, and the pointer reads the cell's rect on every frame, so the edge catches up on the next
  frame. The specs pin the case where every other column is fixed.
- **Rounding.** Sixteenths of a rem shared among many children could leave a child at its
  maximum and a step that has nowhere to go. The rounding never passes a maximum, and the total
  is clamped to the bounds first, so the sum is always reachable.
- **The draft shape changes** (D2). `WidthDraft` is internal (not in `etc/wj-grid.api.md`); every
  reader is in `ColumnModel`, `wj-grid.ts` and `features/resizing`. PR 0 changes them all with
  no visible change, and the existing resizing specs must pass unchanged.

## Alternatives Considered

- **Parallel group classes** (`GroupHandleDrag`, `GroupResizeMode`). Rejected by author: they
  would copy the press, the threshold, the dragged flags, Escape, the hand-off to resize mode and
  the key table. The two resizes differ only in what they read and write, which `ResizeWidths`
  can answer per target.
- **Share equally** instead of in proportion. Rejected by author: it changes the ratios the user
  chose, and AG Grid shares in proportion.
- **Share from the previous frame.** Rejected by author: rounding and bounds make the ratios
  drift during a long drag, and stepping right then left does not give the widths back.
- **Give all of the change to the last child.** Rejected by author: it is the Shift-drag variant
  some grids offer, a separate feature (Non-Goals).
- **A `groupWidths` model.** Rejected by author: a group's width would then disagree with its
  children's as soon as one of them is resized alone; `widths` by column stays the single
  source.
- **New texts for groups.** Rejected by author: every width text already takes the header's
  name, and new required texts would break app translations of `WjGridTexts`.

## Detailed Implementation Plan

### PR 0: target, draft and sharing, no visible change

- `src/core/logic/width-draft.ts` (new): `ResizeTarget`, the new `WidthDraft`, `columnDraft`,
  `isColumnDraft`, `draftedWidth`.
- `src/core/contracts/column-commands.ts`: `WidthDraft` moves out; `resizeMany` and
  `resetWidths` in `ColumnCommands`.
- `src/grid/column-model.ts`: `resizedWidth` reads `draft.widths`; `resizeMany`, `resetWidths`;
  `resize` and `resetWidth` call them.
- `src/core/logic/group-widths.ts` (new) and its spec: `distributeWidth` and `groupBounds`.
  Cases: proportional sharing, a child at its minimum, at its maximum, minimums and maximums in
  one round, rounding that sums exactly, a step back that gives the widths back, an unbounded
  maximum, one child.
- `src/features/resizing/handle-drag.ts`, `resize-mode.ts`: drafts through `columnDraft` and
  `isColumnDraft`; the press and the mode still hold a column id.
- `src/grid/wj-grid.ts`, `src/grid/wj-grid.html`: `resizingColumn()` for the `.resizing` class;
  the stale draft check reads the draft's columns.
- `src/grid/column-model.spec.ts`: `resizeMany` and `resetWidths` write once each.
- The resizing and menu specs pass unchanged.

### PR 1: pointer on group cells

- `src/grid/grid-view.ts`: `GroupRowCell.resizable`.
- `src/grid/wj-grid.html`: the handle in group cells, and the `.resizable` and `.resizing`
  classes. `wj-grid.scss` needs no change: the leaf header rules for `.resizable` cells (the
  inline end padding that reserves the handle) already match the group row.
- `src/grid/wj-grid.ts`: `resizingGroup`; the stale gesture check covers a group draft.
- `src/features/resizing/resize-subject.ts` (new): `ResizeSubject`, `columnSubject`,
  `changedWidths`, `subjectWidth`.
- `src/features/resizing/press.ts`, `handle-drag.ts`, `resize-mode.ts`, `column-resizing.ts`: a
  `ResizeSubject` in place of the column id and original width.
- `src/core/contracts/resizing-port.ts`: `groupCellAt`; `resizeMany` in place of `resize`.
- `src/features/resizing/resize-widths.ts`: the reads of § 3.
- `src/features/resizing/column-resizing.ts`: `onGroupHandlePointerDown`,
  `onGroupHandleDblClick`, `commit` with several widths.
- `src/grid/wj-grid-group-resizing.spec.ts` (new): CUJ 1, 2, 4 and 5; Escape during a drag; a
  drag that ends where it began writes nothing; no handle on a group with no resizable child;
  a press on the handle does not move the group.
- `client/projects/rota/src/app/dev/patterns/patterns.ts` (the demo): "Details" with resizable
  children, and one group with a column that is not resizable.

### PR 2: keyboard

- `src/features/resizing/resize-mode.ts`: `onShortcut` on group cells, `placeEdge` on group cells,
  `isFocusOutside` and `revealEdge` through `cellOf(target)`.
- `src/features/resizing/column-resizing.ts`: the click hand-off to group resize mode.
- `src/grid/wj-grid.html`: `aria-describedby` and `aria-keyshortcuts` on resizable group cells.
- `src/grid/wj-grid-group-resizing.spec.ts`: CUJ 3; Home, End, Delete, Tab, focus leaving,
  a click on the handle entering the mode, the bound announcements.
- Docs: `features/resizing/README.md` (§ 8), `src/README.md` (the header keys table:
  Ctrl+Enter on a group cell), `docs/analysis/10-wj-grid.md` (#448 done).

## Verification Plan

- Unit: `group-widths.spec.ts`.
- DOM: `wj-grid-group-resizing.spec.ts`; the existing `wj-grid-resizing.spec.ts`,
  `wj-grid-menu.spec.ts` and `wj-grid-dragging.spec.ts` unchanged.
- By hand on `/dev/patterns`, at 360, 840 and 1280 px, light and dark, 200 % text and RTL:
  drag, double-click, keyboard mode with a screen reader, a split fragment, a collapsed group.
