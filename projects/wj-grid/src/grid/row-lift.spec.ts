import { TestBed } from '@angular/core/testing';
import { cell, gridElement, pointerOn, press, settle, useGrid } from './testing/grid-dom';
import { MOUSE, middle, mouseDown, moveTo, release } from './testing/mouse';
import {
  RowsHost,
  grabRow,
  handleOf,
  heightOn,
  label,
  lifted,
  line,
  manyTasks,
  rowOf,
  settleFrames,
  tasks,
  topOf,
} from './testing/row-dragging';
import { finishTransitions } from './testing/transitions';

/* A dragged row follows the pointer, and the others make room (#947, D5 to D7 and D9). */

let host: RowsHost;

async function setUp(configure: (h: RowsHost) => void = () => undefined): Promise<void> {
  const fixture = TestBed.createComponent(RowsHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

/** Where the rows are seen when nothing is on its way. */
function topsOf(ids: string): number[] {
  finishTransitions();
  return Array.from(ids, (id) => topOf(rowOf(id)));
}

function expectTops(ids: string, tops: readonly number[]): void {
  topsOf(ids).forEach((top, index) => expect(top).toBeCloseTo(tops[index], 0));
}

describe('WjGrid row drag: the held row (#947, D6)', () => {
  it('is under the pointer, where it was pressed, and never moves sideways', async () => {
    await setUp();
    const row = rowOf('b');
    const { left } = row.getBoundingClientRect();
    const grabbed = middle(handleOf('b')).clientY - topOf(row);
    const y = heightOn(rowOf('d'), 'upper');

    const { clientX } = await grabRow('b', y);

    expect(lifted()).toEqual([row]);
    expect(topOf(row)).toBeCloseTo(y - grabbed, 0);
    await moveTo({ clientX: clientX + 80, clientY: y + 5 });
    expect(topOf(row)).toBeCloseTo(y + 5 - grabbed, 0);
    expect(row.getBoundingClientRect().left).toBeCloseTo(left, 0);
  });

  it('hides what is under it, with no text dimmed', async () => {
    await setUp((h) => {
      h.selection.set('multiple');
      h.selected.set(['b']);
    });
    await grabRow('b', heightOn(rowOf('c'), 'lower'));
    const style = getComputedStyle(rowOf('b'));
    const [tint, base] = [style.backgroundImage, style.backgroundColor];
    expect(tint).toContain('linear-gradient');
    expect(base).not.toMatch(/^(transparent|rgba\(.*, 0(\.\d+)?\))$/);
    expect(style.color).toBe(getComputedStyle(rowOf('a')).color);
    expect(style.opacity).toBe('1');
    expect(style.boxShadow).not.toBe('none');
  });

  it('says a value it has in common with the rows above (#288)', async () => {
    await setUp((h) => {
      h.rows.update((rows) => rows.map((row) => ({ ...row, team: 'X' })));
      h.columns.update(([handle, id, team]) => [handle, id, { ...team, spanRows: true }]);
    });
    const value = rowOf('b').querySelector<HTMLElement>('.run-value')!;
    expect(getComputedStyle(value).opacity).toBe('0');
    await grabRow('b', heightOn(rowOf('d'), 'lower'));
    expect(getComputedStyle(value).opacity).toBe('1');
    await release();
  });

  it('stays between the header and the pinned rows', async () => {
    await setUp((h) => {
      h.rows.set(manyTasks(40));
      h.top.set([{ id: 'top', team: '' }]);
      h.bottom.set([{ id: 'bottom', team: '' }]);
    });
    const grid = gridElement();
    const [first, last] = Array.from(grid.querySelectorAll('.pinned-row')).map((row) =>
      row.getBoundingClientRect(),
    );
    const { clientX } = await grabRow('n3', heightOn(rowOf('n2'), 'lower'));

    await moveTo({ clientX, clientY: first.top });
    expect(topOf(rowOf('n3'))).toBeGreaterThan(first.bottom - 1);
    await moveTo({ clientX, clientY: last.bottom });
    expect(rowOf('n3').getBoundingClientRect().bottom).toBeLessThan(last.top + 1);
  });

  it('stays above the pinned rows that come right after a few rows', async () => {
    await setUp((h) => h.bottom.set([{ id: 'bottom', team: '' }]));
    const { top } = gridElement().querySelector('.pinned-row')!.getBoundingClientRect();
    await grabRow('b', gridElement().getBoundingClientRect().bottom - 5);
    expect(rowOf('b').getBoundingClientRect().bottom).toBeLessThan(top + 1);
  });

  it('keeps the top of one higher than the view at the top of it', async () => {
    await setUp((h) => h.rowMinHeight.set(({ id }) => (id === 'b' ? 30 : 2.5)));
    const { bottom } = gridElement().querySelector('.header')!.getBoundingClientRect();
    await grabRow('b', gridElement().getBoundingClientRect().bottom - 5);
    expect(topOf(rowOf('b'))).toBeCloseTo(bottom, 0);
  });

  it('lets the grid come back to its end when the content stuck out for a moment (#960)', async () => {
    await setUp((h) => h.rows.set(manyTasks(40)));
    const grid = gridElement();
    grid.scrollTop = grid.scrollHeight;
    await settleFrames();
    const end = grid.scrollTop;
    await grabRow('n38', grid.getBoundingClientRect().bottom - 5);
    const taller = document.createElement('div');
    taller.style.cssText = `position: absolute; inset-inline-start: 0; inline-size: 1px;
      inset-block-start: ${grid.scrollHeight}px; block-size: 40px`;
    grid.append(taller);
    await expect.poll(() => grid.scrollTop).toBeGreaterThan(end + 20);

    taller.remove();

    await settleFrames();
    expect(grid.scrollTop).toBeCloseTo(end, 0);
  });

  it('does not scroll the grid past its end with a row higher than the view (#960)', async () => {
    await setUp((h) => {
      h.rows.set(manyTasks(12));
      h.rowMinHeight.set(({ id }) => (id === 'n2' ? 40 : 2.5));
    });
    const grid = gridElement();
    const height = grid.scrollHeight;
    await grabRow('n2', grid.getBoundingClientRect().bottom - 5);
    for (let turn = 0; turn < 40; turn++) {
      await settleFrames();
    }
    expect(grid.scrollHeight).toBe(height);
  });

  it('follows the pointer below a few rows, with nothing more to scroll (#960)', async () => {
    await setUp();
    const grid = gridElement();
    const { scrollHeight } = grid;
    const last = Array.from(grid.querySelectorAll('.sizer > [role=row]')).at(-1)!;
    const end = last.getBoundingClientRect().bottom;
    const { bottom } = grid.getBoundingClientRect();
    expect(bottom - end).toBeGreaterThan(40);

    await grabRow('b', bottom - 5);

    expect(rowOf('b').getBoundingClientRect().bottom).toBeGreaterThan(end + 20);
    expect(grid.scrollHeight).toBe(scrollHeight);
  });

  it('takes its open detail along', async () => {
    await setUp((h) => h.hasDetails.set(true));
    cell(3, 1).querySelector<HTMLElement>('[data-wj-grid-detail-toggle]')!.click();
    await settleFrames();
    const detail = gridElement().querySelector<HTMLElement>('.row-detail')!;
    const below = topOf(detail) - topOf(rowOf('b'));

    await grabRow('b', middle(handleOf('b')).clientY - 20);

    expect(lifted()).toEqual([rowOf('b'), detail]);
    expect(topOf(detail) - topOf(rowOf('b'))).toBeCloseTo(below, 0);
  });

  it('is under the pointer after a scroll that took it away, and back', async () => {
    await setUp((h) => h.rows.set(manyTasks(200)));
    const { clientX } = await grabRow('n2', heightOn(rowOf('n4'), 'upper'));
    const seen = topOf(rowOf('n2'));
    for (const top of [2400, 0]) {
      gridElement().scrollTop = top;
      await settleFrames();
      expect(topOf(rowOf('n2'))).toBeCloseTo(seen, 0);
    }
    await moveTo({ clientX, clientY: seen + 60 });
    expect(lifted()).toEqual([rowOf('n2')]);
  });

  it('stays under the pointer when rows come above it', async () => {
    await setUp();
    await grabRow('b', heightOn(rowOf('c'), 'lower'));
    const seen = topOf(rowOf('b'));
    host.rows.update((rows) => [...tasks('xy'), ...rows]);
    await settle();
    expect(topOf(rowOf('b'))).toBeCloseTo(seen, 0);
  });

  it('follows a finger and a pen', async () => {
    await setUp();
    for (const [pointerType, pointerId] of [
      ['touch', 7],
      ['pen', 8],
    ] as const) {
      const of = { pointerId, pointerType, isPrimary: true, bubbles: true, buttons: 1 };
      const at = middle(handleOf('b'));
      pointerOn(handleOf('b'), 'pointerdown', { ...of, ...at });
      pointerOn(document.body, 'pointermove', { ...of, ...at, clientY: at.clientY + 30 });
      await settleFrames();
      expect(lifted()).toEqual([rowOf('b')]);
      pointerOn(document.body, 'pointercancel', { ...of, buttons: 0 });
      await settle();
    }
  });

  it('is a card in cards', async () => {
    await setUp((h) => h.cards.set(true));
    const rows = gridElement().querySelectorAll<HTMLElement>('.sizer > .row');
    const handle = rows[0].querySelector<HTMLElement>('[data-wj-grid-row-handle]')!;
    const at = middle(handle);
    mouseDown(handle);
    await moveTo({ ...at, clientY: at.clientY + 40 });
    expect(lifted()).toEqual([rows[0]]);
  });

  it('leaves a row that stays down alone', async () => {
    await setUp((h) => h.moveRows.set(false));
    expect(gridElement().querySelector('[data-wj-grid-row-handle]')).toBeNull();
    host.moveRows.set(true);
    await settle();
    await grabRow('b', heightOn(rowOf('d'), 'upper'));
    host.sort.set([{ columnId: 'id', direction: 'asc' }]);
    await settleFrames();
    expect(lifted()).toEqual([]);
    expect(rowOf('b').style.translate).toBe('');
  });
});

describe('WjGrid row drag: the room of the other rows (#947, D5 and D7)', () => {
  it('is where the held row would go, below and above', async () => {
    await setUp();
    const places = topsOf('abcde');
    const { clientX } = await grabRow('b', heightOn(rowOf('d'), 'lower'));

    expectTops('acde', [places[0], places[1], places[2], places[4]]);
    expect(line()!.classList).toContain('slot');
    expect(topOf(line()!)).toBeCloseTo(places[3], 0);

    await moveTo({ clientX, clientY: places[0] + 5 });
    expectTops('acde', [places[1], places[2], places[3], places[4]]);
    expect(topOf(line()!)).toBeCloseTo(places[0], 0);
  });

  it('is at its own place from the first frame', async () => {
    await setUp();
    const places = topsOf('abcde');
    const row = rowOf('b').getBoundingClientRect();
    await grabRow('b', middle(handleOf('b')).clientY + 6);
    expectTops('acde', [places[0], places[2], places[3], places[4]]);
    const slot = line()!.getBoundingClientRect();
    expect(slot.top).toBeCloseTo(row.top, 0);
    expect(slot.height).toBeCloseTo(row.height, 0);
    expect(slot.width).toBeCloseTo(row.width, 0);
  });

  it('is as high as the held row, in rows of other heights', async () => {
    await setUp((h) => h.rowMinHeight.set(({ id }) => (id === 'b' ? 5 : 2.5)));
    const places = topsOf('abcde');
    const rem = places[1] - places[0];
    await grabRow('b', heightOn(rowOf('d'), 'lower'));
    expectTops('acd', [places[0], places[1], places[1] + rem]);
    expect(line()!.getBoundingClientRect().height).toBeCloseTo(2 * rem, 0);
    expect(topOf(line()!)).toBeCloseTo(places[1] + 2 * rem, 0);
  });

  it('takes an open detail with its row', async () => {
    await setUp((h) => h.hasDetails.set(true));
    cell(4, 1).querySelector<HTMLElement>('[data-wj-grid-detail-toggle]')!.click();
    await settleFrames();
    const detail = gridElement().querySelector<HTMLElement>('.row-detail')!;
    const below = topOf(detail) - topOf(rowOf('c'));
    const [a, b] = topsOf('ab');
    await grabRow('b', heightOn(rowOf('d'), 'lower'));
    // From the first row: so near the bottom the grid scrolls.
    const [first, c] = topsOf('ac');
    expect(c - first).toBeCloseTo(b - a, 0);
    expect(topOf(detail) - topOf(rowOf('c'))).toBeCloseTo(below, 0);
  });

  it('is on its way only while a row is dragged', async () => {
    await setUp();
    const transition = (id: string): string => getComputedStyle(rowOf(id)).transitionProperty;
    expect(transition('c')).not.toContain('translate');
    await grabRow('b', heightOn(rowOf('d'), 'lower'));
    expect(transition('c')).toBe('translate');
    expect(transition('b')).not.toBe('translate');
    await release();
    expect(transition('c')).not.toContain('translate');
  });

  it('is not made in move mode, which has its line', async () => {
    await setUp();
    const places = topsOf('abcde');
    handleOf('b').closest<HTMLElement>('.cell')!.focus();
    await press('{Enter}{ArrowDown}');
    expectTops('abcde', places);
    expect(line()!.classList).not.toContain('slot');
    expect(lifted()).toEqual([]);
    expect(label()).toBeNull();
  });
});

describe('WjGrid row drag: the label (#947, D9)', () => {
  it('is not there for one row under the pointer', async () => {
    await setUp();
    await grabRow('b', heightOn(rowOf('d'), 'lower'));
    expect(label()).toBeNull();
  });

  it('says how many rows are held, next to the pointer', async () => {
    await setUp((h) => {
      h.selection.set('multiple');
      h.selected.set(['b', 'd']);
    });
    const y = heightOn(rowOf('c'), 'lower');
    const { clientX } = await grabRow('b', y);
    expect(label()!.textContent!.trim()).toBe('2 rows');
    expect(label()!.getAttribute('aria-hidden')).toBe('true');
    const { left, top } = label()!.getBoundingClientRect();
    expect(left).toBeCloseTo(clientX, 0);
    expect(top).toBeCloseTo(y + 12, 0);

    await moveTo({ clientX: clientX + 30, clientY: y + 4 });
    expect(label()!.getBoundingClientRect().left).toBeCloseTo(clientX + 30, 0);
    expect(lifted()).toEqual([rowOf('b')]);
    expect(getComputedStyle(rowOf('d')).color).not.toBe(getComputedStyle(rowOf('a')).color);
  });

  it.each<[string, () => Promise<unknown>]>([
    ['the release', release],
    ['Escape', () => press('{Escape}')],
    [
      'a sort',
      async () => {
        host.sort.set([{ columnId: 'id', direction: 'asc' }]);
        await settleFrames();
      },
    ],
    [
      'a pointer that is lost',
      async () => {
        pointerOn(document.body, 'pointercancel', { ...MOUSE, buttons: 0 });
        await settle();
      },
    ],
  ])('goes with %s', async (_, end) => {
    await setUp((h) => {
      h.selection.set('multiple');
      h.selected.set(['b', 'd']);
    });
    await grabRow('b', heightOn(rowOf('c'), 'lower'));
    expect(label()).not.toBeNull();
    await end();
    expect(label()).toBeNull();
  });
});
