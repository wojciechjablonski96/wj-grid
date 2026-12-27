import { TestBed } from '@angular/core/testing';

import { CopyCells } from './copy-cells';

describe('CopyCells', () => {
  it('writes what the grid asks for', async () => {
    const fixture = TestBed.createComponent(CopyCells);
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
    await press('ArrowDown', { shiftKey: true });
    await press('ArrowDown', { shiftKey: true });
    await press('ArrowDown', { shiftKey: true });
    await press('d', { ctrlKey: true });

    expect(cellAt(4, 1).textContent.trim()).toBe('8');
  });
});
