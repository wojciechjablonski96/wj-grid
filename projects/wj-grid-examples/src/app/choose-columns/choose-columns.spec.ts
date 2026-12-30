import { TestBed } from '@angular/core/testing';

import { ChooseColumns } from './choose-columns';

describe('ChooseColumns', () => {
  it('opens the list of the columns from its button', async () => {
    const fixture = TestBed.createComponent(ChooseColumns);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;

    example.querySelector<HTMLButtonElement>('.example-bar button')!.click();
    await fixture.whenStable();

    const dialog = example.querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    expect(dialog.querySelectorAll('.handle')).toHaveLength(7);
  });
});
