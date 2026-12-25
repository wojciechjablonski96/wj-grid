import {
  NO_STEPS,
  UNDO_LIMIT,
  type UndoStep,
  withLastRedone,
  withLastUndone,
  withStep,
} from './undo-steps';

const step = (after: number): UndoStep => [{ rowKey: 1, columnId: 'hours', before: 0, after }];

describe('the steps of undo (#281, D2)', () => {
  it('keeps the last 100', () => {
    const steps = Array.from({ length: UNDO_LIMIT + 1 }, (_, index) => step(index));
    const { done } = steps.reduce(withStep, NO_STEPS);
    expect(done).toHaveLength(UNDO_LIMIT);
    expect(done[0]).toEqual(step(1));
  });

  it('moves a step to the other side and back, and a new one empties what was undone', () => {
    const two = withStep(withStep(NO_STEPS, step(1)), step(2));
    const undone = withLastUndone(two, step(2));
    expect(undone).toEqual({ done: [step(1)], undone: [step(2)] });
    expect(withLastRedone(undone, step(2))).toEqual(two);
    expect(withStep(undone, step(3))).toEqual({ done: [step(1), step(3)], undone: [] });
  });

  it('drops a step of which nothing was written', () => {
    expect(withLastUndone(withStep(NO_STEPS, step(1)), [])).toEqual(NO_STEPS);
  });
});
