import { TestBed } from '@angular/core/testing';

import { Cards } from './cards';

describe('Cards', () => {
  it('shows cards with their sort control while narrow, and a table while wide', async () => {
    const fixture = TestBed.createComponent(Cards);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;
    Object.assign(example.style, { display: 'block', width: '40rem' });
    const hasSortControl = () =>
      example.querySelector<HTMLElement>('wj-grid-sort-control')!.offsetHeight > 0;
    const hasHeaders = () => example.querySelector('[role=columnheader]') !== null;
    expect([hasSortControl(), hasHeaders()]).toEqual([true, false]);

    example.querySelector('button')!.click();

    await expect.poll(hasHeaders).toBe(true);
    expect(hasSortControl()).toBe(false);
  });
});
