import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { CellCharts } from './cell-charts';

describe('CellCharts', () => {
  let fixture: ComponentFixture<CellCharts>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(CellCharts);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  const shops = (): string[] =>
    [...example.querySelectorAll('[role=rowheader]')].map((cell) => cell.textContent.trim());

  it('draws the sales of each shop that has some, and says them in words', () => {
    const labels = [...example.querySelectorAll('wj-grid-sparkline[role=img]')].map((drawing) =>
      drawing.getAttribute('aria-label'),
    );

    expect(labels).toHaveLength(8);
    expect(labels).toContain('10 of 12 values: first 22, last 37, lowest 21, highest 37');
  });

  it('sorts the shops by their last month, with the one without sales at the end', async () => {
    example.querySelectorAll<HTMLElement>('[role=columnheader]')[1].click();
    await fixture.whenStable();

    expect(shops()).toEqual(['Harbour', 'Market', 'Old town', 'Station', 'Airport']);
  });
});
