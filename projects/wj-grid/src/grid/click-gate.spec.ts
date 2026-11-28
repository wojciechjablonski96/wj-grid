import { ClickGate } from './click-gate';

describe('ClickGate', () => {
  let gate: ClickGate;
  const cell = document.createElement('div');

  beforeEach(() => {
    gate = new ClickGate();
  });

  it('lets a click act when nothing was pressed (a screen reader click)', () => {
    expect(gate.consume()).toEqual({ swallowed: false, pressed: null });
  });

  it('hands the click the cell its press started on', () => {
    gate.press(cell);

    expect(gate.consume()).toEqual({ swallowed: false, pressed: cell });
  });

  it('swallows the click after swallowNext()', () => {
    gate.press(cell);
    gate.swallowNext();

    expect(gate.consume().swallowed).toBe(true);
  });

  it('lets the click act again after clear()', () => {
    gate.swallowNext();
    gate.clear();

    expect(gate.consume().swallowed).toBe(false);
  });

  it('resets both values once a click consumed them', () => {
    gate.press(cell);
    gate.swallowNext();
    gate.consume();

    expect(gate.consume()).toEqual({ swallowed: false, pressed: null });
  });
});
