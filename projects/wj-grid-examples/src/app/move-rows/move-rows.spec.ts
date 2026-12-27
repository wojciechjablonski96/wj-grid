import { TestBed } from '@angular/core/testing';

import { MoveRows } from './move-rows';

describe('MoveRows', () => {
  it('puts a task where the user moves it', async () => {
    const fixture = TestBed.createComponent(MoveRows);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;
    const press = async (key: string) => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
    };
    const titles = () =>
      [...example.querySelectorAll('[role=rowheader]')].map((cell) => cell.textContent.trim());
    expect(titles()[0]).toBe('Open the store');

    example.querySelector<HTMLElement>('[role=gridcell]')!.focus();
    await press('Enter');
    await press('ArrowDown');
    await press('Enter');

    expect(titles().slice(0, 2)).toEqual(['Count the till', 'Open the store']);
  });
});
