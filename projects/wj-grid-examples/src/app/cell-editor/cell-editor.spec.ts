import { TestBed } from '@angular/core/testing';

import { CellEditor } from './cell-editor';

describe('CellEditor', () => {
  it('writes the stock that the slider says', async () => {
    const fixture = TestBed.createComponent(CellEditor);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;
    const stock = () => example.querySelector<HTMLElement>('[data-row="1"][data-col="1"]')!;
    const press = async (key: string) => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
    };
    expect(stock().textContent.trim()).toBe('18');

    stock().focus();
    await press('Enter');
    const slider = example.querySelector<HTMLInputElement>('input[type=range]')!;
    expect(slider.value).toBe('18');
    slider.value = '64';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    await press('Enter');

    expect(stock().textContent.trim()).toBe('64');
  });
});
