import { findFocused } from './focus-target';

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
