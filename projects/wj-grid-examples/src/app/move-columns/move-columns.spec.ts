import { TestBed } from '@angular/core/testing';

import { MoveColumns } from './move-columns';

describe('MoveColumns', () => {
  it('puts the columns back in their first order', async () => {
    const fixture = TestBed.createComponent(MoveColumns);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;
    const headers = () =>
      [...example.querySelectorAll('[role=columnheader]')].map((header) =>
        header.textContent.trim(),
      );
    const first = headers();

    fixture.componentInstance['order'].set(['hours', 'name', 'role', 'hired']);
    await fixture.whenStable();
    expect(headers()).not.toEqual(first);

    example.querySelector<HTMLButtonElement>('.example-bar button')!.click();
    await fixture.whenStable();
    expect(headers()).toEqual(first);
  });
});
