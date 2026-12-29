import { findFocused, focusAfterInput, isDateField } from './focus-target';

describe('findFocused', () => {
  let button: HTMLButtonElement;
  let next: HTMLButtonElement;

  beforeEach(() => {
    [button, next] = [document.createElement('button'), document.createElement('button')];
    document.body.append(button, next);
  });

  afterEach(() => {
    button.remove();
    next.remove();
  });

  it('gives the element that has the focus', () => {
    button.focus();
    expect(findFocused(button, next)).toBe(button);
  });

  it('gives where the focus is going while nothing has it', () => {
    expect(findFocused(button, next)).toBe(next);
  });

  it('gives the body when the focus goes nowhere, or to an element that went', () => {
    expect(findFocused(button, null)).toBe(document.body);
    next.remove();
    expect(findFocused(button, next)).toBe(document.body);
  });
});

describe('focusAfterInput (#789, D3)', () => {
  it('asks for the ring after a key, and leaves it to the browser after a press', () => {
    const button = document.createElement('button');
    const focus = vi.spyOn(button, 'focus');

    focusAfterInput(button, true, { preventScroll: true });
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true, focusVisible: true });

    focusAfterInput(button, true);
    expect(focus).toHaveBeenLastCalledWith({ focusVisible: true });

    focusAfterInput(button, false, { preventScroll: true });
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
  });
});

describe('isDateField (#789, D6)', () => {
  it.each(['date', 'datetime-local', 'month', 'week', 'time'])(
    'takes a field of type %s',
    (type) => {
      const field = document.createElement('input');
      field.setAttribute('type', type);
      expect(isDateField(field)).toBe(true);
    },
  );

  it('takes no other field, no other element and nothing', () => {
    const [field, button] = [document.createElement('input'), document.createElement('button')];
    expect(isDateField(field)).toBe(false);
    expect(isDateField(button)).toBe(false);
    expect(isDateField(null)).toBe(false);
  });
});
