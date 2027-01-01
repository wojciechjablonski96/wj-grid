---
title: What it is
description: What wj-grid does, what it needs, and what has been checked.
---

`wj-grid` is a table for Angular applications with many rows or many things to do on them: sort, filter, group, select, edit, export. It is one component, `<wj-grid>`, and a few that go next to it, such as a paginator.

## Where to go next

- [A first grid](../../start/first-grid/): install it, and show some rows.
- [Columns](../../columns/define/), and [your own content](../../cells/template/) in their cells.
- [Sort](../../rows/sort/) the rows, and [edit](../../editing/edit/) them.
- [Rows of a server](../../data/server/), when there are too many to load.
- [Excel and CSV](../../out/files/) files, to take the rows elsewhere.
- [The keyboard](../../accessibility/keyboard/): every key, and what it does.

## What it needs

- Angular 21 or 22 ([which versions, and until when](../../start/stability/#versions-of-angular)). The grid uses signals and works without zone.js.
- `@angular/core` and `@angular/common`. Its only other dependency is `tslib`, which Angular applications have already.

## How it is made

- **You keep the data.** Rows are plain objects in an array or a signal. The grid never changes them: an edit, a move or a new sort reaches you as an event or in a two-way binding.
- **You say what is on.** A column sorts when it is `sortable` and filters when it is `filterable`. What you do not ask for is not there.
- **You keep the state.** Sort, filters, widths, order and selection are bindings, so you can save them and give them back.

## What has been checked

- With the keyboard, in light and dark, at 200 % text and from 360 px wide, in Chromium.
- In Firefox, and in WebKit, the engine of Safari: the tests on every change, but [the few that only Chromium can run](../../accessibility/checks/#on-every-change), and the examples once, with scripts.
- With axe, for the rules of WCAG 2.2 A and AA that a program can check.
- Not yet: Safari itself, a real phone, and a pass with screen readers. [What is checked](../../accessibility/checks/) says more.

## Browsers

The grid supports the two latest versions of Chrome, Edge, Firefox and Safari. It needs `popover` and `light-dark()`, so it cannot work before Chrome and Edge 123, Firefox 125 and Safari 17.5. These numbers come from the compatibility tables of MDN, read on 29 December 2026, not from a test. The tests run in one recent version of each engine, and no older one has been tried.

In Firefox 125 and 126 the menus of the cells have no Copy. Ctrl+C works.

In Firefox 125 to 127 the check marks and the text of the main button of a dialog are white in the light scheme and black in the dark one, whatever your [accent](../../start/theme/#the-accent).

## New versions

Only a new major version may break your code. [What is stable](../../start/stability/) says what you can rely on, and what to change when you update.
