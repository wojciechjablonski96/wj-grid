/** The value of one cell before and after a change of the user. */
export interface UndoCell {
  readonly rowKey: unknown;
  readonly columnId: string;
  readonly before: unknown;
  readonly after: unknown;
}

/** The cells one action changed. */
export type UndoStep = readonly UndoCell[];

/** What can be taken back and what can be done again, the last step last (#281, D2). */
export interface UndoSteps {
  readonly done: readonly UndoStep[];
  readonly undone: readonly UndoStep[];
}

export const NO_STEPS: UndoSteps = { done: [], undone: [] };

/** How many steps are kept. */
export const UNDO_LIMIT = 100;

/** The user changed cells: what was undone can no longer be done again. */
export function withStep({ done }: UndoSteps, step: UndoStep): UndoSteps {
  return { done: [...done, step].slice(-UNDO_LIMIT), undone: [] };
}

/** The last step moved to the other side with the cells that were `written`; dropped without any. */
export function withLastUndone({ done, undone }: UndoSteps, written: UndoStep): UndoSteps {
  return { done: done.slice(0, -1), undone: added(undone, written) };
}

export function withLastRedone({ done, undone }: UndoSteps, written: UndoStep): UndoSteps {
  return { done: added(done, written), undone: undone.slice(0, -1) };
}

function added(steps: readonly UndoStep[], step: UndoStep): readonly UndoStep[] {
  return step.length === 0 ? steps : [...steps, step];
}
