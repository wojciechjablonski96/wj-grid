import { TestBed } from '@angular/core/testing';

import { SaveChanges } from './save-changes';

describe('SaveChanges', () => {
  it('counts what is not saved, until it is saved', async () => {
    const fixture = TestBed.createComponent(SaveChanges);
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

    const status = example.querySelector('[role=status]')!;
    cellAt(1, 1).focus();
    await press('F2');
    const field = cellAt(1, 1).querySelector('input')!;
    field.value = '4';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await press('Enter');
    expect(status.textContent).toContain('1');

    example.querySelector('button')!.click();
    await fixture.whenStable();

    expect(status.textContent).toContain('0');
    expect(cellAt(1, 1).textContent.trim()).toBe('4');
  });
});
