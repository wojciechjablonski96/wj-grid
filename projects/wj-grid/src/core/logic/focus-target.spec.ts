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
    expect(findFocused(document, next)).toBe(button);
  });

  it('gives where the focus is going while nothing has it', () => {
    expect(findFocused(document, next)).toBe(next);
  });

  it('gives the body when the focus goes nowhere, or to an element that went', () => {
    expect(findFocused(document, null)).toBe(document.body);
    next.remove();
    expect(findFocused(document, next)).toBe(document.body);
  });
});
