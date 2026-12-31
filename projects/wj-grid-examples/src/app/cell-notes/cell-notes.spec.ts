import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { CellNotes } from './cell-notes';

describe('CellNotes', () => {
  let fixture: ComponentFixture<CellNotes>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(CellNotes);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  const role = (name: string): HTMLElement =>
    [...example.querySelectorAll<HTMLElement>('[role=row]')]
      .find((row) => row.textContent.includes(name))!
      .querySelector<HTMLElement>('[aria-colindex="2"]')!;

  const noteOf = (name: string): string | null | undefined =>
    role(name).querySelector('[role=img]')?.getAttribute('aria-label');

  it('shows the note that was written', async () => {
    expect(noteOf('Amara Osei')).toContain('Leads both teams');
    expect(noteOf('Bruno Keller')).toBeUndefined();

    role('Bruno Keller').focus();
    const key = { key: 'F2', shiftKey: true, bubbles: true };
    role('Bruno Keller').dispatchEvent(new KeyboardEvent('keydown', key));
    await fixture.whenStable();
    example.querySelector<HTMLTextAreaElement>('dialog textarea')!.value = 'On leave in July.';
    example.querySelector<HTMLButtonElement>('dialog [type=submit]')!.click();
    await fixture.whenStable();

    expect(noteOf('Bruno Keller')).toContain('On leave in July.');
  });
});
