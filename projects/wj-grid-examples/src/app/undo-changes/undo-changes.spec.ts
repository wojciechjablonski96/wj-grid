import { TestBed } from '@angular/core/testing';

import { UndoChanges } from './undo-changes';

describe('UndoChanges', () => {
  it('takes a change back from its button', async () => {
    const fixture = TestBed.createComponent(UndoChanges);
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

    const undo = example.querySelector('button')!;
    expect(undo.ariaDisabled).toBe('true');
    cellAt(1, 1).focus();
    await press('Delete');
    expect(cellAt(1, 1).textContent.trim()).toBe('');

    undo.click();
    await fixture.whenStable();

    expect(cellAt(1, 1).textContent.trim()).toBe('8');
  });
});
