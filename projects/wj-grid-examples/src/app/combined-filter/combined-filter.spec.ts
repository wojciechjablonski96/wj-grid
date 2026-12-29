import { TestBed } from '@angular/core/testing';

import { CombinedFilter } from './combined-filter';

describe('CombinedFilter', () => {
  it('starts with who leads, or was hired since 2020 for 36 hours or less', async () => {
    const fixture = TestBed.createComponent(CombinedFilter);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;

    const names = [...example.querySelectorAll('[role=rowheader]')].map((cell) =>
      cell.textContent.trim(),
    );
    expect(names).toEqual([
      'Amara Osei',
      'Dario Fontana',
      'Élodie Bernard',
      'Farid Nassar',
      'Greta Lindqvist',
    ]);
  });
});
