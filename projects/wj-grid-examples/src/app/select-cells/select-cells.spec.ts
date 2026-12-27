import { TestBed } from '@angular/core/testing';

import { SelectCells } from './select-cells';

describe('SelectCells', () => {
  it('adds up the hours of the marked cells', async () => {
    const fixture = TestBed.createComponent(SelectCells);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;
    const cellAt = (row: number, column: number) =>
      example.querySelector<HTMLElement>(`[data-row="${row}"][data-col="${column}"]`)!;
    const press = async (key: string, modifiers: KeyboardEventInit = {}) => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...modifiers }),
      );
      await fixture.whenStable();
    };

    cellAt(1, 1).focus();
    await press('ArrowRight', { shiftKey: true });
    await press('ArrowDown', { shiftKey: true });

    await expect.poll(() => example.querySelector('[role=status]')!.textContent).toContain('32');
  });
});
