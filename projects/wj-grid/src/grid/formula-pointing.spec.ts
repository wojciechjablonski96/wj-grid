import { userEvent } from 'vitest/browser';
import { COSTS, type FormulasHost, cellOf, showFormulas } from './testing/formulas-host';
import { active, cell, gridElement, headerCell, press, settle } from './testing/grid-dom';
import { mouseDown, moveTo, middle, release } from './testing/mouse';

/* A press on a cell while a formula is written (#887, D20). Row `i` of the data is `aria-rowindex` `i + 2`. */

let host: FormulasHost;

async function show(configure: (host: FormulasHost) => void = () => undefined): Promise<void> {
  ({ host } = await showFormulas(configure));
}

const area = (): HTMLTextAreaElement | null => gridElement().querySelector('textarea');

/**
 * Opens the field on the total of a row, with a text in it. It covers the rows just under the cell,
 * so a real click goes to that row or above.
 */
async function writing(text: string, ariaRowIndex = 2): Promise<HTMLTextAreaElement> {
  cellOf('Total', ariaRowIndex).focus();
  await press('=');
  const field = area()!;
  await userEvent.fill(field, text);
  await settle();
  return field;
}

/** A whole click, as the browser sends it. */
async function click(target: Element): Promise<void> {
  await userEvent.click(target);
  await settle();
}

const selected = (): number => gridElement().querySelectorAll('[aria-selected="true"]').length;

describe('a press on a cell writes its reference (#887, D20)', () => {
  it('of the same row, and of another one', async () => {
    await show();
    const field = await writing('=', 5);
    await click(cellOf('Price', 5));
    expect(field.value).toBe('=[Price]');
    await press(' * ');
    await click(cellOf('Quantity', 3));
    expect(field.value).toBe('=[Price] * [Quantity]2');
    expect(active()).toBe(field);
    await press('{Enter}');
    expect(host.lastChange()).toMatchObject({ value: '=[price] * [quantity]"R-2"' });
  });

  it('again, in place of the one before', async () => {
    await show();
    const field = await writing('=', 5);
    await click(cellOf('Price', 2));
    await userEvent.dblClick(cellOf('Quantity', 4));
    expect(field.value).toBe('=[Quantity]3');
    expect(area()).toBe(field);
  });

  it('for a range: a press, a colon and a press', async () => {
    await show();
    const field = await writing('=SUM(', 5);
    await click(cellOf('Price', 2));
    await press(':');
    await click(cellOf('Price', 4));
    await press(')');
    expect(field.value).toBe('=SUM([Price]1:[Price]3)');
    await press('{Enter}');
    expect(host.lastChange()).toMatchObject({ value: '=SUM([price]"R-1":[price]"R-3")' });
  });

  it('by the number of the sheet, in a sorted view', async () => {
    await show((created) => created.sort.set([{ columnId: 'quantity', direction: 'asc' }]));
    const field = await writing('=', 5);
    // The rows are 4, 1, 3 and 2.
    await click(cellOf('Price', 4));
    expect(field.value).toBe('=[Price]3');
  });

  it('in place of the part that is wrong', async () => {
    await show();
    const field = await writing('=[Prise] * 2');
    await press('{Enter}');
    expect([field.selectionStart, field.selectionEnd]).toEqual([1, 8]);
    await click(cellOf('Price', 2));
    expect(field.value).toBe('=[Price] * 2');
  });

  it('of a pinned row that is one of the rows', async () => {
    await show((created) => created.pinned.set([COSTS[2]]));
    const field = await writing('=');
    await click(cellOf('Price', 6));
    expect(field.value).toBe('=[Price]3');
  });

  it('and leaves people their Ctrl+Z', async () => {
    await show();
    const field = await writing('=', 5);
    await press('1+');
    await click(cellOf('Price', 2));
    expect(field.value).toBe('=1+[Price]1');
    await press('{Control>}z{/Control}');
    expect(field.value).toBe('=1+');
    await click(cellOf('Price', 3));
    expect(field.value).toBe('=1+[Price]2');
  });

  it('with the commands of its own document, when the grid is in another one', async () => {
    await show();
    const grid = gridElement();
    const frame = document.createElement('iframe');
    document.body.append(frame);
    try {
      const page = frame.contentDocument!;
      page.body.append(grid);
      const cellAt = (row: number, column: number): HTMLElement =>
        grid.querySelector(`[aria-rowindex="${row}"] [data-col="${column}"]`)!;
      cellAt(5, 5).focus();
      cellAt(5, 5).dispatchEvent(
        new KeyboardEvent('keydown', { key: '=', bubbles: true, cancelable: true }),
      );
      await settle();
      const field = grid.querySelector('textarea')!;
      field.focus();
      expect(field.matches(':focus')).toBe(true);
      field.value = '=1+';
      field.dispatchEvent(new Event('input', { bubbles: true }));
      const ofMainPage = vi.spyOn(document, 'execCommand');
      mouseDown(cellAt(2, 3));
      expect(field.value).toBe('=1+[Price]1');
      expect(ofMainPage).not.toHaveBeenCalled();
      page.execCommand('undo');
      expect(field.value).toBe('=1+');
    } finally {
      frame.remove();
    }
  });

  it('and selects, marks and sorts nothing', async () => {
    await show();
    const field = await writing('=');
    const before = selected();
    mouseDown(cellOf('Price', 2));
    await moveTo(middle(cellOf('Quantity', 4)));
    await release();
    expect(field.value).toBe('=[Price]');
    expect(selected()).toBe(before);
    expect(active()).toBe(field);
  });
});

describe('a press ends the editing (#887, D20)', () => {
  it('where no value can come', async () => {
    await show();
    await writing('=[Price] * 3', 5);
    await click(cellOf('Quantity', 3));
    expect(area()).toBeNull();
    expect(host.lastChange()).toMatchObject({ value: '=[price] * 3' });
    expect(active()).toBe(cellOf('Quantity', 3));
  });

  it('on a cell that has no name in a formula', async () => {
    const DOUBLE = { id: 'double', header: 'Double', expression: '[price] * 2' };
    await show((created) => created.calculated.set([DOUBLE]));
    const rowNumber = (): HTMLElement => cell(3, 0);
    for (const target of [rowNumber, () => cellOf('Double', 3)]) {
      await writing('=', 5);
      await click(target());
      expect(area()).toBeNull();
    }
    expect(host.changes).toEqual([]);
  });

  it('on a pinned row that is none of the rows', async () => {
    await show((created) => created.pinned.set([{ ...COSTS[2], id: 'all' }]));
    await writing('=');
    await click(cellOf('Price', 6));
    expect(area()).toBeNull();
  });

  it('on a header, and on a row of a group', async () => {
    await show((created) => created.groupBy.set(['item']));
    await writing('=', 3);
    await click(cell(2, 1));
    expect(area()).toBeNull();
    await writing('=', 3);
    await click(headerCell('Quantity'));
    expect(area()).toBeNull();
  });

  it('with another button of the mouse', async () => {
    await show();
    const field = await writing('=');
    const down = mouseDown(cellOf('Price', 2), { button: 2, buttons: 2 });
    expect(down.defaultPrevented).toBe(false);
    expect(field.value).toBe('=');
  });

  it('in a field that is not for a formula', async () => {
    await show();
    cellOf('Price', 2).focus();
    await press('{F2}');
    await click(cellOf('Quantity', 3));
    expect(gridElement().querySelector('input[type="text"], textarea')).toBeNull();
    expect(active()).toBe(cellOf('Quantity', 3));
  });
});

describe('the open field leaves its row free (#887, D20)', () => {
  it.each([2, 5])('in the row at %i', async (ariaRowIndex) => {
    await show();
    const field = await writing('=', ariaRowIndex);
    const row = cellOf('Total', ariaRowIndex).getBoundingClientRect();
    const panel = field.closest('[popover]')!.getBoundingClientRect();
    expect(panel.top >= row.bottom - 1 || panel.bottom <= row.top + 1).toBe(true);
  });
});

describe('the open field stays in view while the grid scrolls (#887, D15)', () => {
  const MANY = Array.from({ length: 100 }, (_, at) => ({ ...COSTS[0], id: `M-${at + 1}` }));
  const panelOf = (field: Element): DOMRect => field.closest('[popover]')!.getBoundingClientRect();

  async function scrollTo(top: number): Promise<void> {
    gridElement().scrollTop = top;
    await settle();
  }

  it('at the top of the grid, for the end of a range far below', async () => {
    await show((created) => created.rows.set(MANY));
    const field = await writing('=SUM(', 5);
    await click(cellOf('Price', 2));
    await press(':');
    await scrollTo(1200);
    expect(panelOf(field).top).toBeCloseTo(gridElement().getBoundingClientRect().top, 0);
    await click(cellOf('Price', 34));
    expect(field.value).toBe('=SUM([Price]1:[Price]33');
    expect(active()).toBe(field);
  });

  it('at the bottom of the grid, for the rows above', async () => {
    await show((created) => created.rows.set(MANY));
    await scrollTo(1200);
    const field = await writing('=', 34);
    await scrollTo(0);
    const { top, bottom } = panelOf(field);
    const edge = gridElement().getBoundingClientRect().bottom;
    expect(Math.min(Math.abs(top - edge), Math.abs(bottom - edge))).toBeLessThan(1);
    await click(cellOf('Price', 3));
    expect(field.value).toBe('=[Price]2');
  });
});

describe('a press on what is in a cell (#887, D20)', () => {
  it('on the field itself moves its cursor', async () => {
    await show();
    const field = await writing('=');
    expect(mouseDown(field).defaultPrevented).toBe(false);
    expect(field.value).toBe('=');
  });

  it('on the button of a row in a tree opens the row, as ever', async () => {
    await show((created) => {
      created.rows.set(COSTS.map((row, at) => (at === 3 ? { ...row, parent: 'R-1' } : row)));
      created.parentId.set((row) => row.parent);
    });
    await writing('=');
    const parent = (): Element =>
      gridElement().querySelector('[data-wj-grid-cell][aria-expanded]')!;
    expect(parent().getAttribute('aria-expanded')).toBe('true');
    await click(gridElement().querySelector('[data-wj-grid-tree-toggle]')!);
    expect(area()).toBeNull();
    expect(parent().getAttribute('aria-expanded')).toBe('false');
  });
});
