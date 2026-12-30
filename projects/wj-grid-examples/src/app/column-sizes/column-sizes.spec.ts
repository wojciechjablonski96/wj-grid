import { TestBed } from '@angular/core/testing';

import { ColumnSizes } from './column-sizes';

describe('ColumnSizes', () => {
  it('puts back the width of a column that was resized', async () => {
    const fixture = TestBed.createComponent(ColumnSizes);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;
    const press = (key: string, ctrlKey = false) =>
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key, ctrlKey, bubbles: true, cancelable: true }),
      );
    const header = example.querySelector<HTMLElement>('[role=columnheader]')!;
    const width = () => Math.round(header.getBoundingClientRect().width);
    const first = width();

    header.focus();
    press('Enter', true);
    press('ArrowRight');
    press('Enter');
    await fixture.whenStable();
    expect(width()).toBeGreaterThan(first);

    example.querySelector<HTMLButtonElement>('.example-bar button')!.click();
    await fixture.whenStable();
    expect(width()).toBe(first);
  });
});
