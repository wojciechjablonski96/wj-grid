# wj-grid #854: a default look with a character of its own

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, two rounds)
- **Date:** 2026-12-29
- **Issue:** [#854](https://github.com/wojciechjablonski96/wj-grid/issues/854)
- **Builds on:** the custom properties of `core/styles/_tokens.scss` and
  [#855 small buttons](https://github.com/wojciechjablonski96/wj-grid/issues/855)

Code paths are relative to `projects/wj-grid/src`. Properties are written without their `--wj-grid-`.

## Overview

Without a theme the grid is all greys: no accent colour, no outer edge, and a header, group rows and a
menu of the same grey. Three looks were tried on the live examples, in light and dark: Slate (quiet,
grey-blue header, indigo accent), Ink (dark navy header) and Air (no header band). The owner chose
**Slate**. This design turns the trial into the defaults of the library.

Most of it is new fallback values in `_tokens.scss`. What needs more is one accent that everything
follows (D2) without breaking the themes of today (D3), the frame (D4) and the transitions (D6).

## Terms

- **Fallback:** the value a style uses when the app does not set the property.
- **Accent:** the one strong colour, `accent-color`. **Indigo** is its fallback, `#4338ca` light and
  `#a5b4fc` dark.
- **Partial theme:** an app that sets a few properties and leaves the others to their fallbacks.
- **Marked cells:** the cells of a range (#276). **Context row:** a tree row shown only for the rows
  under it (#286). **Stuck:** what stays in place while the rest scrolls. **Busy line:** the line that
  moves under the header while a server answers (#283).

## Goals

- The grid looks finished with no theme, in light and dark, at 360 and 1280 px.
- One property, the accent, gives the grid the colour of an app.
- A partial theme that is readable today stays readable. D3 names the two exceptions.
- Texts keep a contrast of 4.5, and what tells a state or a control 3 (WCAG 2.2, 1.4.3 and 1.4.11).
- What answers to the pointer does so softly, and at once for a reader who wants less motion.

## Non-Goals

- Icons (#856), the shape and layout of fields, checkboxes and dialogs (#859), the look of the site
  (#860). Here they only take the new colours.
- A new look for `theme/material` (D7), or other looks in the package (D8).
- The colours of errors, changed cells and flashes: they carry a meaning, and read well on the new
  backgrounds. The shadow of dialogs, the small buttons of #855 and the scroll bars stay too.

## Decisions

### D1. The colours

Neutrals turn from grey to slate, a grey with some blue. The lines between the rows get lighter than
the frame and the line under the header, so the rows recede and the grid holds together.

| Property                                     | Light               | Dark                   |
| :------------------------------------------- | :------------------ | :--------------------- |
| `color`, `menu-color`                        | `#1b1d28`           | `#e6e7ee`              |
| `background`                                 | `#fff`              | `#1a1b21`              |
| `border-color`, lines between rows           | `#e8ebf1`           | `#2b2d37`              |
| `border-color`, edges                        | `#cbd2de`           | `#3a3d49`              |
| `header-background`                          | `#f4f6fa`           | `#22242c`              |
| `header-hover-background`                    | `#e7ebf3`           | `#2d303b`              |
| `header-color`                               | `#4a5268`           | `#b7bccb`              |
| `header-border-color`, `pinned-border-color` | `#cbd2de`           | `#3a3d49`              |
| `resize-handle-color`                        | `#cbd2de`           | `#3a3d49`              |
| `field-border-color`                         | `#6b7488`           | `#8a91a5`              |
| `menu-glyph-color`                           | `#5d6680`           | `#a0a6b8`              |
| `row-hover-background`                       | `#f1f3fb`           | `#252733`              |
| `row-stripe-background`                      | `#f8f9fc`           | `#1e2027`              |
| `row-group-background`                       | `#fafbfd`           | `#1f2128`              |
| `row-context-color`                          | `#4a5268`           | `#b7bccb`              |
| `menu-background`                            | `#fff`              | `#26272e`              |
| `tooltip-color` on `tooltip-background`      | `#fff` on `#262a36` | `#1a1b21` on `#e6e7ee` |

`border-color` gets two fallbacks. Between rows it is the pale line. A new variable, `$edge-color`, reads
the same property with the darker fallback, for what needs an edge: the line of the pinned rows
(`pinned-row-border-color` falls back to it), the bordered buttons of the paginator, the load strip and
the group gap, the list of options and its button, the large editor and the message of a cell. The lines
inside the list of options and around the values of a filter are of the pale kind.

The arrow of a header that is not sorted has an opacity of 60 %, which would give 2.7: it becomes 70 %,
which gives 3.3.

Lowest contrasts, computed: accent as text and header text 6.5 (hovered header), texts of marked
cells in a selected row 5.4 (dark), field edges 4.3, the line of marked cells in a selected row 3.7
(dark). Three things stay below the goal:

- A context row that is selected and marked at once: 3.8 in dark. It is 3.3 today.
- A worded button of a dialog while it is pressed: 4.46 in dark.
- The resize handle at rest: 1.4, about as today. It repeats the edge of the column, and the pointer
  over it shows the accent.

### D2. One accent, and what follows it

| What                                                   | Its colour                                   |
| :----------------------------------------------------- | :------------------------------------------- |
| Text and arrow of a sorted header                      | the accent                                   |
| Bar of a selected row, line and handle of marked cells | the accent                                   |
| Resize handle in use, busy line                        | the accent                                   |
| Checkboxes, worded buttons of dialogs and panels       | the accent                                   |
| `row-selected-background`                              | the accent at 12 % light, 22 % dark          |
| `cell-range-background`                                | the accent at 14 % light, 20 % dark          |
| `menu-focus-background`                                | the accent at 12 %                           |
| Focus rings, and the lines that show where a drop goes | as today: the colour of the text they lie on |

The tints are see-through, written as
`light-dark(color-mix(in srgb, <accent> 12%, transparent), color-mix(in srgb, <accent> 22%, transparent))`.
What sticks already paints the tint of its row over an opaque base, as the Material theme needs.

**The focus ring does not take the accent.** Apps colour cells by `cellClass`, `rowClass` and
`headerCellClass`. The colour of the text reads on each of them; an indigo ring on a dark red cell would
have a contrast of 1.2, and no property can tell. An app that wants it sets `focus-ring-color`, as today.

**What an accent needs.** It is a text in two places: on the header, plain and hovered, and on the worded
buttons of dialogs and panels, plain, hovered and pressed. It needs 4.5 on each, in both schemes. The guide
says so and opens with one that has it: `light-dark(#115e59, #5eead4)`, a teal with 4.8 on the
pressed button of a panel, its lowest in light.

The item under the pointer in a list of options stays at half the tint of the focused one: about as
strong as today.

### D3. A partial theme stays readable

A new fallback first follows what the style follows today. The whole chain of each variable, from the
first that is set:

| Variable                                                                                | Chain                                                                           |
| :-------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------ |
| `$header-color`                                                                         | `header-color`, `color`, slate                                                  |
| `$header-sorted-color`                                                                  | `header-sorted-color`, `header-color`, `color`, `accent-color`, indigo          |
| `$sort-indicator-active-color`                                                          | as today: `sort-indicator-active-color`, `sort-indicator-color`, `currentcolor` |
| `$busy-line-color`, new                                                                 | `accent-color`, `header-color`, `color`, indigo                                 |
| `$accent-text-color`, dialogs and panels                                                | `accent-color`, `menu-color`, indigo                                            |
| `$page-accent-color`, new, the filter bar                                               | `accent-color`, `color`, indigo                                                 |
| `$accent-color`, checkboxes and tints                                                   | `accent-color`, indigo                                                          |
| `$row-selected-marker-color`, `$cell-range-border-color`, `$resize-handle-active-color` | own property, `accent-color`, indigo                                            |
| `$row-group-background`                                                                 | `row-group-background`, `header-background`, slate                              |
| `$side-panel-background`, new                                                           | `menu-background`, then `#f4f6fa` light, `#22242c` dark                         |

- An app with a dark header and white labels keeps white sorted labels. The cost: one that sets
  `color` or `header-color` gets no accent in its header, unless it sets `header-sorted-color` too.
- The arrow of a sorted header takes the accent from the text it stands beside. So it also reads on a header
  that the app colours by `headerCellClass`.
- The side panel has no shadow, so on white it would melt into the page: it keeps a tint. It never follows
  `header-background`, as its text is that of the menus.
- The filter bar lies on the page of the app, not on a menu, so its button follows `color`.

**The two exceptions.** CSS cannot make one property answer to another, so the upgrade note names both:

- An app that sets `header-background` alone, to a mid grey, gets slate labels on it: 4.3 on `#c0c0c0`,
  where today it has 9.4. It sets `header-color` and `menu-glyph-color` too.
- An app that sets a pale `accent-color`, meant for its checkboxes, gets sorted labels in it: 1.5 for
  `#fbbf24`. It sets `header-sorted-color` too, or takes a darker accent.

### D4. The frame

The grid gets an edge of 1 px in the colour of the line under its header, with corners of 0.5 rem.
Two new properties: `frame`, written as the CSS `border`, whose fallback is
`0.0625rem solid #{$header-border-color}`, and `frame-radius`. A plain box needs both at 0, as the
corners clip what is in them.

It is a `border`, with `box-sizing: border-box`, so a grid with `height: 100%` still fits its parent.
A grid of a given size has 2 px less inside. A grid in the detail of a row has the frame too: it is a
grid of its own, and inherits both properties.

- It was tried on all the specs. The code that measures the grid mostly allows for a border, as an app could
  always set one; a few places count from the outer box, and are 1 px off at most. 14 tests failed, in
  `pinned-rows.spec.ts`, `wj-grid-focus.spec.ts` and `wj-grid-widths.spec.ts`, which all give sizes to
  the pixel. Each is checked: where only the size of the box is assumed, its host sets
  `--wj-grid-frame: 0`; anything else is a defect to fix.
- `content-box` breaks only 3 tests, but a grid with `height: 100%` would stick out of its parent and
  give the page a scroll bar.
- An `outline` or a shadow takes no room, but is cut off by a parent that hides its overflow, or
  covered by the sticky header.

In a corner the clip takes the tip of the focus ring, of the fill handle and of the bar of a selected
row. The rest of each stays.

### D5. Type, room and corners

The font is still the app's, at its size; header labels keep their weight of 600. The room at the sides
of a cell stays 0.75 rem in every density: `density` changes the height of the rows only, and a width
that changed with it would cut texts that fit before.

| Element                                         | Corners  |                                                 |
| :---------------------------------------------- | :------- | :---------------------------------------------- |
| Frame                                           | 0.5 rem  | new, `frame-radius`                             |
| Menus and the list of options                   | 0.5 rem  | was 0.25 rem, new property `menu-border-radius` |
| Dialogs                                         | 0.75 rem | as today                                        |
| Filter entries of the side panel                | 0.5 rem  | as today                                        |
| Small square buttons, fields, messages of cells | 0.25 rem | as today                                        |
| Round buttons and those with a word             | round    | as today                                        |

Menus are now as white as the rows, so `menu-shadow` becomes wider and softer, with a thin line first:

```scss
0 0 0 0.0625rem light-dark(#0f172a14, #ffffff1f),
0 0.5rem 1.5rem light-dark(#0f172a29, #0009)
```

The list of options reads the same shadow and keeps its border, so that Material keeps its own: the thin line, very pale, only softens that border. An app that sets `menu-shadow` replaces the line too.

### D6. Transitions

The background of small buttons and of sortable headers changes in 120 ms, `ease-out`, only with
`prefers-reduced-motion: no-preference`, and not in forced colours: there the text of a dialog button
changes at once, and could not be read until its background has changed too. For the buttons it is in
the mixin `tint` of `_button.scss`, on the part that shows the background; so the buttons of dialogs
and panels have it as well. The group gap does not use the mixin, and gets the same line.

Menu items and options change at once: the keyboard runs through them faster than a fade. So do rows. The
tint of a row is a custom property that its stuck cells paint too, and that does not fade, so the row
would lag behind its pinned cells. Rows also pass under a still pointer while the grid scrolls.

### D7. Material

`theme/material` sets the new properties to what it shows today: `frame: 0`, `frame-radius: 0`,
`menu-border-radius: var(--mat-sys-corner-extra-small)`. It already sets every other colour of D1 and D2,
but two: group rows, which follow its header as they do today, and `row-context-color`, which becomes
`var(--mat-sys-on-surface-variant)`.

So three things change in it: the colour of context rows, now a role of the theme; the arrow of a header
that is not sorted, a little stronger; and the transitions of D6.

### D8. No other ready looks

The package keeps this look and `theme/material`. Ink and Air are a few properties each, which the guide on
themes can show; every look shipped would be one more to check in light, dark, forced colours and at
every change of a style.

### D9. The examples

In `wj-grid-examples`, `body` takes the text and background of D1 and a padding of 0.5 rem, so the frame
does not touch the edge of the embedded page. `Example.astro` adds that 1 rem to the height of every
frame, so no guide changes. The example `theme` sets an accent that goes with its green, and the two
that repeat the old blue by hand (`cell-templates`, `column-groups`) take the indigo.

## Accessibility

- **Forced colours:** borders become `CanvasText`, the frame too, and the rules that exist stay.
- **No state by colour alone:** the selected row keeps its bar and its checkbox, the sorted header its
  arrow, the marked cells their line.
- **Right to left:** nothing new depends on a side.
- **Print:** the printed table has styles of its own (#291) and does not change.

## Tests

- `look-contrast.spec.ts`, light and dark: the pairs of D1 as the browser paints them, on plain, hovered,
  selected, marked and group rows and in the header, and the worded buttons plain, hovered and pressed.
- `partial-theme.spec.ts`: the accent alone reaches all of D2; each chain of D3, with a dark header, a dark
  body and a dark menu, each with its light text; the side panel with only a dark header; and a sorted
  header and a focused cell that the app colours by a class.
- `frame.spec.ts`: a grid with `height: 100%` fits its parent; both properties at 0 give the whole box
  back; a column drag, the reveal of a cell and the sticky blocks with the frame, in both directions.
- `grid/testing/contrast.ts` drops the alpha of a colour, so a tint of 12 % would read as solid indigo.
  The helper `layered()` of `button-feedback.spec.ts` moves there, and `menu-contrast.spec.ts` uses it.
- `button-feedback` and `option-loading` read colours right after a hover: a helper finishes the
  transitions first.
- Pictures of the examples in light, dark and forced colours, at 360 and 1280 px, looked at before
  the merge; and of the bench app, which loads the Material theme, before and after.
- Rounded corners clip what scrolls. The benchmark in CI cannot see it, as it runs with Material: it is
  run once by hand with and without the frame, and the numbers go in the pull request.

## Documentation

- `start/theme.mdx` opens with the accent and what it needs; the three new properties, and the new text
  of `accent-color`, `border-color`, `menu-shadow`, `menu-background` (the side panel), `header-color`
  and `header-sorted-color` (what they follow).
- `start/stability.md`, "What to change": the accent now also colours the sorted header, the selection
  and the marked cells, so a pale one meant for checkboxes must be checked; `frame` and `frame-radius` at 0
  for an app that draws its own box; the two exceptions of D3; and a grid as high as its rows, to the
  pixel, which loses 2 px and may get a scroll bar. The version is `0.x`, so this is a `feat`; the look was never promised, but the wider accent deserves the note.
- `CODING_STANDARDS.md`: a property is read only in `_tokens.scss`, no longer once.
- The comments of `_tokens.scss`, the README of `core` for D3, and the "neutral" defaults in
  `docs/analysis/10-wj-grid.md`.

## Steps

One pull request, as the frame and the colours would look wrong apart: `_tokens.scss`, `_button.scss`,
`_dialog.scss`, the styles of the grid, the menu, the option list, the side panel, the filter bar and
those of the edges in D1, `theme/material.scss`, the examples, the guides and the specs above.
