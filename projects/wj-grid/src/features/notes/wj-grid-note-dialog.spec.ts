import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import { type OpenNote, WjGridNoteDialog } from './wj-grid-note-dialog';

const NOTE: OpenNote = {
  place: { rowKey: 1, columnId: 'city' },
  name: 'City, Anna',
  text: 'Moved\r\nin May',
  byline: '',
  canEdit: true,
};

let fixture: ComponentFixture<WjGridNoteDialog>;
let events: (string | null)[];
let before: HTMLButtonElement;

beforeEach(() => {
  events = [];
  before = document.createElement('button');
  document.body.append(before);
  before.focus();
});

afterEach(() => before.remove());

async function show(note: Partial<OpenNote> = {}): Promise<void> {
  fixture = TestBed.createComponent(WjGridNoteDialog);
  fixture.componentRef.setInput('note', { ...NOTE, ...note });
  fixture.componentRef.setInput('port', {
    intl: { texts: signal(WJ_GRID_EN.texts) },
    focusCell: () => events.push('focusCell'),
  });
  fixture.componentInstance.saved.subscribe((text) => events.push(text));
  fixture.componentInstance.closed.subscribe(() => events.push('closed'));
  await fixture.whenStable();
}

const part = <E extends HTMLElement>(selector: string): E =>
  (fixture.nativeElement as HTMLElement).querySelector<E>(selector)!;

function write(text: string): void {
  const field = part<HTMLTextAreaElement>('textarea');
  field.value = text;
  field.dispatchEvent(new Event('input'));
}

const submit = (): void => part<HTMLButtonElement>('[type="submit"]').click();

function keydown(init: KeyboardEventInit): void {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  part('textarea').dispatchEvent(event);
}

describe('WjGridNoteDialog', () => {
  it('takes the line breaks of the browser for no change', async () => {
    await show();
    submit();
    expect(events).toEqual(['closed']);
  });

  it('gives the new text once it is closed, with the focus back', async () => {
    await show();
    write('  Moved in June ');
    submit();
    expect(events).toEqual(['Moved in June']);
    expect(part<HTMLDialogElement>('dialog').open).toBe(false);
    expect(document.activeElement).toBe(before);
  });

  it('saves nothing with the Enter that ends a composition', async () => {
    await show();
    write('Moved in June');
    keydown({ key: 'Enter', ctrlKey: true, isComposing: true });
    expect(events).toEqual([]);
    keydown({ key: 'Enter', metaKey: true });
    expect(events).toEqual(['Moved in June']);
  });

  it('gives the focus to the active cell when what had it is gone', async () => {
    await show();
    before.remove();
    submit();
    expect(events).toEqual(['focusCell', 'closed']);
  });

  it('keeps its submit and its Escape from the page around', async () => {
    const heard: string[] = [];
    await show();
    const host = fixture.nativeElement as HTMLElement;
    host.addEventListener('submit', () => heard.push('submit'));
    host.addEventListener('keydown', ({ key }) => heard.push(key));
    keydown({ key: 'Escape' });
    keydown({ key: 'a' });
    submit();
    expect(heard).toEqual(['a']);
  });

  it('brings into view that the note is not saved, where the dialog scrolls', async () => {
    await show();
    const form = part('form');
    form.style.blockSize = '8rem';
    write('Moved in June');
    part('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    await fixture.whenStable();
    const status = part('[role="status"]').getBoundingClientRect();
    expect(status.height).toBeGreaterThan(0);
    expect(status.bottom).toBeLessThanOrEqual(form.getBoundingClientRect().bottom + 0.5);
  });

  it('gives the focus back when it is destroyed open', async () => {
    await show();
    fixture.destroy();
    expect(document.activeElement).toBe(before);
    expect(events).toEqual([]);
  });
});
