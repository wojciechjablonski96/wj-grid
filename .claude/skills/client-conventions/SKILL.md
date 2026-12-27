---
name: client-conventions
description: >
  Use when creating, moving or restyling anything in this Angular workspace: file layout per
  component, one class per file, file and class names, CSS units. Project rules on top of the
  Angular style guide and the `angular-developer` skill; enforced by `npm run lint` (ESLint and
  Stylelint).
---

# Client conventions

The [Angular style guide](https://angular.dev/style-guide) and the `angular-developer` skill
apply. This page lists only what this workspace decides on top of them. The library adds its own
rules, with size and complexity limits: `projects/wj-grid/CODING_STANDARDS.md`.

## Files

- **One component, four files**, kebab-case, same base name: `name.ts`, `name.html`, `name.scss`,
  `name.spec.ts`. No inline `template:` or `styles:`, however small. A component without styles
  has no `.scss` and no `styleUrl`.
- **One class per file.** Small non-exported helpers (types, pure functions) may stay next to the
  class that uses them. Specs are exempt: test hosts and stubs live in the spec that uses them.
- **Names without Angular type suffixes** (no `.service`, `.component`, `Service`, `Component`):
  the name says what the thing does.

## Styles

- **Units:** `rem` for spacing, sizes and widths (1 rem = 16 px, so `8px` is `0.5rem`); `em` in
  media queries, so layouts follow the user's font size (WCAG 1.4.4); `px` only for `border*`,
  `outline*` and `box-shadow`.
- Media queries use range syntax: `width >= …`, `width < …`.
- Sizes bound from code use `rem` too, e.g. `[style.--size.rem]`.

## Enforcement

`npm run lint` runs ESLint and Stylelint, and CI runs it on every PR. A pre-commit hook (husky,
`.husky/pre-commit`) checks the staged files (`lint-staged.config.js`). It never rewrites them: fix
with `npm run format` or `npx eslint --fix`.
