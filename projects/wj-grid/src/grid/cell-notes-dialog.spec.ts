import { Component, linkedSignal, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid, type WjGridColumn, WjGridNotes } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import { rightClick } from './testing/cell-menu';
import {
  active,
  announcement,
  cell,
  gridElement,
  item,
  keydown,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import {
  CITY,
  type NotesHost,
  note,
  noteButton,
  noteDialog,
  noteField,
  showNotes,
} from './testing/notes-host';
import { type Person, people } from './testing/people';

/* The dialog where a note is read or written (#892, D8, D10). P1 is row 3. */

const PLACE = { rowKey: 1, columnId: 'city' };

/** The component outlives the grid it is of. */
@Component({
  imports: [WjGrid, WjGridNotes],
  template: `
    @if (hasGrid()) {
      <wj-grid ariaLabel="People" [columns]="columns" [rowId]="rowId" [rows]="rows" />
    }
    @if (grid(); as target) {
      <wj-grid-notes editable [for]="target" [notes]="[]" />
    }
  `,
})
class TwoLives {
  readonly hasGrid = signal(true);
  readonly notes = viewChild.required(WjGridNotes);
  readonly rows = people(3);
  readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'city', header: 'City', field: 'city' },
  ];
  readonly rowId = (row: Person): number => row.id;
  private readonly shown = viewChild<WjGrid<Person>>(WjGrid);
  readonly grid = linkedSignal<object | undefined, object | undefined>({
    source: this.shown,
    computation: (now, before) => now ?? before?.value,
  });
}

/** The dialog of a cell, opened with the key. */
async function openNote(
  configure: (host: NotesHost) => void = () => undefined,
  row = 3,
): Promise<{ host: NotesHost }> {
  const { host } = await showNotes((h) => {
    h.editable.set(true);
    h.notes.set([note(1, 'city', 'Check', 'Anna, 2 May')]);
    configure(h);
  });
  cell(row, CITY).focus();
  await settle();
  await press('{Shift>}{F2}{/Shift}');
  return { host };
}

async function click(text: string): Promise<void> {
  noteButton(text)!.click();
  await settle();
}

const status = (): string => noteDialog()!.querySelector('[role="status"]')!.textContent.trim();

const buttons = (): string[] =>
  [...noteDialog()!.querySelectorAll('button')].map((button) => button.textContent.trim());

/** The text of the live region of the grid, once it is written. */
async function announced(text: string): Promise<void> {
  await vi.waitFor(() => expect(announcement()).toContain(text));
}

describe('the dialog of a note (#892, D8)', () => {
  it('has the name of the cell, the text and the byline', async () => {
    await openNote();
    const dialog = noteDialog()!;
    expect(dialog.matches(':modal')).toBe(true);
    const title = document.getElementById(dialog.getAttribute('aria-labelledby')!)!;
    expect(title.textContent.trim()).toBe('City, P1');
    expect(noteField().labels![0].textContent.trim()).toBe('Note');
    const byline = document.getElementById(noteField().getAttribute('aria-describedby')!)!;
    expect(byline.textContent.trim()).toBe('Anna, 2 May');
    expect(active()).toBe(noteField());
    expect(noteField().selectionStart).toBe('Check'.length);
    expect(buttons()).toEqual(['Delete note', 'Cancel', 'Save']);
  });

  it('has nothing to delete, and no byline, for a new note', async () => {
    await openNote(undefined, 2);
    expect(buttons()).toEqual(['Cancel', 'Save']);
    expect(noteField().hasAttribute('aria-describedby')).toBe(false);
  });

  it('is only to be read where the note cannot be written', async () => {
    const { host } = await openNote((h) => h.editable.set(false));
    expect(buttons()).toEqual(['Close']);
    expect(noteField().readOnly).toBe(true);
    await press('{Control>}{Enter}{/Control}');
    expect(noteDialog()).not.toBeNull();
    await click('Close');
    expect(noteDialog()).toBeNull();
    expect(active()).toBe(cell(3, CITY));
    expect(host.changes).toEqual([]);
  });

  it('sends what was written, closed and with the focus back', async () => {
    let dialogThen: unknown = 'not sent';
    let focusThen: unknown;
    const { host } = await openNote((h) => {
      h.onChange = (change) => {
        dialogThen = noteDialog();
        focusThen = active();
        h.changes.push(change);
      };
    });
    await userEvent.keyboard(' again{Enter}and more ');
    await click('Save');
    expect(host.changes).toEqual([{ ...PLACE, text: 'Check again\nand more', previous: 'Check' }]);
    expect(dialogThen).toBeNull();
    expect(focusThen).toBe(cell(3, CITY));
    await announced('Note sent');
  });

  it.each(['Control', 'Meta'])('saves with %s+Enter', async (key) => {
    const { host } = await openNote(undefined, 2);
    await userEvent.keyboard('New');
    keydown({ key: 'Enter', ctrlKey: key === 'Control', metaKey: key === 'Meta' });
    await settle();
    expect(host.changes).toEqual([{ rowKey: 0, columnId: 'city', text: 'New', previous: null }]);
    expect(noteDialog()).toBeNull();
  });

  it('does not save with the key that ends a composition', async () => {
    const { host } = await openNote();
    await userEvent.keyboard(' more');
    keydown({ key: 'Enter', ctrlKey: true, isComposing: true });
    await settle();
    expect(noteDialog()).not.toBeNull();
    expect(host.changes).toEqual([]);
  });

  it('deletes the note, with the button or with a blank text', async () => {
    const { host } = await openNote();
    await click('Delete note');
    expect(noteDialog()).toBeNull();
    await press('{Shift>}{F2}{/Shift}');
    await userEvent.clear(noteField());
    await userEvent.keyboard('  ');
    await click('Save');
    const deleted = { ...PLACE, text: null, previous: 'Check' };
    expect(host.changes).toEqual([deleted, deleted]);
    await announced('Note sent');
  });

  it('sends nothing for a blank text where there was no note', async () => {
    const { host } = await openNote(undefined, 2);
    await userEvent.keyboard('  ');
    await click('Save');
    expect(noteDialog()).toBeNull();
    expect(host.changes).toEqual([]);
  });

  it.each(['Check', ' Check ', 'One\r\nTwo\r\n'])(
    'sends nothing for the same text: %j',
    async (text) => {
      const { host } = await openNote((h) => h.notes.set([note(1, 'city', text)]));
      await userEvent.keyboard(' ');
      await click('Save');
      expect(noteDialog()).toBeNull();
      expect(host.changes).toEqual([]);
    },
  );

  it('gives the previous text as the app wrote it', async () => {
    const { host } = await openNote((h) => h.notes.set([note(1, 'city', ' One\r\nTwo ', 'Anna')]));
    await click('Delete note');
    expect(host.changes[0].previous).toBe(' One\r\nTwo ');
  });

  it('closes with Escape when nothing is written', async () => {
    const { host } = await openNote();
    await press('{Escape}');
    expect(noteDialog()).toBeNull();
    expect(active()).toBe(cell(3, CITY));
    expect(host.changes).toEqual([]);
  });

  it('asks for Escape twice when something is, and again after more', async () => {
    const { host } = await openNote();
    expect(status()).toBe('');
    await userEvent.keyboard(' more');
    await press('{Escape}');
    expect(noteDialog()).not.toBeNull();
    expect(status()).toContain('not saved');
    await userEvent.keyboard('!');
    await settle();
    expect(status()).toBe('');
    await press('{Escape}');
    expect(noteDialog()).not.toBeNull();
    await press('{Escape}');
    expect(noteDialog()).toBeNull();
    expect(host.changes).toEqual([]);
  });

  it('is cancelled at once by its button', async () => {
    const { host } = await openNote();
    await userEvent.keyboard(' more');
    await click('Cancel');
    expect(noteDialog()).toBeNull();
    expect(active()).toBe(cell(3, CITY));
    expect(host.changes).toEqual([]);
  });

  it('keeps Escape from what is around it', async () => {
    await openNote();
    const onKeydown = vi.fn();
    document.addEventListener('keydown', onKeydown);
    keydown({ key: 'Escape' });
    document.removeEventListener('keydown', onKeydown);
    expect(onKeydown).not.toHaveBeenCalled();
  });

  it('shows what was there when it opened, whatever the app does meanwhile', async () => {
    const { host } = await openNote();
    host.notes.set([note(1, 'city', 'Of someone else')]);
    host.visibility.set({ city: false });
    await settle();
    expect(noteField().value).toBe('Check');
    host.rows.set(host.rows().filter(({ id }) => id !== 1));
    host.cards.set(true);
    await settle();
    await userEvent.keyboard(' it');
    await click('Save');
    expect(host.changes).toEqual([{ ...PLACE, text: 'Check it', previous: 'Check' }]);
  });
});

describe('the end of the dialog of a note (#892, D8)', () => {
  it('gives the focus to the active cell when the one it came from is gone', async () => {
    const { host } = await openNote();
    host.rows.set(host.rows().filter(({ id }) => id !== 1));
    await settle();
    await click('Cancel');
    expect(active().dataset['wjGridCell']).toBeDefined();
    expect(gridElement().contains(active())).toBe(true);
  });

  it('gives the focus back after the item of the menu too', async () => {
    await openNote();
    await click('Cancel');
    await rightClick(cell(3, CITY));
    item('Edit note').click();
    await settle();
    await click('Cancel');
    expect(active()).toBe(cell(3, CITY));
  });

  it('gives the focus back to a button of the app', async () => {
    const { host } = await openNote();
    await click('Cancel');
    const button = document.getElementById('outside')!;
    button.focus();
    expect(host.writer().open(PLACE)).toBe(true);
    await settle();
    await click('Save');
    expect(active()).toBe(button);
  });

  it('can be opened again by the app that refuses a text', async () => {
    const { host } = await openNote((h) => {
      h.onChange = (change) => {
        h.changes.push(change);
        h.writer().open(change);
      };
    });
    await userEvent.keyboard(' more');
    await click('Save');
    expect(host.changes).toHaveLength(1);
    expect(noteField().value).toBe('Check');
    expect(active()).toBe(noteField());
    await press('{Escape}');
    expect(noteDialog()).toBeNull();
  });

  it('goes without a change when the component leaves the grid', async () => {
    const { host } = await openNote();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await userEvent.keyboard(' more');
    host.target.set({});
    await settle();
    expect(noteDialog()).toBeNull();
    expect(active()).toBe(cell(3, CITY));
    host.target.set(undefined);
    await settle();
    expect(noteDialog()).toBeNull();
    await press('{Shift>}{F2}{/Shift}');
    expect(noteField().value).toBe('Check');
    host.hasNotes.set(false);
    await settle();
    expect(active()).toBe(cell(3, CITY));
    expect(host.changes).toEqual([]);
  });

  it('goes with the grid', async () => {
    const fixture = TestBed.createComponent(TwoLives);
    useGrid(fixture);
    await settle();
    const notes = fixture.componentInstance.notes();
    expect(notes.open(PLACE)).toBe(true);
    await settle();
    expect(noteDialog()).not.toBeNull();
    fixture.componentInstance.hasGrid.set(false);
    await settle();
    expect(noteDialog()).toBeNull();
    expect(notes.open(PLACE)).toBe(false);
  });
});
