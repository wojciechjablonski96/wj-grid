import { TestBed } from '@angular/core/testing';

import { Sort } from './sort';

describe('Sort', () => {
  it('starts by role, then with the newest first', async () => {
    const fixture = TestBed.createComponent(Sort);
    await fixture.whenStable();

    const names = (fixture.nativeElement as HTMLElement).querySelectorAll('[role=rowheader]');
    expect(Array.from(names, (name) => name.textContent.trim())).toEqual([
      'Amara Osei',
      'Élodie Bernard',
      'Farid Nassar',
      'Bruno Keller',
      'Chloé Martin',
      'Hugo Almeida',
      'Greta Lindqvist',
      'Dario Fontana',
    ]);
  });
});
