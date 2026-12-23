# wj-grid #307: column presets instead of column defaults and types

- **Author:** Wojciech Jablonski
- **Status:** Implemented
- **Date:** 2026-11-19

---

## Overview

Issue [#307](https://github.com/wojciechjablonski96/rota/issues/307) asks the grid package
(`@wojciechjablonski/grid`, in `client/projects/wj-grid`) for grid-wide column defaults and
named, reusable column types. This design resolves #307 **without adding any API to the grid**.
A `WjGridColumn<T>` is plain data, so an app reuses settings by spreading a shared partial column
(a _column preset_) into each column, and applies grid-wide defaults by mapping its typed column
list once. The grid's part is to document this recipe in the TSDoc of `WjGridColumn`, prove in a
spec that it type-checks, show it on `/dev/patterns` (the dev-only page of the Rota app where UI
patterns are tried by hand), and record in the roadmap which APIs are deferred and what would
bring them back.

## The Problem

Columns repeat settings. Several number columns in one grid each say `sortable: true`,
`resizable: true`, `type: 'number'`, the same `format` and a similar width. Across grids, an amount
column is configured the same way every time. #307 proposed two grid features to remove that
repetition: a `columnDefaults` input merged under every column, and a registry of named column
types (`'money'`), with the precedence column > its types > grid defaults > built-in defaults of
its `type`.

Both features are public API in a package that will be extracted as open source
([#298](https://github.com/wojciechjablonski96/rota/issues/298)). Once extracted, removing or
reshaping them is a breaking change. No Rota screen uses the grid yet: adoption is Phase 10
([#295](https://github.com/wojciechjablonski96/rota/issues/295),
[#296](https://github.com/wojciechjablonski96/rota/issues/296)), so there is no real case that
needs more than a plain object spread. Rota's columns are written in TypeScript, not loaded as
JSON, and a `WjGridColumn<T>` holds functions and templates (`value`, `format`, `cell`,
`compare`), so it cannot be pure JSON in any case. Adding the API later is non-breaking only if
two things are decided now: the naming, and which column object callbacks receive. So the
problem #307 has to solve now is narrower:

- document a way of writing columns without repetition, with the rules that make it safe;
- avoid naming or behaviour choices today that would make the deferred API breaking later.

The second point has a cost today. `type` already means the closed union
`WjGridColumnType = 'text' | 'number' | 'date' | 'boolean'`. Calling an app's money object a
"column type" invites `type: 'money'`, and widening the exported union later breaks consumers'
exhaustive `switch` statements. Likewise, callbacks today receive the exact object passed in the
`columns` input (`WjGridCellContext.column`, the column argument of `cellClass`); a future
grid-side merge could not keep that object identity.

## Goals

- An app can avoid repeating column options using only the current `WjGridColumn<T>` type, and
  the recipe for doing so is in the TSDoc of `WjGridColumn`.
- A spec proves that the recipe type-checks, with `@ts-expect-error` cases for what it must
  reject.
- The TSDoc states how the spreads combine, which keys are safe as grid-wide defaults, and that
  callbacks receive the effective column without a guarantee of object identity.
- Terminology is fixed: the app's reusable partial columns are _column presets_; "type" stays
  `WjGridColumnType`; a future named-preset registry would use a separate key.
- The roadmap ([`docs/analysis/10-wj-grid.md`](../analysis/10-wj-grid.md)) records the
  decision, the deferred APIs and their triggers, and Phase 2 no longer lists #307 as open work.

## Non-Goals

- A `columnDefaults` input on `WjGrid`.
- App-wide defaults through dependency injection (`provideWjGrid(...)`).
- A registry of named column types or presets.
- New values in `WjGridColumnType`.
- Serialized (JSON) column definitions.
- Deep merging of column settings.
- Any exported helper (`defineColumnPreset`, `mergeColumns`) or preset type alias.

## Critical User Journeys (CUJs)

### CUJ 1: Reuse a money preset across columns

- **Given**: an app with two grids that each show amounts.
- **When**: the developer declares one `MONEY` preset (`type: 'number'`, a currency `format`,
  `width`) checked with `satisfies`, and spreads it into each amount column next to that
  column's own `id`, `header` and `field`.
- **Then**: every amount column aligns to the end, sorts numerically and shows the currency
  format; overriding one key in a column (`width: 6`) changes only that column; putting `id`
  in the preset is a compile error.

### CUJ 2: Grid-wide defaults

- **Given**: a grid where every column should be sortable and resizable.
- **When**: the developer types the column list as `readonly WjGridColumn<Row>[]` and maps it
  once as `{ ...GRID_DEFAULTS, ...column }`, in a constant or a `computed()`.
- **Then**: every column is sortable and resizable unless it says otherwise, number columns keep
  their end alignment (the defaults set no `align`), and the columns are not re-resolved on
  every change detection.

### CUJ 3: Learn the recipe from the editor

- **Given**: a developer typing a `WjGridColumn` in their editor.
- **When**: they hover the type.
- **Then**: the TSDoc shows the three forms of the recipe and the rules of the Technical Plan.

## Technical Plan (Architecture)

Nothing changes in the grid's runtime: no new input, export, provider or type. The work is a
contract (TSDoc on `WjGridColumn` and on the `cellClass` input, two lines in the `src` README), a
proof (a spec), a demonstration (`/dev/patterns`) and a roadmap record.

```text
 app code                                    @wojciechjablonski/grid (unchanged)
 ─────────────────────────────────────────   ──────────────────────────────────────────
 const GRID_DEFAULTS = {sortable: true}       columns input
   satisfies ColumnPreset;          ──┐       (readonly WjGridColumn<T>[])
 const SECONDARY = {hideable: true}   │              │
   satisfies ColumnPreset;            │              ▼
                                      ├─►    resolveColumn(column, locale, texts)
 const declared:                      │        fills what the column leaves unset
   readonly WjGridColumn<Row>[] = [   │        with the built-in defaults of `type`
   {...SECONDARY, id, header, field}, │        (align, format, minWidth, flex) via `??`
 ];                                   │
 declared.map(c => ({...GRID_DEFAULTS, ...c}))
   (built once: a constant or a computed())
```

### The recipe

A _column preset_ is an app-side object typed with an app-side alias:

```ts
type ColumnPreset<T = unknown> = Omit<
  Partial<WjGridColumn<T>>,
  "id" | "header" | "field"
>;
```

The alias is written in the app (and in the TSDoc and the spec), never exported by the package.
`Omit` makes a shared `id`, `header` or `field` a compile error. `satisfies ColumnPreset` keeps the
literal types, so `type: 'number'` stays `'number'` instead of widening to `string`.

Three forms are documented:

1. **Preset spread** for a reusable kind of column: `{ ...MONEY, id, header, field }`. The
   column's own keys come after the spread, so they win.
2. **Grid-wide defaults** as one `map` over a **typed** list:
   `const declared: readonly WjGridColumn<Row>[] = [...]; declared.map((c) => ({ ...GRID_DEFAULTS, ...c }))`.
   The list must be typed before the `map`: an array literal that is the receiver of `.map` gets
   no contextual type, so `field` and an inline `type` widen to `string` and the result does not
   fit `WjGridColumn<Row>` (TS2322). The list is built once (a constant, or a `computed()` when
   the columns depend on signals such as the language), never in a template or getter, because
   each new array re-resolves every column, including its `Intl` formatters.
3. **Presets that need the row type** (a `cell` template, or a `value` / `compare` that reads the
   row) are generic factories returning `ColumnPreset<T>`:
   `function actions<T>(cell: TemplateRef<WjGridCellContext<T>>): ColumnPreset<T>`. A preset
   typed on `unknown` rows cannot carry a `cell`, because
   `TemplateRef<WjGridCellContext<unknown>>` is not assignable to
   `TemplateRef<WjGridCellContext<Row>>`; the spec holds this as a `@ts-expect-error` case.
   Functions that take `unknown` (`format`, a `compare` that only reads the values) fit any row
   type, so they can stay in plain presets.

A JSON column definition with preset names is the app's job: it looks the name up in its own
`Record<string, ColumnPreset>` before the columns reach the grid. The TSDoc says this in one
sentence, with no code.

### Rules the TSDoc states

These describe what the spreads produce today. They are not promises about future APIs, except
that a future `columnDefaults` input should keep the same order unless a new decision says
otherwise.

- **Order.** `{ ...GRID_DEFAULTS, ...preset, ...column }`, then `resolveColumn` fills what is
  still unset with the built-in defaults of `type`. So: built-in defaults of `type` < grid-wide
  defaults < presets < the column's own keys. With two presets, the later one wins key by key;
  merging is shallow. A grid-wide `align` or `format` therefore also applies to number and date
  columns: put such keys in a preset, not in the defaults.
- **Dropping an inherited key.** A key set to `undefined` counts as set: it hides the inherited
  value, and `resolveColumn` then applies the built-in default (`??`). The form that compiles
  under every flag is a copy without the key: `const { width, ...flexible } = MONEY`. Writing
  `width: undefined` does the same, but compiles only without `exactOptionalPropertyTypes`, which
  the client's `tsconfig.json` leaves off; the field types stay as they are.
- **Which keys are safe as grid-wide defaults.** Keys that mean the same on every column are
  safe: the switches `sortable`, `resizable`, `hideable`, and the sizing keys `flex`, `minWidth`,
  `maxWidth` (the last two also bound the resize of fixed columns). Keys that depend on a
  column's data or `type` are not: `field`, `value`, `format`, `compare`, `align`, `width`,
  `rowHeader`, `hideBelow`, `visible`. Two caveats: a grid-wide `sortable: true` also reaches
  columns with no `field` or `value` (an actions column), which then offer a sort that does
  nothing, so those columns set `sortable: false`; and `hideable` has no effect on the
  always-shown column (the first `rowHeader` column, else the first declared column), which the
  user can never hide.
- **The column callbacks receive.** `WjGridCellContext.column` and the `cellClass` column
  argument are the effective column; identity with the declared column is not guaranteed. Today
  they are the exact object passed in the `columns` input; the contract only stops promising it,
  so a later grid-side merge stays non-breaking.
- **Terminology.** "Type" means `WjGridColumnType` only, which stays closed. A future
  named-preset registry uses a separate key (for example `preset`), never `type`.

### The proof

`client/projects/wj-grid/src/column-presets.spec.ts` holds the recipe as the TSDoc shows it, with
the same names. `ng test wj-grid` builds specs with the Angular compiler and fails on a type
error, so its compile cases are real checks. The cases:

- compile: the alias; a preset spread into two typed columns; the grid-wide `map` over a typed
  list; a generic factory with a `cell`; a copy without `width` by rest destructuring;
- `@ts-expect-error`: a preset with `id`; a factory returning `id`; a column built from an
  unannotated preset whose `type` widened to `string`; a column without `id`; an untyped list
  mapped with the defaults; a `cell` typed on `unknown` rows in a `Row` column;
- runtime: one precedence test through `resolveColumn` with exact expected values.

The spec compiles under the client's flags (`strict` and `exactOptionalPropertyTypes` off). The
only part of the recipe that depends on those flags is `width: undefined`, and the TSDoc gives
the rest-destructuring form for stricter consumers. A second, strict compilation is not added
(see Alternatives).

### The demonstration

The main grid of `/dev/patterns` (`gridColumns` in `patterns.ts`) is rewritten to use the recipe,
with **no change in behaviour**: every column keeps exactly the settings it has today.

- `GRID_DEFAULTS = { sortable: true } satisfies ColumnPreset`, applied with the `map` inside the
  existing `computed()`, over a list typed `readonly WjGridColumn<GridSample>[]`. Five of the
  seven columns sort today; `notes` and `actions` gain an explicit `sortable: false`.
- One preset, `SECONDARY = { hideable: true } satisfies ColumnPreset`, spread into `category`
  and `notes`, the two columns the user can hide.
- The second grid (`formatColumns`) keeps its code. It applies the same mechanism to a derived
  list: it resets the copied columns' own `hideBelow` with `undefined`, which compiles under the
  client's flags. A comment says so.

The demo stays this size: the spec is the full example. The manual checks of #258–#265 (the
grid's accessibility, layout, sorting, resizing, column chooser and header menu issues) run on
this grid, and no spec covers the page (only `grid-measure.spec.ts`, for the performance
harness), so its behaviour must not change. That is checked by hand (Verification Plan).

### Roadmap and contract records

- `docs/analysis/10-wj-grid.md`: a new entry under "Decisions to take", "Column defaults and
  types (taken, #307: no API)". The Phase 2 line for #307 points to it, and four roadmap bullets
  get a "revisit #307" note (Detailed Implementation Plan, item 6).
- `client/projects/wj-grid/src/README.md` (the EGM contract README of `src`: its interface,
  invariants and side effects): one invariant on the effective column, and one line that column
  presets are an app pattern documented on `WjGridColumn`, not package API.

## Alternatives Considered

### A `columnDefaults` input on the grid

`<wj-grid [columnDefaults]="{ sortable: true }">`, merged by the grid under each column.

- **Pros:** what users of other grids look for first; the column list needs no `map`.
- **Cons:** public API that #298 freezes; forces a choice about which object callbacks receive
  (the raw column misses the defaults, a merged copy breaks `===` with the app's objects).
- **Decision:** deferred. The typed `map` does the same in one line, and no Rota screen uses the
  grid yet.

### A DI provider for app-wide defaults

`provideWjGridColumnDefaults({ ... })`, read by every grid.

- **Pros:** one place for app-wide settings, like `WjGridIntl` for texts.
- **Cons:** hidden input: a grid's behaviour depends on where it sits in the injector tree; harder
  to read and to test than a constant the app imports.
- **Decision:** deferred. An app-side constant covers it.

### A registry of named column types

`registerColumnType('money', { ... })` and `{ preset: 'money' }` in the column.

- **Pros:** column definitions can be serialized by name; other grids work this way.
- **Cons:** a `WjGridColumn<T>` holds functions and templates, so it is not JSON anyway; a global
  string namespace loses type checking of the preset's keys; the app can look names up in its own
  `Record<string, ColumnPreset>` before the grid sees the columns.
- **Decision:** deferred. If it comes, it uses a separate key, never `type`.

### An exported merge helper or preset type alias

`defineColumnPreset<T>()` or an exported `WjGridColumnPreset` type.

- **Pros:** saves writing the `Omit<Partial<…>>` alias; a name to search for in the docs.
- **Cons:** public API with no proven need; the spec shows the bare alias works.
- **Decision:** rejected for now. The alias lives in the app.

### Adding `'money'` and similar values to `WjGridColumnType`

- **Pros:** "money" reads like a type; one key for everything.
- **Cons:** widening an exported union breaks consumers' exhaustive `switch` statements; a type
  then means two things (data kind and app preset).
- **Decision:** rejected. `WjGridColumnType` stays closed.

### A separate ADR

- **Pros:** the decision is findable among the project's decisions.
- **Cons:** [ADR-0007](../analysis/adr/0007-wj-ui-library.md) already covers the grid library, and
  the roadmap keeps the grid's decisions.
- **Decision:** rejected. The record is an entry in `docs/analysis/10-wj-grid.md`.

### The recipe in `src/README.md` or a separate consumer README

- **Pros:** room for longer examples than a TSDoc block.
- **Cons:** `src/README.md` is the internal EGM contract and consumers do not read it. The
  package README (`client/projects/wj-grid/README.md`) is both the EGM contract and the npm page,
  so a recipe there mixes two roles. A separate consumer README is a second document to keep in
  sync before the package is extracted.
- **Decision:** rejected. The recipe goes in the TSDoc of `WjGridColumn`, which consumers see in
  their editor; `src/README.md` only points to it.

### A second, strict compilation of the preset spec

A `tsconfig` with `strict` and `exactOptionalPropertyTypes` for the spec, run by `tsc --noEmit`
from `npm run lint`.

- **Pros:** catches a recipe that only works because the client is not strict, which matters to
  consumers who are.
- **Cons:** one more config and script for one file; `ng test wj-grid` already type-checks the
  spec; the one flag-dependent form (`width: undefined`) is documented with its strict-safe
  alternative.
- **Decision:** rejected.

### A new small grid on `/dev/patterns` for presets only

- **Pros:** isolated and clean.
- **Cons:** one more grid on a long page, and not the grid new screens copy.
- **Decision:** rejected. The main grid is rewritten, with no change in behaviour.

### Extending the second grid (`formatColumns`)

- **Pros:** no new grid.
- **Cons:** that grid shows formats and language; presets would give it two purposes.
- **Decision:** rejected, for the same reason.

## Non-Functional Requirements

- **Compatibility:** no change to the package's exports or runtime; nothing for consumers to
  migrate.
- **Performance:** the grid-wide `map` creates new column objects; built once (a constant or a
  `computed()`), it costs one resolve per column like today. Built in a template or getter, it
  re-resolves every column, including its `Intl` formatters, on each change detection. The
  TSDoc says so.
- **Security & Privacy:** none.
- **Rollout & Rollback:** documentation, one spec and a dev-only page; reverting the commit is
  the rollback.

## Risks & Mitigations

- **The TSDoc and the spec drift apart.** The spec copies the TSDoc examples with the same
  names, and its header comment says to keep them in sync; review catches the rest.
- **An unsafe key is used as a grid-wide default** (for example `align`, which then also
  applies to number columns). The TSDoc states the principle and names the unsafe keys.
- **The `map` is rebuilt in a getter or template**, re-resolving every column on each change
  detection. The TSDoc says to build it once.
- **A caller relies on object identity** with its declared column in a callback. The TSDoc and
  the `src` README invariant say identity is not guaranteed.

## Resolved Questions

- **Does the spec really type-check?** Yes: `ng test wj-grid` fails on a type error in a spec,
  and the Verification Plan includes a mutation check that proves it for this spec.
- **Can a plain preset carry a `cell`?** No: a template typed on `unknown` rows does not fit a
  column of a concrete row type. Presets that need the row type are generic factories; the spec
  holds the failing case.

## Future Improvements

These are the deferrals and the triggers that bring each one back. The roadmap entry links here
instead of repeating them.

- **`columnDefaults` input:** when a capability needs the grid itself to know a column's
  defaults (for example `WjGridState` or the column chooser must reset a column to them), or at
  the API review of Phase 10 if adoption shows the typed `map` is awkward.
- **App-wide defaults through DI:** when defaults must change app-wide at runtime.
- **Named-preset registry (separate key, never `type`):** when filters
  ([#272](https://github.com/wojciechjablonski96/rota/issues/272)) or editors
  ([#279](https://github.com/wojciechjablonski96/rota/issues/279)) need the grid to find a filter
  or editor by name, when `WjGridState`
  ([#266](https://github.com/wojciechjablonski96/rota/issues/266)) must store a preset by name,
  or on an outside request after #298.
- **Exported `ColumnPreset` alias:** if the TSDoc recipe is copied wrong in practice.

## Additional Resources

- [#307](https://github.com/wojciechjablonski96/rota/issues/307): the issue this design resolves.
- [`docs/analysis/10-wj-grid.md`](../analysis/10-wj-grid.md): roadmap and grid decisions.
- [ADR-0007](../analysis/adr/0007-wj-ui-library.md): the generic UI library and the grid package.
- [`wj-grid-column.ts`](../../client/projects/wj-grid/src/core/model/wj-grid-column.ts) and
  [`resolve-column.ts`](../../client/projects/wj-grid/src/core/logic/resolve-column.ts): the column type
  and its built-in defaults.
- Related designs: [`wj-grid-259-phone-layout.md`](wj-grid-259-phone-layout.md) (`hideBelow`),
  [`wj-grid-262-column-reorder.md`](wj-grid-262-column-reorder.md) (`hideable`, always-shown
  column).

---

## Detailed Implementation Plan

Before any change under `client/`, load the `angular-developer` and `client-conventions` skills
(`client/.claude/skills/`). Steps run in the order of the target files below; each ends with the
checkpoint given.

### Target Files to Create/Modify

#### 1. `client/projects/wj-grid/src/core/model/wj-grid-column.ts` (Modify)

- **Type / Scope**: TypeScript module, public type of the package (TSDoc only).
- **Proposed Changes**: Append a "Reusing column settings" part to the TSDoc of
  `WjGridColumn<T>`, after its current second paragraph, and one sentence to the TSDoc of
  `WjGridCellContext.column`. No change to any field or type. The text:

  ````ts
  /**
   * A column of the grid. Plain data: the app builds the list and hands it to the grid.
   *
   * (current second paragraph, unchanged)
   *
   * Reusing column settings. The grid has no column defaults or named column types: a column
   * is plain data, so the app reuses settings with object spread. Type a shared partial column
   * (a column preset) with an app-side alias, and check each preset with `satisfies`, which
   * keeps `type: 'number'` from widening to `string`:
   * `type ColumnPreset<T = unknown> = Omit<Partial<WjGridColumn<T>>, 'id' | 'header' | 'field'>;`
   *
   * @example A preset spread into each column; the column's own keys come after it, so they win.
   * ```ts
   * const MONEY = {
   *   type: 'number',
   *   format: (value) => (typeof value === 'number' ? value.toFixed(2) : ''),
   *   width: 8,
   * } satisfies ColumnPreset;
   * const columns: readonly WjGridColumn<Order>[] = [
   *   { ...MONEY, id: 'total', header: 'Total', field: 'total' },
   *   { ...MONEY, id: 'tax', header: 'Tax', field: 'tax', width: 6 },
   * ];
   * ```
   *
   * @example Grid-wide defaults: type the list, then map it once, in a constant or a
   * `computed()`. An untyped array literal before `.map` widens `field` and `type` to `string`.
   * Never map in a template or getter: each new array re-resolves every column, including its
   * `Intl` formatters.
   * ```ts
   * const GRID_DEFAULTS = { sortable: true, resizable: true } satisfies ColumnPreset;
   * const declared: readonly WjGridColumn<Order>[] = [ ... ];
   * const columns = declared.map((c) => ({ ...GRID_DEFAULTS, ...c }));
   * ```
   *
   * @example A preset that needs the row type (a `cell` template, or a `value` or `compare`
   * that reads the row) is a generic function: a template typed on `unknown` rows does not fit
   * a column of `Order`.
   * ```ts
   * function actions<T>(cell: TemplateRef<WjGridCellContext<T>>): ColumnPreset<T> {
   *   return { cell, width: 12, sortable: false };
   * }
   * ```
   *
   * How the spreads combine:
   * - `{ ...GRID_DEFAULTS, ...preset, ...column }`: later spreads win key by key, and the merge
   *   is shallow; the grid then fills what is still unset with the defaults of `type`. So a
   *   grid-wide `align` or `format` also applies to number and date columns: put such keys in
   *   a preset.
   * - A key set to `undefined` counts as set: it hides the inherited value, and the grid
   *   applies its own default. To drop an inherited key, copy without it:
   *   `const { width, ...flexible } = MONEY`. (`width: undefined` does the same, but does not
   *   compile under `exactOptionalPropertyTypes`.)
   * - Safe as grid-wide defaults: keys that mean the same on every column (`sortable`,
   *   `resizable`, `hideable`, `flex`, `minWidth`, `maxWidth`). Not safe: keys that depend on
   *   a column's data or `type` (`field`, `value`, `format`, `compare`, `align`, `width`,
   *   `rowHeader`, `hideBelow`, `visible`). A grid-wide `sortable: true` also reaches columns
   *   with no `field` or `value`: turn it off there. `hideable` has no effect on the
   *   always-shown column.
   * - "Type" means `WjGridColumnType` only. Column definitions stored as JSON name their
   *   presets; the app looks the names up in its own `Record<string, ColumnPreset>` before the
   *   columns reach the grid.
   * - `WjGridCellContext.column` and the `cellClass` column argument are the effective column;
   *   identity with the declared column is not guaranteed.
   */
  ````

  On `WjGridCellContext.column`: `/** The column the cell belongs to: the effective column;
identity with the declared column is not guaranteed. */`. No link to `/dev/patterns`: the
  package never refers to the app.

- **Checkpoint**: `cd client && npx ng build wj-grid`.

#### 2. `client/projects/wj-grid/src/column-presets.spec.ts` (Create)

- **Type / Scope**: Vitest spec, built by `ng test wj-grid` (type-checked by the Angular
  compiler), next to `resolve-column.spec.ts`.
- **Proposed Changes**: The code below. Rules it follows: every `@ts-expect-error` carries a
  description, as `@typescript-eslint/ban-ts-comment` requires; each sits on the line the error
  is reported on (an excess `id` on the `id:` line, a widened or missing key on the
  declaration line, which is therefore kept on one line); every compile-only value is used
  inside an `it`, for `no-unused-vars`; the dropped `width` of the rest destructuring carries a
  described disable comment, because `ignoreRestSiblings` is off.

  ```ts
  import { TemplateRef } from "@angular/core";

  import { resolveColumn } from "./resolve-column";
  import { WjGridCellContext, WjGridColumn } from "./wj-grid-column";
  import { WJ_GRID_EN } from "./wj-grid-texts";

  // The recipe of the TSDoc of WjGridColumn ("Reusing column settings"), with the same names:
  // keep the two in sync.
  type ColumnPreset<T = unknown> = Omit<
    Partial<WjGridColumn<T>>,
    "id" | "header" | "field"
  >;

  interface Order {
    total: number;
    tax: number;
    note: string;
  }

  const MONEY = {
    type: "number",
    format: (value) => (typeof value === "number" ? value.toFixed(2) : ""),
    width: 8,
  } satisfies ColumnPreset;
  const GRID_DEFAULTS = {
    sortable: true,
    resizable: true,
  } satisfies ColumnPreset;

  function actions<T>(
    cell: TemplateRef<WjGridCellContext<T>>,
  ): ColumnPreset<T> {
    return { cell, width: 12, sortable: false };
  }

  const resolve = (column: WjGridColumn<Order>) =>
    resolveColumn(column, "en-US", WJ_GRID_EN.texts);

  describe("column presets (#307)", () => {
    it("combine as grid defaults < preset < column, over the defaults of type", () => {
      const declared: readonly WjGridColumn<Order>[] = [
        { ...MONEY, id: "total", header: "Total", field: "total" },
        { ...MONEY, id: "tax", header: "Tax", field: "tax", width: 6 },
        { id: "note", header: "Note", field: "note", sortable: false },
      ];
      const [total, tax, note] = declared.map((c) => ({
        ...GRID_DEFAULTS,
        ...c,
      }));

      expect(resolve(total).align).toBe("end"); // built-in default of type 'number'
      expect(resolve(total).flex).toBe("0 0 8rem"); // the preset's width
      expect(resolve(tax).flex).toBe("0 0 6rem"); // the column's own width wins
      expect(resolve(total).text({ total: 3, tax: 0, note: "" })).toBe("3.00"); // preset format
      expect([total.sortable, total.resizable]).toEqual([true, true]); // grid defaults
      expect([note.sortable, note.resizable]).toEqual([false, true]); // the column wins
    });

    it("compiles the documented forms and rejects what they must not allow", () => {
      const cell = null as unknown as TemplateRef<WjGridCellContext<Order>>;
      const withCell: WjGridColumn<Order> = {
        ...actions(cell),
        id: "a",
        header: "A",
      };
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the rest drops width
      const { width, ...flexible } = MONEY;

      const shared = {
        // @ts-expect-error -- a preset must not set id
        id: "x",
        sortable: true,
      } satisfies ColumnPreset;
      const tooMuch = <T>(
        c: TemplateRef<WjGridCellContext<T>>,
      ): ColumnPreset<T> => ({
        cell: c,
        // @ts-expect-error -- a factory must not set id
        id: "x",
      });
      const loose = { type: "number" };
      // @ts-expect-error -- without satisfies, type widens to string
      const widened: WjGridColumn<Order> = { ...loose, id: "w", header: "W" };
      // @ts-expect-error -- a column needs its own id
      const noId: WjGridColumn<Order> = { ...MONEY, header: "N" };
      const untyped = [{ id: "u", header: "U", field: "total" }].map((c) => ({
        ...GRID_DEFAULTS,
        ...c,
      }));
      // @ts-expect-error -- a list not typed before the map widens field to string
      const fromUntyped: readonly WjGridColumn<Order>[] = untyped;
      const anyRow = null as unknown as TemplateRef<WjGridCellContext<unknown>>;
      // @ts-expect-error -- a template typed on unknown rows does not fit an Order column
      const unknownCell: WjGridColumn<Order> = {
        id: "c",
        header: "C",
        cell: anyRow,
      };

      expect("width" in flexible).toBe(false);
      expect([
        withCell,
        shared,
        tooMuch,
        widened,
        noId,
        fromUntyped,
        unknownCell,
      ]).toHaveLength(7);
    });
  });
  ```

  Prettier may wrap the long one-line declarations; if it moves a declaration off the
  `@ts-expect-error` line, shorten the names until it fits rather than disabling Prettier. If
  the `unknownCell` line compiles (TS2578, unused directive), form 3's rationale is wrong and
  this design must be revised before going on.

- **Checkpoint**: `cd client && npx ng test wj-grid --watch=false`.

#### 3. `client/projects/wj-grid/src/wj-grid.ts` (Modify)

- **Type / Scope**: The grid component (TSDoc only).
- **Proposed Changes**: The TSDoc of the `cellClass` input (L302-303) becomes: "CSS classes for
  a cell, from its value, its row and its column. `WjGridCellContext.column` and the
  `cellClass` column argument are the effective column; identity with the declared column is
  not guaranteed." No change to the template, styles or i18n files.
- **Checkpoint**: `cd client && npx ng build wj-grid`.

#### 4. `client/projects/rota/src/app/dev/patterns/patterns.ts` (Modify)

- **Type / Scope**: Angular component of the dev-only patterns page.
- **Proposed Changes**: Rewrite `gridColumns` with the recipe, keeping every column's
  effective settings.
  - Module level, before `interface GridSample`: the `ColumnPreset` alias (not exported),
    `GRID_DEFAULTS = { sortable: true }` and `SECONDARY = { hideable: true }`, both
    `satisfies ColumnPreset` (upper case, like `SHIFT_COLORS` and `COLOR_SCHEMES`).
  - Inside the existing `computed()`: `const columns: readonly WjGridColumn<GridSample>[] =
[...]; return columns.map((c) => ({ ...GRID_DEFAULTS, ...c }));`. Category and Notes
    spread `SECONDARY` first and drop their own `hideable: true`; Notes and Actions set
    `sortable: false`; Name, Category, Amount, Date and Active drop their `sortable: true`.
  - `formatColumns`: code unchanged, with the comment `// The recipe of WjGridColumn on a
derived list: undefined resets each copy's own hideBelow (fine under the client's flags).`
  - No change to the template, styles or i18n files.
- **Checkpoint**: `cd client && npx ng build rota`.

#### 5. `client/projects/wj-grid/src/README.md` (Modify)

- **Type / Scope**: EGM contract README of `src`.
- **Proposed Changes**: Under Invariants, after the always-shown column invariant:
  "`WjGridCellContext.column` and the `cellClass` column argument are the effective column;
  identity with the declared column is not guaranteed. `WjGridResolvedColumn.source` is
  internal and not covered." Under Interface, after the `WjGridColumn<T>` bullet: "Column
  presets (spread, grid-wide `map`) are an app pattern documented in the TSDoc of
  `WjGridColumn`, not package API." The package README is unchanged: no public symbol is added.

#### 6. `docs/analysis/10-wj-grid.md` (Modify)

- **Type / Scope**: Roadmap and decisions of the grid.
- **Proposed Changes**:
  - Under "Decisions to take", after the "Phone layout (taken, #259)" entry:

    > - **Column defaults and types (taken, #307: no API).** The grid adds no column
    >   defaults, DI provider or type registry. An app reuses settings with column presets
    >   (partial columns spread into each column, checked with `satisfies`) and applies
    >   grid-wide defaults by mapping its typed column list once; the recipe and its rules
    >   are in the TSDoc of `WjGridColumn`. Callbacks receive the effective column, without a
    >   guarantee of object identity. "Type" stays `WjGridColumnType`, which stays closed; a
    >   future registry uses another key. Four APIs are deferred (`columnDefaults`, app-wide
    >   DI defaults, a named-preset registry, an exported `ColumnPreset` alias); their
    >   triggers are in `docs/designs/wj-grid-307-column-presets.md` (Future Improvements).

  - Phase 2: the bullet "Defaults for every column and named, reusable column types (for
    example "money", "date") …" becomes "Column defaults and reusable column settings
    (#307): resolved without new API (column presets); see Decisions to take."
  - Notes appended to four bullets:
    - Phase 2, "`WjGridState` save and restore for columns.": "Revisit #307 (registry,
      `columnDefaults`) if the state must store a preset by name or reset a column to its
      defaults."
    - Phase 4, "Per-column filters by type …": "Revisit #307 (registry) if a filter must be
      found by name."
    - Phase 6, "Built-in editors …": "Revisit #307 (registry) if a custom editor must be
      found by name."
    - Phase 10, "Documentation and a complete demonstration; API review …": "The API
      review revisits #307 (`columnDefaults`)."

#### 7. `docs/designs/wj-grid-307-column-presets.md` (Commit)

- **Type / Scope**: Design document (this file, already in place).
- **Proposed Changes**: Committed with the change. Before the commit, delete the untracked
  working files in the repository root: `concepts_brief.md`, `design_draft.md`,
  `zoom_out_report.md`, `comprehension_report.md`, `critic_report.md`,
  `intermediate_zoom_out_report.md`, `implementation_readiness_report.md` and
  `consolidated_review_report.md`.

### Verification Plan

- **Compilation/Build**: `cd client && npx ng build wj-grid && npx ng build rota`.
- **Unit Tests**: `cd client && npm test -- --watch=false`.
- **Mutation check** (once, not committed): remove `satisfies ColumnPreset` from `MONEY` in
  the spec, run `npx ng test wj-grid --watch=false`, expect TS2322, revert. Optionally, delete
  the `id: 'x'` line under the first `@ts-expect-error` and expect TS2578.
- **Static Analysis & Linting**: `cd client && npm run lint && npm run format:check` (as in
  `.github/workflows/ci.yml`).
- **Manual check of `/dev/patterns`** (dev mode), main grid, side by side with a worktree of
  the `develop` branch (the base of this change), in English and in Italian. First show
  Category (id `category`) through Columns…, since it starts hidden. Then:
  - Name, Category, Amount, Date and Active show a sort glyph and the sort items in their
    header menu; Notes and Actions do not;
  - only Category and Notes offer Hide column in their header menu and appear in Columns…;
  - widths and resize handles are unchanged, and the Actions cell has its Edit button and
    Delete link;
  - grid narrower than 26 rem: Date and Notes hidden; between 26 and 38 rem: only Notes
    hidden; wider than 38 rem: both shown;
  - the second grid shows three columns (Amount, Date, Active), none sortable, none hidden by
    width.
  - Optional mechanical check: log `JSON.stringify(this.gridColumns())` on both branches;
    the only difference allowed is the explicit `"sortable":false` on Notes and Actions.
- **Test Coverage Requirement**: no runtime code is added to the package; the spec above is
  the coverage.
- **E2E/Integration**: none; no e2e suite covers the patterns page.

---

_Drafted with EGM_
