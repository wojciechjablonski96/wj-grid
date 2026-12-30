import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { Find } from './find';

describe('Find', () => {
  let fixture: ComponentFixture<Find>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Find);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('goes to a match on another page', async () => {
    const find = example.querySelector('wj-grid-find')!;
    fixture.componentInstance['text'].set('Hazel 25');
    await fixture.whenStable();
    expect(find.textContent).toContain('2 matches');

    find.querySelector<HTMLButtonElement>('button[aria-label="Next match"]')!.click();
    await fixture.whenStable();

    expect(find.textContent).toContain('1 of 2');
    expect(example.querySelector('[data-wj-grid-find~=current]')!.textContent).toContain(
      'Hazel 25',
    );
    expect(example.querySelector('wj-grid-paginator')!.textContent).toContain('21–30 of 312');
  });
});
