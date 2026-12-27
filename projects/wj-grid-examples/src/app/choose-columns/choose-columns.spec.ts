import { TestBed } from '@angular/core/testing';

import { ChooseColumns } from './choose-columns';

describe('ChooseColumns', () => {
  it('opens the list of the columns from its button', async () => {
    const fixture = TestBed.createComponent(ChooseColumns);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;

    example.querySelector<HTMLButtonElement>('p button')!.click();
    await fixture.whenStable();

    expect(example.querySelector('dialog')!.open).toBe(true);
  });
});
