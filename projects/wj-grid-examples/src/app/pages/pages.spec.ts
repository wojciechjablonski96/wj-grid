import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { Pages } from './pages';

describe('Pages', () => {
  let fixture: ComponentFixture<Pages>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Pages);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('shows the next ten orders', async () => {
    const paginator = example.querySelector('wj-grid-paginator')!;
    expect(paginator.textContent).toContain('1–10 of 312');

    paginator.querySelector<HTMLButtonElement>('button[aria-label="Next page"]')!.click();
    await fixture.whenStable();

    expect(paginator.textContent).toContain('11–20 of 312');
    expect(example.querySelector('[role=rowheader]')!.textContent).toContain('Hazel 11');
  });
});
