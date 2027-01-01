import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WJ_GRID_EN } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import {
  settle,
  headers,
  headerCell,
  announcement,
  pointer,
  gridElement,
  frames,
  nextFrame,
  groupCell,
  inMoveMode,
  inResizeMode,
  useGrid,
} from './testing/grid-dom';
import {
  DraggingHost,
  bodyCell,
  box,
  drag,
  dragging,
  expectSlotOver,
  grab,
  grabGroup,
  keepContact,
  middle,
  narrow,
  placeOf,
  quarter,
  release,
  held,
  slot,
  stuck,
  wide,
} from './testing/column-dragging';
import { watchPointerFollowers } from './testing/document-listeners';
import { people } from './testing/people';

/*
 * Moving a column by mouse drag, in a real browser, also with pinned columns: when it starts, what
 * it writes and how it ends. What it shows is in wj-grid-dragged-column.spec.ts. The place and the
 * edge scroll on their own are in column-moves.spec.ts and column-order.spec.ts.
 */

const T = WJ_GRID_EN.texts;

let fixture: ComponentFixture<DraggingHost>;
let host: DraggingHost;
let grid: HTMLElement;

async function setUp(configure: (h: DraggingHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(DraggingHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  grid = gridElement();
}

describe('WjGrid mouse drag: move a column with the mouse', () => {
  it('a font size change cancels the drag (#328, D13)', async () => {
    await setUp();
    await grab('Name', quarter('City', 'right'));
    expect(dragging()).toBe(true);

    document.documentElement.style.fontSize = '110%';
    await nextFrame();
    await settle();
    await frames(2);
    await settle();
    document.documentElement.style.removeProperty('font-size');

    expect(dragging()).toBe(false);
    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(host.writes).toEqual([]);
  });

  it('a drop on the right half of a header places the column after it, once', async () => {
    await setUp();
    const x = quarter('City', 'right');
    const cell = await grab('Name', x);
    expect(dragging()).toBe(true);
    expect(held()).not.toBeNull();
    expect(host.writes).toEqual([]);

    await release(cell, x);
    expect(headers()).toEqual(['Age', 'Id', 'City', 'Name']);
    expect(host.order()).toEqual(['age', 'id', 'city', 'name']);
    expect(host.writes).toEqual(['order']);
    expect(announcement()).toBe(T.columnMoved('Name', 4, 4));
    expect(dragging()).toBe(false);
    expect(slot()).toBeNull();
  });

  it('a drop on the left half of a header places the column before it', async () => {
    await setUp();
    await drag('City', quarter('Age', 'left'));
    expect(headers()).toEqual(['Name', 'City', 'Age', 'Id']);
    expect(announcement()).toBe(T.columnMoved('City', 2, 4));
  });

  it('the release after a drag does not sort', async () => {
    await setUp();
    await drag('Name', quarter('Id', 'right'));
    expect(headerCell('Name').getAttribute('aria-sort')).not.toBe('ascending');
  });

  it('a drop that changes nothing writes nothing and says nothing', async () => {
    await setUp();
    const x = quarter('Age', 'left');
    const cell = await grab('Name', x);
    expect(dragging()).toBe(true);

    await release(cell, x);
    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(host.writes).toEqual([]);
    expect(announcement()).toBe('');
    expect(headerCell('Name').getAttribute('aria-sort')).not.toBe('ascending');
  });

  it('moves over hidden columns and keeps them in order', async () => {
    await setUp((host) => host.visibility.set({ id: false }));
    await drag('Name', quarter('City', 'right'));
    expect(headers()).toEqual(['Age', 'City', 'Name']);
    expect(host.order()).toEqual(['age', 'id', 'city', 'name']);
    expect(announcement()).toBe(T.columnMoved('Name', 3, 3));
  });

  it('in right to left, the left half of a header places after it', async () => {
    await setUp((host) => host.dir.set('rtl'));
    await drag('Name', quarter('City', 'left'));
    expect(host.order()).toEqual(['age', 'id', 'city', 'name']);
  });
});

describe('WjGrid mouse drag: kept groups (#447)', () => {
  /** Sets up Contact, then lets the grid's first measure pass: a resize would cancel a drag. */
  async function setUpContact(): Promise<void> {
    await setUp(keepContact);
    await frames(3);
  }

  it('a drop over a kept group lands at its nearer edge', async () => {
    await setUpContact();

    await drag('Name', quarter('Id', 'left'));

    expect(headers().filter((text) => text !== 'Contact')).toEqual(['Age', 'Id', 'Name', 'City']);
    expect(host.order()).toEqual(['age', 'id', 'name', 'city']);
  });

  it('a press on a group cell drags the whole group (D9)', async () => {
    await setUpContact();

    const x = quarter('City', 'right');
    const cell = await grabGroup('Contact', x);
    expect(dragging()).toBe(true);
    await release(cell, x);

    expect(headers().filter((text) => text !== 'Contact')).toEqual(['Name', 'City', 'Age', 'Id']);
    expect(host.order()).toEqual(['name', 'city', 'age', 'id']);
    expect(announcement()).toBe(T.groupMoved('Contact', 2, 3, 4));
  });

  /** Takes the group Contact away, and leaves any other. */
  function ungroupContact(): Promise<void> {
    host.columns.update((columns) =>
      columns.map((column) =>
        column.columnGroup === 'contact' ? { ...column, columnGroup: undefined } : column,
      ),
    );
    host.columnGroups.update((groups) => groups.filter(({ id }) => id !== 'contact'));
    return settle();
  }

  it.each([
    ['the only group', false],
    ['one of two, so the header keeps its height', true],
  ])('a group cell that goes ends its drag, without a word: %s (#750)', async (_, second) => {
    await setUp((h) => {
      keepContact(h);
      if (second) {
        h.columns.update(([name, ...others]) => [{ ...name, columnGroup: 'person' }, ...others]);
        h.columnGroups.update((groups) => [...groups, { id: 'person', header: 'Person' }]);
      }
    });
    await frames(3);
    await grabGroup('Contact', quarter('City', 'right'));
    expect(dragging()).toBe(true);

    await ungroupContact();
    pointer(document.body, 'pointerup', quarter('City', 'right'));
    await settle();

    expect(dragging()).toBe(false);
    expect(host.writes).toEqual([]);
    expect(announcement()).toBe('');
  });

  it('a group cell that goes ends its press, and the keyboard works again (#750)', async () => {
    await setUpContact();
    const header = headerCell('Name');
    header.focus();
    pointer(groupCell('Contact'), 'pointerdown', middle('Age'));

    await ungroupContact();
    pointer(document.body, 'pointerup', middle('Age'));
    await settle();
    await userEvent.keyboard('{ArrowRight}');

    expect(document.activeElement).toBe(headerCell('Age'));
  });

  it.each([
    ['press', false],
    ['drag', true],
  ])('a destroyed grid follows the pointer of its %s no more (#750)', async (_, dragged) => {
    await setUpContact();
    const stoppedFollowing = watchPointerFollowers();
    const x = middle('Name');
    pointer(headerCell('Name'), 'pointerdown', x);
    if (dragged) {
      pointer(headerCell('Name'), 'pointermove', x + 20);
      await settle();
    }
    expect(dragging()).toBe(dragged);

    fixture.destroy();

    expect(stoppedFollowing()).toBe(true);
    expect(host.writes).toEqual([]);
  });

  it('carries the hidden members of a collapsed group (CUJ 4)', async () => {
    await setUp((h) => {
      keepContact(h);
      h.columns.update((columns) =>
        columns.map((column) => (column.id === 'id' ? { ...column, showWhen: 'open' } : column)),
      );
    });
    await frames(3);
    expect(headers()).not.toContain('Id');

    const x = quarter('City', 'right');
    await release(await grabGroup('Contact', x), x);

    expect(host.order()).toEqual(['name', 'city', 'age', 'id']);
  });

  it('a column goes past a group whose last column is hidden (#987)', async () => {
    await setUp((h) => {
      keepContact(h);
      h.visibility.set({ id: false, city: false });
    });
    await frames(3);

    await drag('Name', quarter('Age', 'right'));

    expect(headers().filter((text) => text !== 'Contact')).toEqual(['Age', 'Name']);
    expect(host.order()).toEqual(['age', 'id', 'name', 'city']);
  });

  it('a press on the collapse toggle never drags, and a drag never toggles', async () => {
    await setUp((h) => {
      keepContact(h);
      h.columns.update((columns) =>
        columns.map((column) => (column.id === 'id' ? { ...column, showWhen: 'open' } : column)),
      );
    });
    await frames(3);

    const fromToggle = await grabGroup('Contact', quarter('City', 'right'), '.group-toggle');
    expect(dragging()).toBe(false);
    pointer(fromToggle, 'pointerup', quarter('City', 'right'));
    await settle();

    const x = quarter('Name', 'left');
    await release(await grabGroup('Contact', x), x);
    expect(host.order()).toEqual(['age', 'id', 'name', 'city']);
    expect(groupCell('Contact').getAttribute('aria-expanded')).toBe('false');
  });
});

describe('WjGrid mouse drag: the threshold', () => {
  it('below 4 px the press is a click, and sorts', async () => {
    await setUp();
    const cell = headerCell('Name');
    const x = middle('Name');
    pointer(cell, 'pointerdown', x);
    pointer(cell, 'pointermove', x + 3);
    await settle();
    expect(dragging()).toBe(false);

    await release(cell, x + 3);
    expect(headerCell('Name').getAttribute('aria-sort')).toBe('ascending');
    expect(host.writes).toEqual([]);
  });

  it('moving up and down alone never drags', async () => {
    await setUp();
    const cell = headerCell('Name');
    const x = middle('Name');
    pointer(cell, 'pointerdown', x, { clientY: 10 });
    pointer(cell, 'pointermove', x, { clientY: 200 });
    await settle();
    expect(dragging()).toBe(false);
    await release(cell, x);
    expect(host.writes).toEqual([]);
  });
});

describe('WjGrid mouse drag: cancelling', () => {
  it('Escape cancels: nothing is written, the cancel is announced and the click does not sort', async () => {
    await setUp();
    await userEvent.click(bodyCell(0));
    const x = quarter('City', 'right');
    const cell = await grab('Name', x);
    await userEvent.keyboard('{Escape}');
    await settle();
    expect(dragging()).toBe(false);
    expect(slot()).toBeNull();
    expect(announcement()).toBe(T.moveCancelled('Name', 1, 4));

    await release(cell, x);
    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(host.writes).toEqual([]);
    expect(headerCell('Name').getAttribute('aria-sort')).not.toBe('ascending');
  });

  it('Escape before the threshold ends the press quietly, and its click does not sort', async () => {
    await setUp();
    await userEvent.click(bodyCell(0));
    const cell = headerCell('Name');
    pointer(cell, 'pointerdown', middle('Name'));
    await userEvent.keyboard('{Escape}');
    await settle();
    expect(announcement()).toBe('');
    await release(cell, middle('Name'));
    expect(headerCell('Name').getAttribute('aria-sort')).not.toBe('ascending');
  });

  it.each(['pointercancel', 'lostpointercapture'])('%s cancels the drag', async (type) => {
    await setUp();
    const x = quarter('City', 'right');
    const cell = await grab('Name', x);
    pointer(grid, type, x);
    await settle();
    expect(dragging()).toBe(false);
    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(announcement()).toBe(T.moveCancelled('Name', 1, 4));
    await release(cell, x);
    expect(host.writes).toEqual([]);
  });

  it('the header that hands the pointer to the grid loses it without a cancel (#857, D6)', async () => {
    await setUp();
    const x = quarter('City', 'right');
    const cell = await grab('Name', x);
    pointer(cell, 'lostpointercapture', x);
    await settle();
    expect(dragging()).toBe(true);
  });

  it('a resize of the grid cancels the drag', async () => {
    await setUp();
    const x = quarter('City', 'right');
    const cell = await grab('Name', x);
    host.width.set(40);
    await settle();
    await frames(2);
    await settle();
    expect(dragging()).toBe(false);
    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(announcement()).toBe(T.moveCancelled('Name', 1, 4));
    await release(cell, x);
    expect(host.writes).toEqual([]);
  });

  it('in a grid that grows with its rows, a change of its height alone keeps the drag (#268, D9)', async () => {
    await setUp((h) => {
      h.grow.set(true);
      h.height.set(null);
    });
    await frames(3);
    const tall = grid.getBoundingClientRect().height;
    await grab('Name', quarter('City', 'right'));

    host.rows.set(people(25));
    await settle();

    expect(grid.getBoundingClientRect().height).toBeGreaterThan(tall);
    expect(dragging()).toBe(true);
    expect(announcement()).toBe('');
  });

  /** Drags Name to the end, lets the app write, and waits for the frame that sees it. */
  async function dragWhile(write: () => void): Promise<void> {
    await grab('Name', quarter('City', 'right'));
    expect(headers()).toEqual(['Age', 'Id', 'City', 'Name']);
    write();
    await settle();
    await frames(2);
    await settle();
  }

  it.each<[string, () => void, readonly string[], number]>([
    [
      'removes a neighbour',
      () => host.columns.update((columns) => columns.filter(({ id }) => id !== 'city')),
      ['Name', 'Age', 'Id'],
      1,
    ],
    [
      'writes the order',
      () => host.order.set(['city', 'name', 'age', 'id']),
      ['City', 'Name', 'Age', 'Id'],
      2,
    ],
    ['hides another column', () => host.visibility.set({ id: false }), ['Name', 'Age', 'City'], 1],
    ['pins the column', () => host.pinning.set({ name: 'end' }), ['Age', 'Id', 'City', 'Name'], 4],
    [
      'gives a column a width',
      () =>
        host.columns.update((columns) =>
          columns.map((column) => (column.id === 'id' ? { ...column, width: 5 } : column)),
        ),
      ['Name', 'Age', 'Id', 'City'],
      1,
    ],
  ])('an app that %s cancels the drag at once (#857, D2)', async (_, write, order, place) => {
    await setUp();
    await dragWhile(write);
    expect(dragging()).toBe(false);
    expect(headers()).toEqual(order);
    expect(host.writes).toEqual([]);
    expect(announcement()).toBe(T.moveCancelled('Name', place, order.length));
  });

  it('the same columns given again keep the drag', async () => {
    await setUp();
    await dragWhile(() => host.columns.update((columns) => columns.map((c) => ({ ...c }))));
    expect(dragging()).toBe(true);
    expect(headers()).toEqual(['Age', 'Id', 'City', 'Name']);
  });

  it('a dragged column that is hidden ends the drag without a word', async () => {
    await setUp();
    await grab('City', quarter('Name', 'left'));
    host.visibility.set({ city: false });
    await settle();
    await frames(2);
    await settle();
    expect(dragging()).toBe(false);
    expect(headers()).toEqual(['Name', 'Age', 'Id']);
    expect(host.writes).toEqual([]);
    expect(announcement()).toBe('');
  });

  it('a removed column ends the drag without a word', async () => {
    await setUp();
    await grab('Name', quarter('City', 'right'));
    host.columns.update((columns) => columns.filter((column) => column.id !== 'name'));
    await settle();
    expect(dragging()).toBe(false);
    expect(slot()).toBeNull();
    expect(host.writes).toEqual([]);
    expect(announcement()).toBe('');
  });

  it('opening the column chooser drops the column where it is', async () => {
    await setUp();
    await grab('Name', quarter('City', 'right'));
    host.api!.openColumnChooser();
    await settle();
    expect(dragging()).toBe(false);
    expect(host.order()).toEqual(['age', 'id', 'city', 'name']);
    expect(host.writes).toEqual(['order']);
  });
});

describe('WjGrid mouse drag: edge scroll', () => {
  it('near the right edge the grid scrolls and the target follows', async () => {
    await setUp(wide);
    const right = grid.getBoundingClientRect().left + grid.clientLeft + grid.clientWidth - 4;
    // Firefox scrolls by parts of a pixel, and both widths are whole.
    const end = grid.scrollWidth - grid.clientWidth;
    const cell = await grab('Name', right);
    await expect.poll(() => grid.scrollLeft).toBeCloseTo(end, 0);

    await release(cell, right);
    expect(host.order()).toEqual(['age', 'id', 'city', 'name']);
  });

  it('the column stays under the pointer in each frame that scrolls (#947, D2)', async () => {
    await setUp(wide);
    const right = grid.getBoundingClientRect().left + grid.clientLeft + grid.clientWidth - 4;
    const cell = await grab('Name', right);
    const seen: number[] = [];
    const start = grid.scrollLeft;
    for (let frame = 0; frame < 5; frame++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      seen.push(headerCell('Name').getBoundingClientRect().right);
    }
    expect(grid.scrollLeft).toBeGreaterThan(start);
    // At the inner edge of the grid, 4px past the pointer.
    seen.forEach((edge) => expect(Math.abs(edge - right - 4)).toBeLessThan(1));
    await release(cell, right);
  });

  it('near the left edge the grid scrolls back', async () => {
    await setUp(wide);
    grid.scrollLeft = grid.scrollWidth;
    await settle();
    const start = grid.scrollLeft;
    const left = grid.getBoundingClientRect().left + grid.clientLeft + 4;
    const cell = await grab('City', left);
    await expect.poll(() => grid.scrollLeft).toBeLessThan(start);
    await release(cell, left);
  });

  it('in the middle the grid does not scroll', async () => {
    await setUp(wide);
    const box = grid.getBoundingClientRect();
    const cell = await grab('Name', box.left + box.width / 2 + 10);
    await frames(10);
    expect(grid.scrollLeft).toBe(0);
    await release(cell, box.left + box.width / 2 + 10);
  });
});

describe('WjGrid mouse drag: when there is no drag', () => {
  it('not from the menu glyph', async () => {
    await setUp();
    const cell = await grab('Name', quarter('City', 'right'), {}, '.menu-glyph');
    expect(dragging()).toBe(false);
    pointer(cell, 'pointerup', quarter('City', 'right'));
    await settle();
    expect(host.writes).toEqual([]);
  });

  it.each(['touch', 'pen'])('not with %s', async (pointerType) => {
    await setUp();
    const cell = await grab('Name', quarter('City', 'right'), { pointerType });
    expect(dragging()).toBe(false);
    pointer(cell, 'pointerup', quarter('City', 'right'), { pointerType });
    await settle();
    expect(host.writes).toEqual([]);
  });

  it('not with another button', async () => {
    await setUp();
    const cell = await grab('Name', quarter('City', 'right'), { button: 1 });
    expect(dragging()).toBe(false);
    pointer(cell, 'pointerup', quarter('City', 'right'));
    await settle();
  });

  it('not without reorderColumns', async () => {
    await setUp((host) => host.reorder.set(false));
    await drag('Name', quarter('City', 'right'));
    expect(host.writes).toEqual([]);
    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
  });

  it('not in resize mode', async () => {
    await setUp();
    await userEvent.click(bodyCell(0));
    await userEvent.keyboard('{ArrowUp}{Control>}{Enter}{/Control}');
    await settle();
    expect(inResizeMode()).toBe(true);
    const cell = await grab('Age', quarter('City', 'right'));
    expect(dragging()).toBe(false);
    await release(cell, quarter('City', 'right'));
    expect(host.writes).toEqual([]);
  });

  it('not in move mode', async () => {
    await setUp();
    await userEvent.click(bodyCell(0));
    await userEvent.keyboard('{ArrowUp}{Alt>}{ArrowDown}{/Alt}');
    await settle();
    const move = Array.from(grid.querySelectorAll<HTMLElement>('[role^=menuitem]')).find(
      (element) => element.textContent!.trim() === T.menuMove,
    )!;
    await userEvent.click(move);
    await settle();
    expect(inMoveMode()).toBe(true);
    await grab('Age', quarter('City', 'right'));
    expect(dragging()).toBe(false);
  });
});

describe('WjGrid mouse drag', () => {
  it('holds the tooltip back while dragging', async () => {
    const about = 'Who the row is about';
    await setUp((host) =>
      host.columns.update((cs) =>
        cs.map((column) =>
          column.id === 'name' ? { ...column, headerDescription: about } : column,
        ),
      ),
    );
    const tooltip = (): HTMLElement => grid.querySelector<HTMLElement>('.tooltip')!;
    await userEvent.click(bodyCell(0));
    await userEvent.keyboard('{ArrowUp}');
    await settle();
    expect(tooltip().matches(':popover-open')).toBe(true);

    const cell = await grab('Age', quarter('City', 'right'));
    expect(tooltip().matches(':popover-open')).toBe(false);
    await userEvent.hover(headerCell('Name'));
    await settle();
    expect(tooltip().matches(':popover-open')).toBe(false);
    await release(cell, quarter('City', 'right'));
  });
});

describe('WjGrid mouse drag: with pinned columns', () => {
  it('moves a stuck column inside its pin side, and stops at its edge', async () => {
    await setUp(narrow({ name: 'start', age: 'start' }));
    expect(stuck()).toEqual(['Name', 'Age']);

    await drag('Name', quarter('City', 'right'));

    expect(headers()).toEqual(['Age', 'Name', 'Id', 'City']);
    expect(host.order()).toEqual(['age', 'name', 'id', 'city']);
    expect(host.writes).toEqual(['order']);
    expect(host.pinning()).toEqual({ name: 'start', age: 'start' });
    expect(announcement()).toBe(T.columnMoved('Name', 2, 4));
  });

  it('shows the slot of a stuck side where its headers are seen, and does not scroll', async () => {
    await setUp(narrow({ name: 'start', age: 'start' }));
    grid.scrollLeft = 80;
    await settle();

    const x = quarter('Age', 'right');
    const cell = await grab('Name', x);
    await frames(10);
    await settle();
    expect(grid.scrollLeft).toBe(80);
    expect(headers()).toEqual(['Age', 'Name', 'Id', 'City']);
    expectSlotOver('Name');

    await release(cell, x);
    expect(headers()).toEqual(['Age', 'Name', 'Id', 'City']);
  });

  it('moves a scrolling column only among the scrolling ones', async () => {
    await setUp(narrow({ name: 'start', city: 'end' }));
    // Over the stuck Name: the start of the scrolling side, before Age.
    await drag('Id', quarter('Name', 'left'));
    expect(headers()).toEqual(['Name', 'Id', 'Age', 'City']);
    expect(host.order()).toEqual(['name', 'id', 'age', 'city']);

    // Over the stuck City: the end of the scrolling side, before City.
    await drag('Id', quarter('City', 'right'));
    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(host.writes).toEqual(['order', 'order']);
  });

  it('scrolls from the inner edge of the stuck area, and keeps the slot out of it', async () => {
    await setUp(narrow({ name: 'start', age: 'start' }));
    grid.scrollLeft = grid.scrollWidth;
    await settle();
    const start = grid.scrollLeft;
    // Inside the 3 rem band from the stuck area's inner edge, beyond the one from the grid's.
    const x = headerCell('Age').getBoundingClientRect().right + 8;
    expect(x - box().left).toBeGreaterThan(48);

    const cell = await grab('City', x);
    // Back to the start: x is then over Id's left half, so the drop goes before Id.
    await expect.poll(() => grid.scrollLeft).toBe(0);
    await settle();
    expect(grid.scrollLeft).toBeLessThan(start);
    // Drawn whole, the slot would lie over the stuck columns too, or under the unit.
    expect(placeOf('City').left).toBeCloseTo(headerCell('Age').getBoundingClientRect().right, 0);
    expectSlotOver('City');
    await release(cell, x);
    expect(headers()).toEqual(['Name', 'Age', 'City', 'Id']);
  });

  it('does not scroll in the middle of the scrolling area', async () => {
    await setUp(narrow({ name: 'start' }));
    grid.scrollLeft = 40;
    await settle();
    const middleX = (box().left + 96 + box().right) / 2;

    const cell = await grab('Id', middleX);
    await frames(10);
    await settle();
    expect(grid.scrollLeft).toBe(40);
    await release(cell, middleX);
  });

  describe('right to left', () => {
    it('moves a stuck column inside its pin side, on the right', async () => {
      await setUp((host) => {
        narrow({ name: 'start', age: 'start' })(host);
        host.dir.set('rtl');
      });
      expect(headerCell('Name').getBoundingClientRect().left).toBeGreaterThan(
        headerCell('Age').getBoundingClientRect().left,
      );

      await drag('Name', quarter('City', 'left'));

      expect(headers()).toEqual(['Age', 'Name', 'Id', 'City']);
    });

    it('scrolls from the inner edge of the stuck area on the right', async () => {
      await setUp((host) => {
        narrow({ name: 'start', age: 'start' })(host);
        host.dir.set('rtl');
      });
      grid.scrollLeft = -grid.scrollWidth;
      await settle();
      const start = grid.scrollLeft;
      expect(start).toBeLessThan(0);
      const x = headerCell('Age').getBoundingClientRect().left - 8;

      const cell = await grab('City', x);
      await expect.poll(() => grid.scrollLeft).toBeGreaterThan(start);
      await release(cell, x);
    });
  });
});

/*
 * Characterization of the column drag: what the code does today, each `preventDefault()`
 * included, so a change to the classes behind the grid cannot change it unnoticed.
 */
describe('WjGrid mouse drag, characterization', () => {
  function keydown(init: KeyboardEventInit): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
    (document.activeElement ?? grid).dispatchEvent(event);
    return event;
  }

  it('shows the tooltip on focusin during a press below the threshold', async () => {
    await setUp((host) =>
      host.rows.set([{ id: 0, name: 'N'.repeat(400), age: 0, city: 'C0' }, ...people(5).slice(1)]),
    );
    const cell = headerCell('Age');
    pointer(cell, 'pointerdown', middle('Age'));

    bodyCell(0).focus();
    await settle();

    expect(grid.querySelector('.tooltip')!.matches(':popover-open')).toBe(true);
    pointer(cell, 'pointerup', middle('Age'));
    await settle();
  });

  it('prevents a key other than Escape during a press, and the press goes on', async () => {
    await setUp();
    await userEvent.click(bodyCell(0));
    const cell = headerCell('Name');
    pointer(cell, 'pointerdown', middle('Name'));

    expect(keydown({ key: 'a' }).defaultPrevented).toBe(true);
    expect(keydown({ key: 'ArrowDown' }).defaultPrevented).toBe(true);
    expect(keydown({ key: 'Tab' }).defaultPrevented).toBe(true);
    await settle();
    expect(document.activeElement).toBe(bodyCell(0));

    pointer(cell, 'pointermove', middle('Name') + 2);
    pointer(cell, 'pointermove', quarter('City', 'right'));
    await settle();
    expect(dragging()).toBe(true);
    expect(keydown({ key: 'Escape' }).defaultPrevented).toBe(true);
    await settle();
    expect(dragging()).toBe(false);
    await release(cell, quarter('City', 'right'));
    expect(host.writes).toEqual([]);
  });

  it('ignores another pointer during a press and during a drag', async () => {
    await setUp();
    const cell = headerCell('Name');
    pointer(cell, 'pointerdown', middle('Name'));
    pointer(cell, 'pointermove', quarter('City', 'right'), { pointerId: 2 });
    await settle();
    expect(dragging()).toBe(false);

    const x = quarter('City', 'right');
    pointer(cell, 'pointermove', middle('Name') + 2);
    pointer(cell, 'pointermove', x);
    await settle();
    pointer(cell, 'pointerup', quarter('Age', 'left'), { pointerId: 2 });
    pointer(cell, 'pointercancel', quarter('Age', 'left'), { pointerId: 2 });
    await settle();
    expect(dragging()).toBe(true);

    await release(cell, x);
    expect(headers()).toEqual(['Age', 'Id', 'City', 'Name']);
  });

  it('a pointercancel before the threshold ends the press without a word, and a later click sorts', async () => {
    await setUp();
    const cell = headerCell('Name');
    pointer(cell, 'pointerdown', middle('Name'));
    pointer(cell, 'pointercancel', middle('Name'));
    await settle();
    expect(announcement()).toBe('');

    await userEvent.click(cell);
    await settle();
    expect(headerCell('Name').getAttribute('aria-sort')).toBe('ascending');
    expect(host.writes).toEqual([]);
  });

  it('a removed column ends a press below the threshold without a word', async () => {
    await setUp();
    const cell = headerCell('Name');
    pointer(cell, 'pointerdown', middle('Name'));

    host.columns.update((columns) => columns.filter((column) => column.id !== 'name'));
    await settle();
    pointer(cell, 'pointermove', quarter('City', 'right'));
    pointer(cell, 'pointerup', quarter('City', 'right'));
    await settle();

    expect(dragging()).toBe(false);
    expect(host.writes).toEqual([]);
    expect(announcement()).toBe('');
  });
});
