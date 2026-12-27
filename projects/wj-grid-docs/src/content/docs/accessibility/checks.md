---
title: What is checked
description: How the accessibility of the grid is checked, what is not checked yet, and what is up to you.
---

The aim is WCAG 2.2, levels A and AA. This page says what stands behind that, and what does not yet.

## On every change

- The keys of each feature are pressed in a real browser, Chromium.
- axe looks for what breaks the rules of WCAG 2.2 A and AA, as far as a program can tell. It looks at a table, groups, a tree, details, cards, the menu, the filters, the list of columns, an editor with an error, and an empty, a loading and a failed grid. Each is checked left to right in light and right to left in dark.
- axe looks at every example of this site too.

## Made for

- **Structure.** The table is a WAI-ARIA `grid`, or a `treegrid` with groups or a tree. It says how many rows and columns it has, also those not drawn.
- **Large text.** Sizes are in `rem`, so columns and rows grow with the text of the browser. Every example of this site was opened in Chromium with text at 200 %, and no cell or button was cut off.
- **Less motion.** Nothing in the grid turns or slides for those who ask their system for less motion.
- **High contrast.** With the forced colours of Windows the grid uses the colours of the system.

## Not checked yet

- **Screen readers.** The grid has roles, names and messages for them, but nobody has tried it with one from start to end.
- **Safari and Firefox**, and a real phone.

## Up to you

- Name the grid: `ariaLabel`, or `ariaLabelledby` with the id of a title. An `aria-label` on `<wj-grid>` does not name it.
- Mark the column that names a row with `rowHeader`.
- Give a `header` to every column, also to one of buttons.
- If you change the [colours](/start/theme/), check their contrast.
- Name the links and buttons of your templates: "Edit Amara Osei" says more than "Edit" on every row.
- Do not say something with colour alone.
