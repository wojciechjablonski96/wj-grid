import type { WjGridNotePlace } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import { TOUCH_HOLD, contextMenu, menuLabels, rightClick, touchDown } from './testing/cell-menu';
import {
  active,
  cell,
  gridElement,
  item,
  keydown,
  nextFrame,
  press,
  settle,
} from './testing/grid-dom';
import { mouseDown, moveTo, middle, release } from './testing/mouse';
import {
  AGE,
  CITY,
  NAME,
  type NotesHost,
  note,
  noteDialog,
  noteField,
  showNotes,
} from './testing/notes-host';

/* How a note is opened to be read, written or deleted (#892, D7). Row `i` is `aria-rowindex` i + 2. */

const NUMBER = 5;

async function focusCell(row: number, column: number): Promise<void> {
  cell(row, column).focus();
  await settle();
}

async function closeDialog(): Promise<void> {
  await press('{Escape}');
  expect(noteDialog()).toBeNull();
}

const canWrite = (host: NotesHost): void => {
  host.editable.set(true);
  host.notes.set([note(1, 'city', 'Check')]);
};

describe('Shift+F2 on a cell (#892, D7)', () => {
  it('opens an empty field for a new note', async () => {
    await showNotes(canWrite);
    await focusCell(2, CITY);
    await press('{Shift>}{F2}{/Shift}');
    expect(noteField().value).toBe('');
    expect(noteField().readOnly).toBe(false);
  });

  it('opens a note to be changed', async () => {
    await showNotes(canWrite);
    await focusCell(3, CITY);
    await press('{Shift>}{F2}{/Shift}');
    expect(noteField().value).toBe('Check');
    expect(noteField().readOnly).toBe(false);
  });

  it('opens a note to be read, and nothing without one, when it cannot be written', async () => {
    await showNotes((h) => h.notes.set([note(1, 'city', 'Check')]));
    await focusCell(3, CITY);
    await press('{Shift>}{F2}{/Shift}');
    expect(noteField().value).toBe('Check');
    expect(noteField().readOnly).toBe(true);
    await closeDialog();
    await focusCell(2, CITY);
    expect(keydown({ key: 'F2', shiftKey: true }).defaultPrevented).toBe(false);
    await settle();
    expect(noteDialog()).toBeNull();
  });

  it('asks the app for each cell', async () => {
    await showNotes((h) => {
      canWrite(h);
      h.editable.set(({ rowKey, columnId }) => rowKey === 1 && columnId === 'name');
    });
    await focusCell(3, CITY);
    await press('{Shift>}{F2}{/Shift}');
    expect(noteField().readOnly).toBe(true);
    await closeDialog();
    await focusCell(3, NAME);
    await press('{Shift>}{F2}{/Shift}');
    expect(noteField().readOnly).toBe(false);
  });

  it.each([{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { shiftKey: false }])(
    'needs Shift alone: %j',
    async (modifiers) => {
      await showNotes(canWrite);
      await focusCell(3, CITY);
      keydown({ key: 'F2', shiftKey: true, ...modifiers });
      await settle();
      expect(noteDialog()).toBeNull();
    },
  );

  it('opens nothing on a header, a pinned row, a control or a full-width row', async () => {
    await showNotes((h) => {
      canWrite(h);
      h.hasControls.set(true);
      h.pinned.set([{ id: 1, name: 'Pinned', age: 1, city: 'Top' }]);
      h.fullWidth.set([2]);
    });
    // The header is row 1, the pinned one 2, and the data begin at 3.
    for (const [row, column] of [
      [1, CITY],
      [2, CITY],
      [3, NUMBER],
      [5, NAME],
    ]) {
      const target =
        row === 5
          ? gridElement().querySelector<HTMLElement>('[data-wj-grid-full-row]')!
          : cell(row, column);
      target.focus();
      await settle();
      keydown({ key: 'F2', shiftKey: true }, target);
      await settle();
      expect(noteDialog(), `row ${row}, column ${column}`).toBeNull();
    }
  });

  it('leaves F2 to the value, and does nothing while it is edited', async () => {
    await showNotes((h) => {
      canWrite(h);
      h.city.set({ editable: true });
    });
    await focusCell(3, CITY);
    await press('{F2}');
    expect(active().tagName).toBe('INPUT');
    await press('{Shift>}{F2}{/Shift}');
    expect(active().tagName).toBe('INPUT');
    expect(noteDialog()).toBeNull();
    await press('{Escape}');
    await press('{Shift>}{F2}{/Shift}');
    expect(noteField().value).toBe('Check');
  });

  it('goes back to the cell from the widgets in it', async () => {
    await showNotes((h) => {
      h.editable.set(true);
      h.hasLinks.set(true);
    });
    await focusCell(3, AGE);
    await press('{Enter}');
    expect(active().tagName).toBe('A');
    await press('{Shift>}{F2}{/Shift}');
    expect(active()).toBe(cell(3, AGE));
    expect(noteDialog()).toBeNull();
  });

  it('is about the cell that is drawn over the active place', async () => {
    const { host } = await showNotes((h) => {
      h.editable.set(true);
      h.city.set({ spanColumns: ({ id }) => (id === 1 ? ['age'] : []) });
    });
    await focusCell(2, AGE);
    await press('{ArrowDown}');
    expect(active()).toBe(cell(3, CITY));
    await press('{Shift>}{F2}{/Shift}');
    await userEvent.keyboard('Wide');
    await press('{Control>}{Enter}{/Control}');
    expect(host.changes).toEqual([{ rowKey: 1, columnId: 'city', text: 'Wide', previous: null }]);
  });

  it('opens nothing on a card, which has no cell to choose', async () => {
    await showNotes((h) => {
      canWrite(h);
      h.cards.set(true);
      h.hasControls.set(true);
    });
    gridElement().querySelector<HTMLElement>('[data-wj-grid-cell]')!.focus();
    await settle();
    keydown({ key: 'F2', shiftKey: true });
    await settle();
    expect(noteDialog()).toBeNull();
  });

  it('waits for the end of a drag', async () => {
    await showNotes((h) => {
      canWrite(h);
      h.cellSelection.set(true);
    });
    mouseDown(cell(3, CITY));
    await moveTo(middle(cell(4, AGE)));
    keydown({ key: 'F2', shiftKey: true });
    await settle();
    expect(noteDialog()).toBeNull();
    await release();
  });
});

describe('the items of a note in the menu of a cell (#892, D7)', () => {
  it.each([
    { editable: true, row: 2, labels: ['Add note'] },
    { editable: true, row: 3, labels: ['Edit note', 'Delete note'] },
    { editable: false, row: 3, labels: ['Show note'] },
  ])('are $labels', async ({ editable, row, labels }) => {
    await showNotes((h) => {
      canWrite(h);
      h.editable.set(editable);
    });
    expect(await rightClick(cell(row, CITY))).toBe(true);
    expect(menuLabels()).toEqual(labels);
    item(labels[0]).click();
    await settle();
    expect(noteField().value).toBe(row === 2 ? '' : 'Check');
  });

  it('say the key, but the one that deletes', async () => {
    await showNotes(canWrite);
    await rightClick(cell(3, CITY));
    expect(item('Edit note').textContent).toContain('Shift+F2');
    expect(item('Delete note').textContent).not.toContain('Shift+F2');
  });

  it('come after "Edit", in one group', async () => {
    await showNotes((h) => {
      canWrite(h);
      h.city.set({ editable: true });
      h.cellMenu.set(true);
    });
    await rightClick(cell(3, CITY));
    expect(menuLabels()).toEqual(['Edit', 'Edit note', 'Delete note']);
    expect(gridElement().querySelectorAll('wj-grid-menu [role=separator]')).toHaveLength(0);
  });

  it('are the only ones without `cellMenu`, and a cell with none keeps the menu of the browser', async () => {
    await showNotes((h) => {
      h.notes.set([note(1, 'city', 'Check')]);
      h.city.set({ editable: true });
      h.cellSelection.set(true);
    });
    await rightClick(cell(3, CITY));
    expect(menuLabels()).toEqual(['Show note']);
    await press('{Escape}');
    expect(await rightClick(cell(2, CITY))).toBe(false);
    expect(menuLabels()).toEqual([]);
  });

  it('are there for a finger that is held', async () => {
    await showNotes((h) => h.notes.set([note(1, 'city', 'Check')]));
    touchDown(cell(3, CITY));
    await new Promise((resolve) => setTimeout(resolve, TOUCH_HOLD));
    await settle();
    expect(menuLabels()).toEqual(['Show note']);
  });

  it('are not there for a finger on a cell with nothing to offer', async () => {
    await showNotes((h) => h.notes.set([note(1, 'city', 'Check')]));
    touchDown(cell(2, CITY));
    await new Promise((resolve) => setTimeout(resolve, TOUCH_HOLD));
    await settle();
    expect(menuLabels()).toEqual([]);
  });

  it('go with the component, as does what a held finger does', async () => {
    const { host } = await showNotes(canWrite);
    expect(gridElement().classList).toContain('has-cell-menu');
    host.hasNotes.set(false);
    await settle();
    expect(gridElement().classList).not.toContain('has-cell-menu');
    expect(await rightClick(cell(3, CITY))).toBe(false);
  });

  it('are not on the number of a row, which a press does not mark', async () => {
    const { host } = await showNotes((h) => {
      canWrite(h);
      h.hasControls.set(true);
      h.cellSelection.set(true);
    });
    expect(await contextMenu(cell(3, NUMBER))).toBe(false);
    expect(gridElement().querySelector('[data-wj-grid-range]')).toBeNull();
    host.cellMenu.set(true);
    await settle();
    await rightClick(cell(3, NUMBER));
    expect(menuLabels()).not.toContain('Edit note');
    expect(menuLabels()).not.toContain('Add note');
  });

  it('leave the menu of a handle as it is', async () => {
    await showNotes((h) => {
      canWrite(h);
      h.hasControls.set(true);
    });
    await rightClick(cell(3, NUMBER - 1));
    expect(menuLabels()).toEqual(['Move row']);
  });

  it('are about the cell of the menu in a range', async () => {
    const { host } = await showNotes((h) => {
      canWrite(h);
      h.cellSelection.set(true);
    });
    await focusCell(2, NAME);
    await press('{Shift>}{ArrowDown}{ArrowRight}{/Shift}');
    await rightClick(cell(3, CITY));
    expect(menuLabels()).toEqual(['Edit note', 'Delete note']);
    item('Delete note').click();
    await settle();
    expect(host.changes).toEqual([{ rowKey: 1, columnId: 'city', text: null, previous: 'Check' }]);
  });

  it('delete at once the note that was there when the menu opened', async () => {
    const { host } = await showNotes(canWrite);
    await rightClick(cell(3, CITY));
    host.notes.set([note(1, 'city', 'Of someone else')]);
    await settle();
    item('Delete note').click();
    await settle();
    expect(noteDialog()).toBeNull();
    expect(host.changes).toEqual([{ rowKey: 1, columnId: 'city', text: null, previous: 'Check' }]);
    expect(active()).toBe(cell(3, CITY));
  });

  it('are not in the menu of a card', async () => {
    await showNotes((h) => {
      canWrite(h);
      h.cards.set(true);
      h.hasControls.set(true);
    });
    await rightClick(gridElement().querySelector<HTMLElement>('[data-wj-grid-cell]')!);
    expect(menuLabels()).not.toContain('Edit note');
    expect(menuLabels()).not.toContain('Add note');
  });
});

describe('open of wj-grid-notes (#892, D7)', () => {
  const open = async (host: NotesHost, rowKey: unknown, columnId: string): Promise<boolean> => {
    const isOpen = host.writer().open({ rowKey, columnId });
    await settle();
    expect(noteDialog() !== null).toBe(isOpen);
    return isOpen;
  };

  it('keeps the dialogs of the grid closed while its own is open (#991)', async () => {
    const { host } = await showNotes((h) => {
      canWrite(h);
      h.city.set({ hideable: true, filterable: true });
    });
    expect(await open(host, 1, 'city')).toBe(true);
    host.api.openColumnChooser();
    host.api.openColumnFilter('city');
    await settle();
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1);
  });

  it('opens the note of a row that is filtered out', async () => {
    const { host } = await showNotes((h) => {
      canWrite(h);
      h.search.set('P2');
    });
    expect(gridElement().textContent).not.toContain('P1');
    expect(await open(host, 1, 'city')).toBe(true);
    expect(noteField().value).toBe('Check');
  });

  it('opens the note of a hidden column', async () => {
    const { host } = await showNotes((h) => {
      canWrite(h);
      h.visibility.set({ city: false });
    });
    expect(await open(host, 1, 'city')).toBe(true);
  });

  it('opens a note in cards', async () => {
    const { host } = await showNotes((h) => {
      canWrite(h);
      h.cards.set(true);
    });
    expect(await open(host, 1, 'city')).toBe(true);
  });

  it.each([
    { rowKey: 9, columnId: 'city', of: 'a row that is not here' },
    { rowKey: 1, columnId: 'none', of: 'a column that is not here' },
    { rowKey: 1, columnId: 'number', of: 'a column of the grid' },
    { rowKey: 2, columnId: 'city', of: 'a full-width row' },
    { rowKey: 7, columnId: 'city', of: 'a pinned row' },
  ])('opens nothing for $of', async ({ rowKey, columnId }) => {
    const { host } = await showNotes((h) => {
      canWrite(h);
      h.hasControls.set(true);
      h.fullWidth.set([2]);
      h.pinned.set([{ id: 7, name: 'Pinned', age: 1, city: 'Top' }]);
    });
    expect(await open(host, rowKey, columnId)).toBe(false);
  });

  it('asks the app only about cells that are there', async () => {
    const asked: WjGridNotePlace[] = [];
    const { host } = await showNotes((h) => {
      h.hasControls.set(true);
      h.editable.set((place) => asked.push(place) > 0);
    });
    asked.length = 0;
    expect(await open(host, 9, 'city')).toBe(false);
    expect(await open(host, 1, 'number')).toBe(false);
    expect(asked).toEqual([]);
  });

  it('opens nothing where there is nothing to read, or a dialog is open', async () => {
    const { host } = await showNotes((h) => h.notes.set([note(1, 'city', 'Check')]));
    expect(await open(host, 0, 'city')).toBe(false);
    expect(await open(host, 1, 'city')).toBe(true);
    expect(host.writer().open({ rowKey: 1, columnId: 'city' })).toBe(false);
  });

  it('opens nothing without a grid, and for a second component', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { host } = await showNotes((h) => {
      canWrite(h);
      h.hasSecond.set(true);
      h.target.set({});
    });
    expect(await open(host, 1, 'city')).toBe(false);
    host.target.set(undefined);
    await settle();
    expect(await open(host, 1, 'city')).toBe(false);
    host.hasSecond.set(false);
    await nextFrame();
  });
});

describe('a note on a row that is being edited (#281, #892)', () => {
  const change = async (): Promise<NotesHost> => {
    const { host } = await showNotes((h) => {
      canWrite(h);
      h.rowEditing.set(true);
      h.city.set({ editable: true });
    });
    await focusCell(3, CITY);
    await press('Rome{Tab}');
    expect(active().closest('[role=row]')).toBe(cell(3, CITY).closest('[role=row]'));
    return host;
  };

  it('does not end the row, whether it is saved or not', async () => {
    const host = await change();
    await press('{Shift>}{F2}{/Shift}');
    expect(active()).toBe(noteField());
    await closeDialog();
    await press('{Shift>}{F2}{/Shift}');
    await userEvent.keyboard('Why');
    await press('{Control>}{Enter}{/Control}');
    expect(host.changes).toHaveLength(1);
    expect(host.ended).toEqual([]);
    await focusCell(2, CITY);
    expect(host.ended).toEqual([1]);
  });

  it('does not end the row from the menu', async () => {
    const host = await change();
    await rightClick(cell(3, CITY));
    await userEvent.click(item('Edit note'));
    await settle();
    expect(active()).toBe(noteField());
    await closeDialog();
    expect(host.ended).toEqual([]);
  });
});
