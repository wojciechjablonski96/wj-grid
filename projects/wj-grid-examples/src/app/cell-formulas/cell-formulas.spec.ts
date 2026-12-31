import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { CellFormulas } from './cell-formulas';

describe('CellFormulas', () => {
  let fixture: ComponentFixture<CellFormulas>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(CellFormulas);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  /** The numbers of a line: quantity, price and total. */
  const numbersOf = (item: string): string[] =>
    [...example.querySelectorAll('[role=row]')]
      .filter((row) => row.querySelector('[role=rowheader]')?.textContent.trim() === item)
      .flatMap((row) => [...row.querySelectorAll('[role=gridcell]')])
      .slice(-3)
      .map((cell) => cell.textContent.trim());

  const priceOf = (item: string): HTMLElement =>
    [...example.querySelectorAll('[role=row]')]
      .find((row) => row.querySelector('[role=rowheader]')?.textContent.trim() === item)!
      .querySelectorAll<HTMLElement>('[role=gridcell]')[2];

  const press = async (key: string): Promise<void> => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
  };

  it('calculates each line, and all of them', () => {
    expect(numbersOf('Chairs')).toEqual(['80', '2.5', '200']);
    expect(numbersOf('All')).toEqual(['', '', '3,020']);
  });

  it('calculates again when a formula is written', async () => {
    priceOf('Hall').focus();
    await press('=');
    const field = example.querySelector('textarea')!;
    field.value = '=[Price]4 * 10';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await press('Enter');

    expect(numbersOf('Hall')).toEqual(['1', '1,200', '1,200']);
    expect(numbersOf('All').at(-1)).toBe('3,320');
  });
});
