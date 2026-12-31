# state-schema

What stands between a grid and a language model of the app (#894): `wjGridStateSchema` gives the
JSON schema of an answer, reads an answer into a `WjGridState`, and writes a state as an answer.
The app calls the model, shows the words and applies the state: nothing here knows a service, a key
or the grid. [Its design](../../../../../docs/designs/wj-grid-894-model-state.md) has the reasons.

## Files

- `state-schema.ts`: the public function. Its types are in `../model/wj-grid-state-schema.ts`.
- `state-offer.ts`: which columns a model may name, and for what.
- `filter-branches.ts`: the ways to filter a column. `json-schema.ts` says them to the model and
  `answer-filter.ts` reads them, so the two cannot differ.
- `answer-parts.ts`, with `answer-checks.ts`: an answer to its parts, or all that is wrong in it.
- `state-parts.ts`: a state to the parts an answer can say exactly.
- `answer-state.ts`: the new state, from the old one and the parts.
- `state-changes.ts`, with `state-columns.ts`: what changed, in the words the grid announces.

## Invariants

- An answer is applied whole or not at all, and an id, an operator or a key of the new state is one
  of the grid, never a copy of what the model wrote (D7, D8).
- `read(write(state), state)` gives the same state and no changes, for any state (D10). A new thing
  that a state can hold needs a case in `answer-state.spec.ts`. A state is first cleaned as
  `setState` does it (`sanitizeState`): the app may keep it in a storage of its own.
- A column of `without` is in none of the schema, `write` and the problems (D3). The words can name
  it: they are for the person, who sees it.
- The schema uses only what the large services all take: no `$ref`, `pattern`, `format` or bounds
  (D6). What they would say is in a `description`, and the reader checks it.
- No Angular, and no import but from `logic/`, `model/` and `i18n/`.
