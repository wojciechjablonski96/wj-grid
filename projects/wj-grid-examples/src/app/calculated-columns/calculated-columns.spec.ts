import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { CalculatedColumns } from './calculated-columns';

describe('CalculatedColumns', () => {
  let fixture: ComponentFixture<CalculatedColumns>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(CalculatedColumns);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  const cellsOf = (product: string): (string | undefined)[] =>
    [...example.querySelectorAll('[role=row]')]
      .filter((row) => row.textContent.includes(product))
      .flatMap((row) => [...row.querySelectorAll('[role=gridcell]')])
      .map((cell) => cell.textContent.trim());

  const header = (name: string): HTMLElement =>
    [...example.querySelectorAll<HTMLElement>('[role=columnheader]')].find((cell) =>
      cell.textContent.includes(name),
    )!;

  it('calculates the value of the stock and what to order', () => {
    expect(cellsOf('Birch stool')).toEqual(['Seat', '58', '4', '232', '16']);
    expect(cellsOf('Oak bench').at(-1)).toBe('');
  });

  it('calculates again with the expression that was written', async () => {
    header('To order').querySelector<HTMLElement>('.menu-glyph')!.click();
    await fixture.whenStable();
    [...document.querySelectorAll<HTMLElement>('[role=menuitem]')]
      .find((item) => item.textContent.includes('Edit calculation'))!
      .click();
    await fixture.whenStable();
    example.querySelector<HTMLTextAreaElement>('dialog textarea')!.value = '30 - [Stock]';
    example.querySelector<HTMLButtonElement>('dialog [type=submit]')!.click();
    await fixture.whenStable();

    expect(cellsOf('Birch stool').at(-1)).toBe('26');
  });
});
