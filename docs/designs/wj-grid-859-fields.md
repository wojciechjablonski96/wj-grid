# wj-grid #859: fields, checkboxes and dialogs in one look

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, 2026-12-30)
- **Date:** 2026-12-30
- **Issue:** [#859](https://github.com/wojciechjablonski96/wj-grid/issues/859)
- **Amends:** the dashed border of a wrong value (D13) and the height of the filter row and of its controls (D19) in
  [#273](wj-grid-273-filter-interface.md); the border of a field (D1), the corners of fields and of buttons with a word (D5),
  and the non-goal "fields, checkboxes and dialogs" of [#854](wj-grid-854-default-look.md); the set of
  [#856](wj-grid-856-icons.md), which gets the magnifier

Code paths are relative to `projects/wj-grid/src`.

## Overview

The grid has the look of #854 and the icons of #856, but its fields, checkboxes and radio buttons are drawn by the browser.
They differ between Chromium, Firefox and WebKit: the arrow of a select, the shape of a checkbox, the grey of a placeholder,
and in dark WebKit the background too. The fields of the filter row have the strongest border of the grid and weigh more
than its header. In a dialog, "Cancel" and "Apply" look the same.

This design draws the native controls from one style file, makes the filter row lower and lighter, and gives each dialog one
main button. It changes styles, a few lines of templates, and one height in `grid/grid-view.ts`.

## Goals

- A select, a checkbox and a radio button look the same in Chromium, Firefox and WebKit, light and dark.
- The filter row is lighter than the header above it.
- The button that ends a dialog stands out from the others.
- Keyboard, screen readers, form behaviour and the pickers of phones do not change: every control stays the native element.
- The edge of an empty field and of an unchecked box keeps 3:1 with what is around it (#723).
- An application that sets only `--wj-grid-accent-color` gets readable marks and a readable main button, whatever the accent.

## Non-Goals

- A date picker or a list of options of our own. What opens is the browser's.
- The format in an empty date field (`dd/mm/yyyy`) and the icon of its picker. The browser writes the one in the language of
  the user and draws the other, and Firefox lets no style reach the icon. They only become quieter (D3).
- A disabled field of text or a disabled select: the grid never shows one. Checkboxes do have a disabled look (D4).
- The menus. Their items and captions already share one inset, 1 rem.
- What an application puts in a cell or a slot.
- New custom properties.

## Decisions

### D1. One file of styles, `core/styles/_field.scss`, in place of `_select.scss`

It has one mixin for each part of the look: `frame` and `box` are the base, and the others add to them, or to a control that has no
frame of its own.

| Mixin                                           | What it gives                                                       | Who uses it                                                                                                            |
| :---------------------------------------------- | :------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------- |
| `frame($block-size: 2.25rem, $inset: 0.625rem)` | size, border, colours, hover, focus, touch                          | the filter row, the filter dialogs, the search of the values, the quick filter, the sort control, the paginator        |
| `placeholder`, `number`, `date`                 | a quiet placeholder; a number without spinners; a quiet picker icon | the fields that have one: the filter row, the conditions, the search of the values, the editors of the cells           |
| `wrong`                                         | the border of a wrong value                                         | the filter row, the conditions                                                                                         |
| `arrow($inset: 0.625rem)`                       | the arrow of a select, and room for it                              | every `select`, with `frame` or in a cell                                                                              |
| `box($mark: check)`                             | a checkbox, or a radio button with `$mark: dot`                     | the column list, the filter by value, the kind of a filter, the selection of rows and groups, the editor of yes and no |
| `box-off`, `box-wrong`                          | a box that is disabled; one with a wrong value                      | the column list and the selection; the filter by value and the editor of yes and no                                    |

- **Only the states a template has.** Each component gets its own copy of what it includes, and a gzip window does not reach from
  one to the next, so a state no template shows is weight for nothing: `frame` has no placeholder and no wrong value by itself.
- **One class, several types.** The class of a field is on a `select`, an `input` and a `button` alike. A rule for one type is
  written inside the mixin as `&:where(select)` or `&[type='number']`, so no template needs another class and none can forget it.
- **`background-color`, never the shorthand,** in `frame` and in the cell editor: the shorthand would erase the arrow.
- **A finger.** `frame` writes the 3 rem itself, after the size, under `(pointer: coarse)` and with
  `:host-context(.wj-grid-touch)`. That class is on the host of the grid, so it reaches what is inside: the paginator, the sort
  control and the quick filter are siblings and have the media query only, as today. The mixin `action` of the dialogs does the
  same, and the copies of that rule in the components go.

`frame` has the size as a parameter because a rule written after the include would win over the media query. `_dialog.scss`
keeps `control`, which is `field.frame` and what the layout of a dialog needs. `direction.field` stays an include of its own.

### D2. The frame of a field

| What         | Today                                | New                                                                      |
| :----------- | :----------------------------------- | :----------------------------------------------------------------------- |
| Height       | 2.5 rem, 3 for a finger              | 2.25 rem; 2 in the filter row; 3 for a finger everywhere                 |
| Inset, round | 0.5 rem, 0.25 rem                    | 0.625 rem (0.5 in the filter row), 0.375 rem                             |
| Text         | inherited                            | `$color`, the pair of the field's background                             |
| Border       | `light-dark(#6b7488, #8a91a5)`       | `light-dark(#7a849a, #8a91a5)`, by the same property                     |
| Hover        | nothing                              | the border in `$color`, where the main pointer can hover; not when wrong |
| Focus        | a ring outside; inside in the row    | the ring over the border, `outline-offset: -1px`, everywhere             |
| Wrong value  | 2 px of the text's colour, or dashed | 2 px of `--wj-grid-cell-error-color`; with the focus, the ring around it |

- **The text.** A field in the filter row inherits the softer grey of the header, on which a placeholder would have 3.65:1. And an
  application with a dark header and white labels has white text on white fields today. With its own pair a field is the same
  everywhere.
- **The border** has 3.75:1 on white, 3.47 on the header, and 3.08 on a selected row, the least of all light backgrounds. The
  dark one stays at 3.40 there: the room to make it quieter is too little to see.
- **A wrong value** is not told by colour alone: the border is twice as thick, the field is `aria-invalid`, and the message is
  in the dialog or in the tooltip, as today. One look replaces the two, and it is the colour that a wrong cell already has. With
  the focus the ring has `outline-offset: 0`, so ring and border are both whole; the 4 px of padding of a filter cell have room for it.
- **The ring of a date** is on `:focus`: WebKit on Linux never gives `:focus-visible` to a date field, not even by Tab. The
  other browsers show it for a text field on a click too, so nothing looks different.
- **`appearance: none`** on all of them, so no browser adds a background or a shape. A number field is the one exception (D3).

**The filter row gets lower.** Its minimum is the height of the header, 3.0625 rem as every filterable column has a menu, so a
lower field would float in it. It becomes `FILTER_ROW_HEIGHT`, 2.5625 rem: a field of 2, twice 0.25 of padding, and the line
below. The field still fills its cell (#273, D16). It is the same in every density, as it holds a field and no text of the rows,
and a grid shows 8 px more of its rows (15 in `spacious`). `headerBlockHeight` counts it apart from the header rows. For a
finger the row is as high as its fields make it, 3.5625 rem, and the measured height is used, as today. A target of 32 px is
over the 24 of WCAG 2.5.8.

### D3. What the browser draws inside a field

- **Placeholder:** 70 % of `--wj-grid-color`, by `color-mix`, and `opacity: 1`. It has 6.2:1 light and 7.4 dark, and follows
  an application's own text colour. The magnifier of D6 has the same token.
- **Number:** no spinners. The arrow keys still step, and a phone shows its keys for numbers. It takes `appearance: textfield`,
  which is what Firefox listens to, and the two `::-webkit-*-spin-button` are hidden, for WebKit.
- **Date:** the icon of the picker is at 65 % of its strength where the browser lets a style reach it.
- **What filters nothing is quiet.** A placeholder does it for text and numbers. An empty date and a yes/no select on "All" have
  the class `empty` in the filter row, and the colour of a placeholder but for `:focus`: `type()` is `date` or `boolean`,
  `shownText()` is empty, and there is no problem. A filter applies 300 ms after the last change (#273, D13), so a value just
  written may be quiet for that time when the field is left at once.
- **Search:** no cross of the browser in the quick filter, which has our button; the rule stays in its own file. The search of the
  values has no button of ours and keeps the browser's cross, where there is one.
- **Select:** an arrow of our own, made of two `linear-gradient` in `currentcolor`, 0.625 rem wide in all, at `$inset` from the end,
  with `padding-inline-end` of the inset, the arrow and 0.375 rem. A gradient is not loaded, so a policy with `img-src 'self'`
  does not refuse it, which it does for a `data:` image (#856, D1). An icon of the set would need an element around each select.
  From right to left the arrow goes to the left, with `:dir(rtl)`. Too long a text ends with an ellipsis before the arrow
  (tried in the three engines).

### D4. Checkboxes and radio buttons

`box` sets `appearance: none`, `box-sizing: border-box`, 1.125 rem on both sides, `flex: none` and `margin: 0`: without them a
long name beside it would squeeze it. The border and the background are those of a field; a checkbox has corners of 0.25 rem and a
radio button is round. The size is today's, but for the editor of yes and no, which has the browser's and gets the class `box`.

- **Checked, mixed:** filled with `$accent-color`, border too. The check is two borders of a turned `::before`, the mixed sign a
  line, the radio a dot. They have the colour of D5, set on `::before` only, so the ring does not take it. Mixed wins over
  checked, and is for checkboxes only: a radio button with nothing chosen in its group matches `:indeterminate` too.
- **Hover:** the border in the colour of the text, only when it is not checked, mixed, wrong or disabled.
- **Disabled,** by `disabled` or `aria-disabled`: `$disabled-opacity`, checked or not. Today it is the browser's grey or our
  opacity.
- **Wrong** (`aria-invalid`: the filter by value with nothing checked, the editor of yes and no): the border of a wrong field,
  also around a checked one.
- **Focus:** the ring of the grid, outside as on a button. Today most boxes have the browser's, which is another thing in each
  engine. The box in an editor has none, as the line around the cell shows the focus.
- **Print:** `print-color-adjust: exact`, else the fill would not be printed and a white check would be left on white paper.

An accent with less than 3:1 on the background makes a checked box without a clear edge. Its check mark is still there, black
on that pale colour. The browsers' own boxes have the same limit in part, and `start/stability.md` already warns about pale
accents.

### D5. The colour on the accent is computed

The check mark and the text of the main button are on the accent, which the application chooses. They are white where white
reads better and black where black does:

```scss
// White on a dark accent, black on a pale one: at a luminance of 0.179 both have 4.58:1.
color: light-dark(#fff, #1a1b21);

@supports (color: color(from red xyz-d65 x y z)) {
  color: color(
    from $accent-color xyz-d65 clamp(0, (0.179 - y) * 1000000, 0.9505)
      clamp(0, (0.179 - y) * 1000000, 1) clamp(0, (0.179 - y) * 1000000, 1.089) / 1
  );
}
```

`core/styles/_on-accent.scss` has it as a mixin, `color`, because a value alone cannot carry its fallback: a declaration with
`var()` fails too late for the one before it to be used. A second mixin, `background($amount)`, mixes into the accent that much of
the colour opposite to its text, for the hover of D6. The opposite is the same formula with `y - 0.179`, and its fallback the same
pair the other way round.

`y` is the relative luminance that WCAG uses, so the choice is exact for every opaque accent: tried with 22,000 colours in the
three engines, none has less than 4.5:1. With indigo it is white (7.9:1), with the pale indigo of the dark scheme black.
Material's primary works too, with no property for its "on primary". `/ 1` keeps the text opaque on a see-through accent, whose
contrast depends on what is behind it.

Relative colours need Chrome 119, Safari 16.4 and Firefox 128. The grid supports the two latest versions of each and says that
it cannot work before Firefox 125. For 125 to 127 the fallback is right for the default accent.

### D6. The dialogs

- **The main button.** A mixin `main` next to `action`: the background is the accent, the text the colour of D5. "Apply" in the two
  filter dialogs and "Done" in the column chooser have it, by the class `main`. "Cancel", "Reset" and "Remove filter" stay as
  they are, with no background.
- **It owns its background in every state,** by selector and not by order, as `button` paints a see-through tint on hover, focus and
  press. At rest and with the focus it is the accent; under the mouse the accent with 14 % of the opposite of its text, 24 %
  while pressed. So contrast grows and never falls. `--wj-grid-button-hover-background` does not apply to it. A pure black or
  white accent has nothing to mix and shows no hover, which is accepted.
- **Its ring** is `$menu-focus-ring-color`: `currentcolor`, the ring of the others, would be white on a white dialog.
- **In forced colours** it has the system's `ButtonText` as background and `ButtonFace` as text, with `forced-color-adjust: none`
  at rest too, else the browser paints Canvas behind the text. Hover and focus are those of the others.
- **Buttons with a word** (`action`): 2.25 rem high as a field, corners of 0.375 rem in place of the pill, an inset of 0.75 rem, 1 in
  the row of a dialog's end, which `actions` sets. The side panel and the bar of the combined filter have them too. The other
  buttons with a word take the same corners, so the grid has one shape: "Load more" of the paginator, the strip and the gap of a
  group that load, and the search of the options. Their height does not change.
- **Round buttons** with an icon stay 2.5 rem, but for the two in line with a field: the one that removes a condition and the one
  that clears the quick filter are 2.25 rem, so they are centred on it and the quick filter does not grow when its button appears.
- **Space.** The title is 1.25 em at weight 600 in place of 1.5 em at 400, with 1.25 rem above and 0.75 below. The row of buttons has
  0.875 rem above and below, and keeps its line of 20 % of the text: `$border-color` has 1.09:1 on a dark dialog. The inset of
  title, body and buttons is one mixin, `inset`: 1.5 rem, and 1 rem on a screen under 40 em, which only one of the three dialogs
  does today. The list of the chooser has 0.5 rem less in both cases, which is the padding of its rows.

`theme/material.scss` gives the dialogs the corners of Material, and still does: that is their frame.

### D7. The magnifier

`search` joins `ICON_PATHS`: `M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM10.75 10.75 14 14`. It is at the start of the quick filter and
of the search of the values.

- A `span` with `position: relative` holds the field and the icon. In the quick filter it takes over `flex: 1 1 10rem` and
  `max-inline-size: 20rem` from the input, which fills it.
- The icon is 1 rem, 0.625 rem from the start and centred, and the field has a start padding of 2 rem. It has the colour of a
  placeholder, `CanvasText` in forced colours, and is `aria-hidden` as every icon of the set.
- `pointer-events: none` lets a click reach the field. It is not mirrored.

The fields of the filter row have none: the row is a line of them, and their placeholder says what they do.

### D8. Forced colours

`appearance: auto` comes back for selects, checkboxes and radio buttons, and our marks go: `::before` has `content: none`, and a
select loses the room for the arrow. In that mode browsers drop gradients, and the system's own controls are the ones that the
user has chosen.

- Fields keep the border the system gives them. A wrong one is `dashed` in `CanvasText`, as the error colour is not painted.
- The placeholder, and what is `empty`, is `GrayText`. The ring is `Highlight`.
- A `disabled` box has `opacity: 1`, as the system greys it already. One with only `aria-disabled` keeps our opacity, its one sign.

## Files

| File                                                                                      | Change                                                                                  |
| :---------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------- |
| `core/styles/_field.scss`, new; `core/styles/_select.scss`, removed                       | D1 to D4, D8                                                                            |
| `core/styles/_on-accent.scss`, new                                                        | D5                                                                                      |
| `core/styles/_tokens.scss`                                                                | the default of `$field-border-color`; the corners of a field                            |
| `core/styles/_dialog.scss`                                                                | `control`, `title`, `actions`, `action`, `inset`, `main` (D6)                           |
| `core/logic/icon-paths.ts`                                                                | `search`                                                                                |
| `core/column-list/`, `grid/wj-grid-selection.scss`                                        | `box`                                                                                   |
| `grid/grid-view.ts`, `grid/wj-grid.ts`, `grid/wj-grid.html`                               | the height of the filter row (D2)                                                       |
| `features/filtering/` (cell, condition fields, group, values, dialogs, bar, quick filter) | `frame`, `arrow`, `box`, `main`, the class `empty`, the magnifier                       |
| `features/editing/` (cell editor, option search)                                          | `date`, `arrow`, `box`; the corners of the button                                       |
| `features/pagination/`, `features/sorting/wj-grid-sort-control.scss`                      | `frame`, `arrow`; the corners of the buttons                                            |
| `features/row-grouping/wj-grid-group-gap.scss`                                            | the corners of the button                                                               |
| `features/column-chooser/`, `features/side-panel/`                                        | `main`; `action`                                                                        |
| `core/README.md`, `docs/designs/README.md`                                                | the new files; what this amends                                                         |
| `projects/wj-grid-docs`: `start/theme.mdx`, `start/stability.md`, `start/introduction.md` | what follows the accent and the error colour; what changes in 1.0.0; Firefox 125 to 127 |

No new page and no new live example: nothing is new to use, and every example shows the new look. The public API does not
change.

## Tests

All run in Chromium, and in Firefox and WebKit in CI, unless said otherwise. The text of a select, a gradient and a
pseudo-element have no box in the DOM: they are read from the computed style.

1. **Contrast,** light and dark, in `grid/field-contrast.spec.ts`, with see-through colours laid over their background: the edge of
   each field against its own background and against what is around it (page, header, dialog); the edge of an unchecked box on
   a plain, a striped, a hovered and a selected row; the marks on the fill; placeholder, empty date and "All" in the filter row
   itself, 4.5; the text of a select; the main button at rest, hovered, focused and pressed, 4.5, and its ring on the dialog, 3.
2. **Any accent:** white, black, yellow, mid grey (`#777`), `#008833` and Material's `#6750a4` as `--wj-grid-accent-color` give 4.5
   or more to the text of the main button and to the check mark.
3. **One look:** in the grid and its parts, opened one by one, every `select`, checkbox and radio button found has
   `appearance: none`, so a new control that forgets the mixin is found where its part is shown.
4. **Sizes:** fields 36 px; the filter row 41 px with fields of 32 that fill it, in each density; 48 px inside the grid with the
   touch class; the box 18 px, beside a long name too. The rule for `(pointer: coarse)` is read from the style sheets.
   `grid/grid-view.spec.ts`: the header block is the header rows and the filter row, each with its height.
5. **The arrow** is at the right, and at the left from right to left, with the padding on its side.
6. **A wrong value** has the thick border in the error colour, in the row and in a dialog, hovered too; with the focus the ring is
   around it; the row keeps its height.
7. **What filters nothing** is quiet in the filter row, and is not with the focus, with a wrong value or with a filter.
8. **Hover and disabled:** a field and an unchecked box have a stronger border under the mouse; a checked, a wrong and a disabled box
   do not change. `disabled` and `aria-disabled` have the same opacity.
9. **The dialogs:** each has one `button.main`, and it is the one that ends it.
10. **Forced colours** (Chromium, `dialog-forced-colors.spec.ts` for the button): the controls have `appearance: auto` and no mark of
    ours; the placeholder is quiet; the text of the main button has 4.5 on its background, at rest too.
11. **The magnifier:** a click of the mouse on the one of the search of the values puts the focus in the field; the names of the
    fields do not change.
12. **Number fields** have `appearance: textfield`.

Specs that change with it: `partial-theme.spec.ts` reads the `accentColor` of a box, and will read the background of a checked
one; `button-feedback.spec.ts` asks that a hovered "Done" has a background, and will ask that it differs from rest;
`accessibility.spec.ts` gets an entry in `ACCEPTED`, as axe leaves open the contrast of a text over a gradient, which test 1
measures.

Before the merge, looked at one by one: the same pages in the three browsers, light, dark, right to left, with a touch screen, on
paper and with Material's theme; the fallback of D5, with its `@supports` rules taken out, as no engine of CI needs it. The
weight: 4 kB more in an app, compressed with gzip, on 192 (2 %). This design asked for 1.5 at most, without counting that each
component has its own copy of the styles; what is left after the split in D1 is the look itself. The benchmark in CI is no worse, as
every row with a selection has a box.

**Not checked:** a date field on an iPhone, for want of one. With `appearance: none` an empty one may lose its width or centre its
text. It has a fixed height and a width of its own, so at worst its text moves.

## Rejected

- **Components for the fields.** They would have to give back what the native ones do, for people who use a keyboard, a screen
  reader or a phone.
- **`accent-color` only.** It leaves the shape, the size of the mark and its colour to each browser, which is the problem.
- **A property for the colour on the accent.** One more thing to keep in step with the accent, when it can be computed. It can still
  be added, and would then win over the computed one.
- **Keeping the height of the filter row,** with fields of 40 px. Only styles, but the row would stay as heavy as the header.
- **No border in the filter row until the pointer is on it.** Lighter still, but an empty field would not be seen, and a touch
  screen has no pointer to show it.
- **Marks as `mask-image` with a `data:` address.** Refused by a strict policy (#856, D1).
- **An icon of ours over the browser's in a date field.** Firefox does not let us hide its own.
