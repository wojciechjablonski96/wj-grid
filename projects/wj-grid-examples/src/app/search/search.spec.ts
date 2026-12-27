import { TestBed } from '@angular/core/testing';

import { Search } from './search';

describe('Search', () => {
  it('leaves out who does not work full time, and says how many are left', async () => {
    const fixture = TestBed.createComponent(Search);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;

    example.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    await fixture.whenStable();

    expect(example.querySelector('[role=status]')!.textContent).toContain('6 of 8');
    expect(example.textContent).not.toContain('Farid Nassar');
  });
});
