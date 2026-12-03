# wj-grid #451: header customisation for columns and column groups

- **Author:** Wojciech Jablonski
- **Status:** Accepted
- **Date:** 2026-12-03
- **Issue:** [#451](https://github.com/wojciechjablonski96/rota/issues/451); wrapping header
  text moves to [#268](https://github.com/wojciechjablonski96/rota/issues/268)
- **Builds on:** [#264 column groups](./wj-grid-264-column-groups.md),
  [#449 header menu on column groups](./wj-grid-449-group-header-menu.md)
- **Related designs:** [#258 ARIA, keyboard and texts](./wj-grid-258-aria-keyboard-texts.md),
  [#307 column presets](./wj-grid-307-column-presets.md),
  [#402 internal architecture](./wj-grid-402-internal-architecture.md)
- **Library rules:** [ADR-0007](../analysis/adr/0007-wj-ui-library.md),
  [`CODING_STANDARDS.md`](../../client/projects/wj-grid/CODING_STANDARDS.md)

---

## Overview

A header in wj-grid is plain text: a column's `header`, a group's `header`. An app cannot style
one header differently, cannot attach an explanation to a header, and cannot put an icon or a
badge in a group's label. This design adds three options:

- **`headerCellClass`**, on columns and groups: a CSS class, or several, on the header cell.
- **`headerDescription`**, on columns and groups: a text that explains the header. Sighted
  users see it in the grid's tooltip; screen readers hear it as the header's description.
- **`label`**, on groups: an app template drawn in place of the group's header text.

The grid keeps owning everything that makes a header work: the toggle, the menu glyph, the resize
handle, focus, keys and ARIA. The plain `header` stays the group's name everywhere: the
accessible name, the column chooser, the header menu and announcements.

The behaviour follows AG Grid's header class, header tooltip and group header component, used as
a reference for behaviour only. No code, text or option names come from another grid.

### Delivery

| PR   | Content                                                                              |
| ---- | ------------------------------------------------------------------------------------ |
| PR 0 | This design. The roadmap and the #264 Non-Goals move wrapping text to #268.          |
| PR 1 | `headerCellClass` and `headerDescription` on columns and groups; the tooltip change. |
| PR 2 | The group `label` template.                                                          |

### Terms

- **Header cell:** a `role="columnheader"` element: a column's header, or a group cell (one per
  fragment of a group, #264).
- **Description:** the text of `headerDescription`. Not a tooltip: the tooltip is one of the two
  places it shows.
- **Truncated:** a header whose text does not fit its cell (`isTruncated`).

## The Problem

Apps that show many columns need to tell headers apart and explain them:

- a group of columns that the user may edit, coloured differently from read-only ones;
- an abbreviated header ("Hrs") whose meaning ("Hours worked, breaks excluded") must be
  reachable without leaving the grid;
- a group label with a status icon or a count badge next to its name.

Today the first needs a global selector on the grid's internal markup, which can break on any
release; the second is impossible; the third is impossible. The issue also asks that none of this
fight the tooltip that already shows the full text of a truncated header.

## Goals

1. A static CSS class on any header cell, column or group, applied to every fragment of a group.
2. A description on any header, shown in the grid's one tooltip and read by screen readers.
3. A truncated header that has a description still shows its full text.
4. A group label template that is paint only: the group's name, focus, keys and ARIA do not
   change when an app adds one.
5. No change to saved state (`order`, `widths`, `visibility`, `pinning`, `openColumnGroups`).

## Non-Goals

- **Wrapping header text with a measured header height.** It needs header rows of measured
  height, which comes with #268 (variable and content-based row height). It leaves #451.
- **A template for column header cells.** Leaf headers hold the sort indicator and measure for
  fit-to-content; a template there needs its own design. Asked for by no app yet.
- **Interactive content in a label.** A group cell is one Tab stop with its own keys (#264 D11,
  #449). Buttons or links inside it would be unreachable by keyboard.
- **A class function per header** like `cellClass`. Headers do not depend on rows, and header
  states are already styled from attributes (`aria-expanded`, `aria-sort`, `data-pin`).
- **Menu options per group** (#449 left them to #451). No app need yet; a follow-up issue if
  one appears.

## Decisions

| ID  | Decision                                                                                                                                                                                                                                                                                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Names: `headerCellClass` (the header's counterpart of `cellClass`), `headerDescription` (what `aria-describedby` reads), `label` (the group's counterpart of a column's `cell` template). None is another grid's option name.                                                                                                                                                             |
| D2  | `headerCellClass` is a static `WjGridClass` on `WjGridColumn` and `WjGridColumnGroup`. It is bound with `[class]` on the header cell next to the grid's `[class.x]` bindings, as body cells already do. `WjGridClass` moves to `core/model/wj-grid-class.ts`; `public-api.ts` exports it from there, so imports do not change.                                                            |
| D3  | The grid's own classes are reserved: `cell`, `group-cell`, `header`, `stuck`, `pin-edge`, `moving`, `resizable`, `resizing`, `has-menu`, `sortable`. An app class styles colour, background, font and borders; it must not change height, padding, position or `overflow` (pinned headers are sticky and opaque). TSDoc says so; the grid does not check.                                 |
| D4  | `headerDescription` is a string, already translated. `''` and `undefined` mean none. A description equal to `header` (trimmed) is ignored, with a development warning, as it would be read twice.                                                                                                                                                                                         |
| D5  | A header is a tooltip target when it has a description or is truncated. One popover, one target rule in `CellTooltip.tooltipTarget`, so two tooltips can never show. Hover, focus and the resize path all go through it already.                                                                                                                                                          |
| D6  | The tooltip text comes from the model, never from `textContent`: the description; the full `header` when truncated; both, on two lines, header first, when both apply. Data cells keep `textContent`, as today. The grid adds no text of its own.                                                                                                                                         |
| D7  | Screen readers get the description through `aria-describedby`: one visually hidden element per column or group, id `${gridId}-description-${kind}-${id}` (`kind` is `column` or `group`). Every fragment of a group points at the same element. The description comes first in `aria-describedby`, before the grid's hints. The popover stays `aria-hidden`.                              |
| D8  | The header plan (`PlannedGroup`, `GroupCell`, `sameHeaderPlan`) does not change: it stays geometry only (#264). `GridView` reads the declared groups through a new `groups` input and looks each group cell's options up by `groupId`, as it already does for `resizable` and `menu`.                                                                                                     |
| D9  | `label` is a `TemplateRef<WjGridColumnGroupLabelContext>`; its context is `{ $implicit: header, group, open }`: the header text, the declared group, and its open state (`null` when collapse does not apply). It is the same for every fragment.                                                                                                                                         |
| D10 | A templated group cell renders `<span class="visually-hidden">{{ header }}</span>` and the template inside `<span class="header-text" aria-hidden="true" inert>`. The accessible name stays `header`; the template keeps the `.header-text` role, so truncation, the sticky label and the ellipsis keep working. `inert` keeps anything inside out of focus; clicks still reach the cell. |
| D11 | The template must show `header` as text (WCAG 2.5.3, Label in Name) and fit one line: taller content is clipped. In development, the grid warns once per group when a rendered label holds a focusable element.                                                                                                                                                                           |

### D5 and D6: when the tooltip shows, and what it says

| Header         | Truncated | Tooltip shows                                          |
| -------------- | --------- | ------------------------------------------------------ |
| no description | no        | nothing (as today)                                     |
| no description | yes       | the full header (as today)                             |
| description    | no        | the description                                        |
| description    | yes       | the full header, then the description on a second line |

Gestures and an open menu still suppress it; Escape closes it; hovering it keeps it open (WCAG
1.4.13); the 500 ms show and 300 ms hide delays and focus showing it at once do not change.
Moving focus along the header row opens it on each header that has a description, as it already
does on truncated ones.

## Critical User Journeys (CUJs)

### CUJ 1: Read an abbreviated header with the mouse (PR 1)

The "Hrs" column has `headerDescription: 'Hours worked, breaks excluded'`. The pointer rests on
its header: after 500 ms the tooltip shows the description. The pointer moves onto the tooltip:
it stays. The pointer leaves: it hides after 300 ms.

### CUJ 2: Hear it with a screen reader (PR 1)

Focus reaches the "Hrs" header with the arrow keys. The screen reader reads "Hrs, column header",
then the description, then the grid's sort and menu hints. The tooltip also shows, for sighted
keyboard users; Escape closes it and focus stays.

### CUJ 3: A narrow, described group (PR 1)

At 360 px the "Contact details" group is cut to "Contact de…" and has a description. Focus on it
shows "Contact details" on the first line and the description on the second.

### CUJ 4: Style editable columns (PR 1)

The app sets `headerCellClass: 'editable'` on the "Plan" group and its columns, and styles
`.editable` from global styles with a background. Moving a column out of the group splits it into
two fragments: both keep the class. Pinning one fragment keeps its background opaque.

### CUJ 5: A group label with a badge (PR 2)

The "Alerts" group has a `label` template that shows `{{ header }}` and a count badge. A screen
reader still reads "Alerts"; Enter still toggles it, Ctrl+Enter resizes it and Alt+ArrowDown
opens its menu. A press on the badge is a press on the cell: it still starts a group drag.

## Technical Plan (Architecture)

### 1. Model (PR 1, `label` in PR 2)

- `core/model/wj-grid-class.ts`: `WjGridClass`, moved from `grid/wj-grid.ts`, which imports it.
- `WjGridColumn` gains `headerCellClass?: WjGridClass` and `headerDescription?: string`.
- `WjGridColumnGroup` gains the same two, and in PR 2
  `label?: TemplateRef<WjGridColumnGroupLabelContext>`.
- `core/model/wj-grid-column-group-label-context.ts` (PR 2): the context interface.
- Column presets (#307): `headerCellClass` joins the keys safe as grid-wide defaults,
  `headerDescription` the keys that are not (`wj-grid-column.ts` TSDoc).

### 2. View data (PR 1)

- `GridViewInputs` gains `groups: Signal<ReadonlyMap<string, WjGridColumnGroup>>`, the declared
  groups by id. The grid builds it from its `columnGroups` input.
- `HeaderView` (leaf headers) gains `className: WjGridClass` and `description: string | null`.
- `GroupRowCell` gains the same, plus `label` and `labelContext` in PR 2. `groupRowCell` reads
  the group from `context.groups` by `groupId`.
- `describedBy` (leaf) and the group `describedBy` put the description id first (D7).
- `GridView.descriptions`: a computed list of `{ id, text }` for every shown column and drawn group
  with a description, deduplicated by group id, rendered as hidden spans.
- `GridView.tooltipTextOf(cell: HTMLElement): TooltipText | null`, with
  `TooltipText = { header: string; description: string | null }`: it reads `data-col` or
  `data-wj-grid-group` from the cell and looks the header up in the resolved columns or in
  `groupRows`, by key. No key is parsed.

### 3. Tooltip (PR 1)

- `TooltipPort` gains `headerText(cell): TooltipText | null`, implemented by the grid through
  `GridView.tooltipTextOf` (late-bound like `menuStatus`, as `GridView` is built last).
- `tooltipTarget`: a header is a target when `headerText(cell)?.description` is set or its
  `.header-text` is truncated. A data cell keeps today's rule.
- `showTooltip`: for a header, the popover gets one line (`description`, or `header`) or two
  `<span class="tooltip-line">` children (`header`, then `description`); for a data cell,
  `textContent` as today. The text is set with `textContent` on each line, never as HTML.
- The callers' local `truncated` variables (`grid-focus.ts`, `column-resizing.ts`) become
  `target`.

### 4. Template and styles (PR 1, PR 2)

- Leaf header cell and group cell: `[class]="header.className"` / `[class]="item.className"`.
- `aria-describedby` already bound from `describedBy`; nothing new in the template there.
- A `visually-hidden` block for `descriptions()`, outside the `@if (anyMenu() || anyGroupMenu())`
  block, so a grid with descriptions and no menu still has them.
- `.tooltip-line { display: block }` in `wj-grid.scss`.
- PR 2, group label:

  ```html
  @if (item.label; as label) {
  <span class="visually-hidden">{{ item.header }}</span>
  <span class="header-text" aria-hidden="true" inert>
    <ng-container
      [ngTemplateOutlet]="label"
      [ngTemplateOutletContext]="item.labelContext"
    />
  </span>
  } @else {
  <span class="header-text">{{ item.header }}</span>
  }
  ```

  `.group-label .header-text` keeps its nowrap, overflow and ellipsis rules; the template's
  content lays out inline inside it.

### 5. Development warnings (PR 1, PR 2)

- `warnDescriptionEqualsHeader(kind, id)` (D4), once per column or group.
- PR 2: after render, `warnFocusableLabel(groupId)` when a templated label contains `a[href]`,
  `button`, `input`, `select`, `textarea`, `[tabindex]` or `[contenteditable]`, once per group.

### 6. Interaction with other features

- **Collapse, resize, move, menu:** unchanged; the toggle, the handle and the glyph stay outside
  the template, and the cell keeps its keys.
- **Fit to content:** group fit measures the leaf cells (#264 D11), so a label template does not
  affect it. A future leaf template would have to.
- **Chooser and menu:** they use `header`, never the template.
- **Pinning:** the class and the description apply to every fragment, pinned or not.

### 7. Invariants added to `features/tooltip/README.md`

- A tooltip shows for truncated text, or for a header with a description.
- A header's tooltip text comes from the model; a data cell's from its text.
- One popover: at most one tooltip at a time.

## Risks

| Risk                                                                              | Mitigation                                                                                                                                                          |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An app class changes layout or makes a pinned header transparent.                 | D3 in TSDoc; reserved names listed; no runtime check, as with `cellClass`.                                                                                          |
| A template that is taller than the row, or does not contain `header`.             | TSDoc (D11); the clipped content is visible in development.                                                                                                         |
| `ngTemplateOutlet` recreating the label on every frame of a resize drag.          | `labelContext` built once per group and reused while the group's header, open state and template do not change; a spec checks the label's DOM node survives a drag. |
| The description makes the header row noisy for screen reader users.               | It is the app's choice to set one; the grid reads it once, as a description, never as the name.                                                                     |
| Test helpers find group cells by `textContent`, which now includes template text. | `grid-dom.ts` matches the accessible name: the hidden span when present, else `.header-text`.                                                                       |

## Alternatives Considered

- **AG Grid's names (`headerClass`, `headerTooltip`).** Rejected by author: the library takes no
  option names from another grid.
- **Passing the new options through the header plan.** Rejected by author: `sameHeaderPlan`
  ignores them, so a change to one alone would not render, and #264 keeps presentation out of the
  plan.
- **A second popover for descriptions.** Rejected by author: two tooltips could show at once; one
  popover with one target rule cannot.
- **Reading the tooltip text from `textContent`.** Rejected by author: a template's text, icon
  ligatures included, would leak into it.
- **A description that replaces the truncation text.** Rejected by author: the full text of a cut
  header would be lost for pointer users.
- **`aria-label` from `header` on a templated group cell.** Rejected by author: a visually hidden
  span keeps the name in the content, as for every other header, and leaves how `aria-expanded`
  is read unchanged.
- **A `data-` attribute carrying the tooltip text on each cell.** Rejected by author: it copies
  every description into the DOM twice; the port reads the model.
- **No template; decoration through `headerCellClass` with `::before`/`::after`.** Weighed: it
  covers icons drawn by CSS but not the app's own components (badges, counts). The template stays,
  in its own PR.
- **A class function per header (`(column) => WjGridClass`).** Rejected by author: headers do not
  depend on rows, and states have attributes to style.

## Detailed Implementation Plan

### PR 1: header class and description

- `core/model/wj-grid-class.ts` (new): `WjGridClass`. `grid/wj-grid.ts` imports it;
  `public-api.ts` exports it from the new file.
- `core/model/wj-grid-column.ts`: `headerCellClass`, `headerDescription`, with TSDoc (D3, D4);
  the presets' safe and unsafe key lists.
- `core/model/wj-grid-column-group.ts`: the same two options, TSDoc and example.
- `core/contracts/tooltip-port.ts`: `headerText(cell)`; `TooltipText` type next to it.
- `features/tooltip/cell-tooltip.ts`: target rule (D5) and two-line text (D6).
- `features/tooltip/README.md`: invariants (§ 7).
- `features/focus/grid-focus.ts`, `features/resizing/column-resizing.ts`: rename the local.
- `grid/grid-view.ts`: `groups` input, `className` and `description` on `HeaderView` and
  `GroupRowCell`, description id first in both `describedBy`, `descriptions`, `tooltipTextOf`.
- `grid/wj-grid.ts`: the `groups` map, the port's `headerText`, the description warning.
- `grid/dev-warnings.ts`: `warnDescriptionEqualsHeader`.
- `grid/wj-grid.html`: `[class]` on both header cells; the descriptions block.
- `grid/wj-grid.scss`: `.tooltip-line`.
- Specs: `cell-tooltip.spec.ts` (the four rows of the D5 table, Escape, suppression);
  `grid-view.spec.ts` (`describedBy` order, descriptions deduplicated by group);
  `wj-grid-groups.spec.ts` (class on every fragment, pinned fragment);
  `wj-grid-focus.spec.ts` (focus shows a description on a header that is not truncated);
  `dev-warnings.spec.ts`.
- Docs: `src/README.md` (options), the column group TSDoc example, the `/dev/patterns` demo
  (a described column, a classed group), `etc/wj-grid.api.md`.

### PR 2: group label template

- `core/model/wj-grid-column-group-label-context.ts` (new), exported from `public-api.ts`.
- `core/model/wj-grid-column-group.ts`: `label`, with TSDoc (D9–D11).
- `grid/grid-view.ts`: `label` and a cached `labelContext` on `GroupRowCell`.
- `grid/wj-grid.html`: the templated branch (§ 4); `NgTemplateOutlet` is already imported.
- `grid/dev-warnings.ts` and `grid/wj-grid.ts`: `warnFocusableLabel`, run after render in
  development.
- `grid/testing/grid-dom.ts`: group lookup by accessible name.
- Specs (`wj-grid-groups.spec.ts`): the accessible name equals `header`; Enter toggles,
  Ctrl+Enter resizes, Alt+ArrowDown opens the menu; a press on the label still starts a group
  drag; the label's node survives a resize drag; a truncated templated label shows the
  tooltip with `header`; the focusable-content warning.
- Docs: `src/README.md`, `/dev/patterns` (a group with a badge), `etc/wj-grid.api.md`.

### PR 0 (this design)

- This file.
- `docs/analysis/10-wj-grid.md`: #451 scope as above; wrapping header text listed with #268.
- `docs/designs/wj-grid-264-column-groups.md`: the Non-Goal on group header customisation points
  here and to #268 for wrapping.
- A comment on #451 and on #268 recording the move.

## Verification Plan

- `npx ng test wj-grid --watch=false`, `npm run lint`, `npx ng build wj-grid` on each PR.
- On `/dev/patterns`, for each PR: keyboard only; a screen reader (NVDA on Windows) reading the
  name and the description; 360, 840 and 1280 px; 200 % font size; light and dark; RTL (tooltip
  lines in reading order).
