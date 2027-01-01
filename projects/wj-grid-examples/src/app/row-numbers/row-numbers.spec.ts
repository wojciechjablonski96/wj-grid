import { TestBed } from '@angular/core/testing';

import { RowNumbers } from './row-numbers';

describe('RowNumbers', () => {
  it('counts the rows of a closed team', async () => {
    const fixture = TestBed.createComponent(RowNumbers);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;
    const numbers = [...example.querySelectorAll('.wj-grid-row-number[role=gridcell]')]
      .map(({ textContent }) => textContent.trim())
      .filter((text) => text !== '');

    expect(example.querySelector('[aria-expanded=false]')!.textContent).toContain('South');
    expect(numbers).toHaveLength(18);
    expect(numbers.slice(11, 13)).toEqual(['12', '19']);
    expect(numbers.at(-1)).toBe('24');
  });
});
