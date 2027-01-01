import { LIFTED, LiftedElements } from './lifted';

const element = (): HTMLElement => document.createElement('div');

describe('LiftedElements', () => {
  it('moves the elements it is given, and puts down those it is given no more', () => {
    const lifted = new LiftedElements();
    const [first, second] = [element(), element()];
    lifted.moveTo(new Set([first]), '4px');
    expect(first.style.translate).toBe('4px');
    expect(first.classList.contains(LIFTED)).toBe(true);
    lifted.moveTo(new Set([second]), '8px');
    expect(first.style.translate).toBe('');
    expect(first.classList.contains(LIFTED)).toBe(false);
    expect(second.style.translate).toBe('8px');
  });

  it('puts all of them down', () => {
    const lifted = new LiftedElements();
    const held = element();
    lifted.moveTo(new Set([held]), '4px');
    lifted.putDown();
    expect(held.style.translate).toBe('');
    expect(held.classList.contains(LIFTED)).toBe(false);
  });
});
