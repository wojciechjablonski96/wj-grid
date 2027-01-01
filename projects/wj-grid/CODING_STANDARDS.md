# Coding standards of `@wojciechjablonski/grid-angular`

These rules apply to the code of this library (`src/`): the measured rules and the
[Specs](#specs) section cover the specs and `src/grid/testing/` too. They add to the client
conventions (`.claude/skills/client-conventions/SKILL.md`) and the
[Angular style guide](https://angular.dev/style-guide); they do not repeat them. Design and
reasons: `docs/designs/wj-grid-430-readable-code.md` (#430).

## Sources

- SonarSource rules [S3776](https://rules.sonarsource.com/typescript/RSPEC-3776/) (cognitive
  complexity), [S134](https://rules.sonarsource.com/typescript/RSPEC-134/) (nesting),
  [S107](https://rules.sonarsource.com/typescript/RSPEC-107/) (parameters) and
  [S138](https://rules.sonarsource.com/typescript/RSPEC-138/) (function length), at their default
  values.
- Angular Components'
  [`CODING_STANDARDS.md`](https://github.com/angular/components/blob/main/CODING_STANDARDS.md)
  for the rules a tool cannot measure.

## Measured rules

Set in `eslint.config.js`, all at `error`, checked by `ng lint wj-grid`, by the pre-commit hook
and by CI (`npm run lint`):

| Rule                                                        | Value |
| :---------------------------------------------------------- | ----: |
| `sonarjs/cognitive-complexity`                              |    15 |
| `max-depth`                                                 |     3 |
| `max-params`                                                |     7 |
| `max-lines-per-function` (blank lines and comments skipped) |   200 |
| `max-lines` (blank lines and comments skipped)              |   400 |
| `sonarjs/no-identical-functions`                            |    on |

`max-lines` counts sources and templates, not specs: they have the limit of a function, and their
length is the number of behaviours they check. The files that were longer when the limit came (#995)
are in `LONG_FILES` of `eslint.config.js`, each with the length it has. They cannot grow:

- a change that adds to one of them takes as much out of it, usually into a class of its own;
- a change that makes one shorter lowers its number, and removes it from the list at 400;
- no number goes up, and no file is added.

An exception of another rule is one line, with a reason after `--`, right above the code it excuses:

```ts
// eslint-disable-next-line max-params -- mirrors the browser's own five-argument signature
```

Never a block or file-wide disable. A disable that no longer excuses anything fails lint
(`reportUnusedDisableDirectives`). The reason is checked in review.

## Methods

- **One job per method, one level of detail.** A method that finds a target, decides what to do
  and does it is three methods. The caller reads as a list of steps; each step's body holds the
  detail.
- **Action names** for methods (`closeStaleOpenCell`, not `handleStale`).
- **No boolean parameter that switches extra work on** (`render(true)`). Write two methods, or
  pass a named value.
- **A side effect never sits inside a condition.** Call first, name the result, then test it:
  the `if` only reads.
- **Accessors stay short.** A getter or `computed` whose logic is longer than three lines calls a
  named method or function.
- **No `try/catch` for control flow.** The one accepted case is `setPointerCapture`, which throws
  when the pointer is already gone.
- Extracted helpers of a class are `private` methods placed directly below their first caller;
  extracted helpers of a module are non-exported functions of the same file, until a second file
  needs them.

## Names

- Inside the library a boolean reads as a question: `is…`, `has…`, `can…`, `should…`. In the public
  API (#788, D4):
  - what the app sets has no `is`: `sortable`, `disabled`, `landscape`. This holds also when it takes
    `true` or a function, as `editable` does;
  - what the grid tells reads as a question: `isOpen`, `isRtl`, `canUndo`;
  - what is only a function that answers yes or no reads as a question: `hasRowDetail`,
    `isCellChanged`. `rowFilter` has the usual word for such a function.
- A value made of two words is in camel case: `'notEquals'`, `'loadMore'`.
- Full words, no abbreviations a reader has to decode (`column`, not `col`, in new code).
- A boolean on the public API has JsDoc starting with "Whether…".

## What an app sees

A `protected` member of an exported class is for the template of the grid: its comment has
`@internal`, which leaves it out of the published types (#788, D2). `npm run test:scripts` fails on
one without it, and `npm run api:check` on a public member with a type that is not exported.

A new class on a cell, a row or a header of the grid begins with `wj-grid-`: `cellClass`, `rowClass`
and `headerCellClass` put the classes of the app on the same elements (#788, D7). What an app can
rely on, and how a name goes away, is on the page `start/stability` of the documentation.

## Domain conditions

A compound condition that has a meaning in the grid's domain gets a name: a `const` just above
the `if`, or a predicate function when two places need it. The comment that used to explain the
condition becomes the name.

## Key modifiers

Read Ctrl, Meta, Alt and Shift only through `src/core/logic/key-modifiers.ts`:

| Function           | True when                        |
| :----------------- | :------------------------------- |
| `isCtrlOrMeta`     | Ctrl or Meta                     |
| `hasCtrlMetaOrAlt` | Ctrl, Meta or Alt                |
| `hasAnyModifier`   | Ctrl, Meta, Alt or Shift         |
| `isShiftF10`       | the key is F10 and Shift is held |

Two reads stay inline: `shiftKey` used as a direction or a choice (Shift+Tab goes back, Shift
adds a sort key, Shift selects the bigger step), and building `KeyMods` for `nextCell`.

## Key tables

A key handler checks its gating first (the modifiers its mode does not accept), then runs a flat
`switch` with one line per key. A row that needs more than a `return` calls a named helper. No
lookup object of closures whose only purpose is to lower the complexity score: a `switch` is
easier to read and to step through.

## Templates

The template binds values; the class computes them (#437). Set in `eslint.config.js` for
`**/*.html` and the specs' inline templates:

| Rule (`@angular-eslint/template/…`) | Value |
| :---------------------------------- | ----: |
| `conditional-complexity`            |     3 |
| `prefer-template-literal`           |    on |
| `prefer-contextual-for-variables`   |    on |
| `prefer-self-closing-tags`          |    on |
| `attributes-order`                  |    on |
| `prefer-at-empty`                   |    on |

- A value the template would decide with a ternary over several fields (a cell's sticky inset, a
  menu item's ARIA) is a field of the computed entry it renders: `ColumnLayout`, `MenuEntry`.
- `@let` names a value read more than once in a block.
- Not enabled: `cyclomatic-complexity` counts the whole template, so it measures how much a grid
  shows rather than how hard one binding is; `no-call-expression` rejects reading a signal.

## Styles

Set in `stylelint.config.js`, checked by `npm run lint`:

- A `--wj-grid-*` property is read only in `src/core/styles/_tokens.scss`, always with a fallback;
  the styles use the Sass variables (`tokens.$header-background`), never `var(--wj-grid-…)`.
- Forced colours: `@include a11y.forced-colors { … }` inside the rule it adjusts, after its
  declarations; hidden text: `@include a11y.visually-hidden` (`src/core/styles/_a11y.scss`, after
  the CDK's mixins).
- One level of nesting, three compound selectors at most, no ids, no qualifying type selectors:
  a state is a class or an attribute on the element, so a rule does not depend on the markup
  around it.
- A rule never depends on its place in the file to win: two rules that set the same property on
  the same element differ by selector (`:not(.has-menu)`), not by order.

## Specs

The measured rules but `max-lines` apply to the specs as well (#439). A spec reads as a list of
behaviours:

- **One top-level `describe` per topic.** When a file covers a unit with several topics, each
  topic is its own top-level block titled `'<unit>: <topic>'` (`'WjGrid focus: Tab stop'`), not
  a nested block inside one long `describe`: a `describe` callback is a function, and the
  200-line limit applies to it.
- **Helpers shared by several blocks live at file level**, below the test host and `setUp`;
  helpers of one block stay inside it. A helper two spec files need goes to
  `src/grid/testing/` (`grid-dom.ts` for reading the grid, `people.ts` for rows).
- A test states its setup, its action and what it checks; a long scenario calls named helpers
  rather than nesting conditions or loops.

## Order

- The registration order of `effect`, `afterRenderEffect`, `afterNextRender` and `onDestroy`
  callbacks never changes: Angular runs them in that order, and some depend on it (a gesture
  ends before a menu closes). Why: [`src/grid/README.md`](./src/grid/README.md).
- Fields are never reordered: field initialisers run in order and some read earlier ones.

## Comments

- A comment says _why_: a browser quirk, an order dependency, a rule from the WAI-ARIA pattern.
  A comment that says _what_ the next lines do is a missing name.
- New files aim at 200 to 300 lines. Above 400 lines of code lint stops them (`max-lines`).
- Lines up to 100 columns (Prettier).

## Before and after

Taken from #430; the "before" code is what `develop` had.

**A side effect inside a condition** (`src/grid/wj-grid.ts`, `onPointerDown`):

```ts
// Before: whether the press started is decided inside the test.
if (cell && this.drag.startColumnPress(event, cell)) {
  return;
}

// After: call first, name the result, then test it.
const pressStarted = cell !== null && this.drag.startColumnPress(event, cell);
if (pressStarted) {
  return;
}
```

**A domain condition with a name** (`src/features/reordering/move-mode.ts`, `onMoveClick`):

```ts
// Before: a bare condition, and a comment that explains another one.
if (pressed && pressed !== cell) {
  return;
}
// The click that chose Move column in the menu bubbles here once the mode is on.
if ((event.target as Element).closest('wj-grid-menu')) {
  return;
}

// After: the comment moved to the JsDoc of isInsideMenu; the names say the rest.
const isPan = pressed !== null && pressed !== cell;
if (isPan || isInsideMenu(event)) {
  return;
}
```

**Key modifiers through the shared helpers** (`src/features/sorting/grid-sorting.ts`):

```ts
// Before: a negated name, negated again in the test.
const noCommand = !event.ctrlKey && !event.metaKey && !event.altKey;
if (!noCommand || event.key !== 'Enter' || !header?.source.sortable) {
  return 'pass';
}

// After
if (hasCtrlMetaOrAlt(event) || event.key !== 'Enter' || !header?.source.sortable) {
  return 'pass';
}
```

**Nesting replaced by early returns** (`move-mode.ts`, `placeFromHeaderClick`): an `if` three
levels deep, with the click position read in the innermost branch, became a method that returns
as soon as the click is not on another header, handles another pin side, then places the column
by the half clicked.

**One job per method** (`src/features/focus/grid-focus.ts`, `sync`): one method that closed a
stale open cell, restored focus and revealed the target became three steps the caller lists in
order: `closeStaleOpenCell`, `restoreFocus`, `revealCell`.
