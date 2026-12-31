import { Component, computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';

import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import {
  ChooserAnnouncement,
  ChooserDirection,
  ChooserGroupRow,
  ChooserItem,
  ChooserRow,
  ChooserStep,
  WjGridColumnChooser,
} from './wj-grid-column-chooser';

/*
 * The column chooser on its own, in a real browser.
 */

const FREE: ChooserStep = { possible: true, keptIn: null };
const BLOCKED: ChooserStep = { possible: false, keptIn: null };

function row(id: string, header: string, extra: Partial<ChooserRow> = {}): ChooserRow {
  return {
    id,
    header,
    checked: true,
    boxAction: 'toggle',
    reason: null,
    pinned: null,
    filter: null,
    position: 1,
    count: 1,
    up: BLOCKED,
    down: BLOCKED,
    ...extra,
  };
}

/** Positions follow the array. */
function list(rows: ChooserRow[]): ChooserRow[] {
  return rows.map((row, index) => ({
    ...row,
    position: index + 1,
    count: rows.length,
    up: index === 0 ? BLOCKED : FREE,
    down: index === rows.length - 1 ? BLOCKED : FREE,
  }));
}

@Component({
  imports: [WjGridColumnChooser],
  template: `
    <button id="before">Before</button>
    <wj-grid-column-chooser
      idPrefix="g1"
      [items]="items()"
      [moves]="moves()"
      [canReset]="canReset()"
      [announcement]="announcement()"
      [texts]="texts"
      (toggleColumn)="toggles.push($event)"
      (toggleGroup)="groupToggles.push($event)"
      (moveColumn)="onMove($event)"
      (moveGroup)="groupMoves.push($event)"
      (resetColumns)="resets = resets + 1"
      (closed)="closes = closes + 1"
    />
  `,
})
class ChooserHost {
  readonly rows = signal<ChooserRow[]>(
    list([
      row('name', 'Name', { boxAction: 'none', reason: 'cannot-hide' }),
      row('date', 'Date'),
      row('notes', 'Notes', { checked: false }),
      row('location', 'Location', { reason: 'space' }),
    ]),
  );
  /** The list with group rows; null lists `rows` alone. */
  readonly tree = signal<ChooserItem[] | null>(null);
  readonly items = computed<readonly ChooserItem[]>(
    () => this.tree() ?? this.rows().map((row) => ({ kind: 'column', row })),
  );
  readonly moves = signal(true);
  readonly canReset = signal(true);
  readonly announcement = signal<ChooserAnnouncement | null>(null);
  readonly texts = WJ_GRID_EN.texts;
  readonly toggles: { id: string; visible: boolean }[] = [];
  readonly groupToggles: { groupId: string; visible: boolean }[] = [];
  readonly moved: { id: string; direction: ChooserDirection }[] = [];
  readonly groupMoves: { groupId: string; originId: string; direction: ChooserDirection }[] = [];
  resets = 0;
  closes = 0;

  /** Moves the row, as the grid would. */
  onMove(event: { id: string; direction: ChooserDirection }): void {
    this.moved.push(event);
    const rows = [...this.rows()];
    const from = rows.findIndex((row) => row.id === event.id);
    const to = from + (event.direction === 'up' ? -1 : 1);
    [rows[from], rows[to]] = [rows[to], rows[from]];
    this.rows.set(list(rows));
  }
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

let fixture: ComponentFixture<ChooserHost>;
let host: ChooserHost;
let root: HTMLElement;

async function settle(): Promise<void> {
  await fixture.whenStable();
  await nextFrame();
  await fixture.whenStable();
}

async function setUp(configure: (h: ChooserHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(ChooserHost);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  root = fixture.nativeElement;
}

function dialog(): HTMLDialogElement {
  return root.querySelector('dialog')!;
}

function rowOf(id: string): HTMLElement {
  return root.querySelector(`[data-row="${id}"]`)!;
}

function box(id: string): HTMLInputElement {
  return rowOf(id).querySelector('input')!;
}

function moveButton(id: string, direction: ChooserDirection): HTMLButtonElement {
  return rowOf(id).querySelector(`[data-move="${direction}"]`)!;
}

function button(text: string): HTMLButtonElement {
  return Array.from(root.querySelectorAll<HTMLButtonElement>('.action')).find(
    (button) => button.textContent!.trim() === text,
  )!;
}

function active(): Element | null {
  return document.activeElement;
}

function description(control: Element): string {
  const id = control.getAttribute('aria-describedby');
  return id ? root.querySelector(`#${id}`)!.textContent!.trim() : '';
}

describe('WjGridColumnChooser', () => {
  afterEach(() => {
    if (dialog()?.open) {
      dialog().close();
    }
  });

  describe('opening', () => {
    it('opens modal, named by its title', async () => {
      await setUp();

      expect(dialog().open).toBe(true);
      expect(dialog().matches(':modal')).toBe(true);
      const title = root.querySelector(`#${dialog().getAttribute('aria-labelledby')}`)!;
      expect(title.textContent!.trim()).toBe('Columns');
    });

    it('focuses the first enabled control', async () => {
      await setUp();

      // Name cannot be hidden, and its Move up is at the edge: Move down is the first.
      expect(active()).toBe(moveButton('name', 'down'));
    });

    it('focuses Done when nothing else is enabled', async () => {
      await setUp((host) => {
        host.moves.set(false);
        host.canReset.set(false);
        host.rows.set(list([row('name', 'Name', { boxAction: 'none', reason: 'cannot-hide' })]));
      });

      expect(active()).toBe(button('Done'));
    });
  });

  describe('pinned columns', () => {
    it('says the pinned side under the name, after the reason, read as the description', async () => {
      await setUp((host) =>
        host.rows.set(
          list([
            row('name', 'Name', { boxAction: 'none', reason: 'cannot-hide', pinned: 'left' }),
            row('date', 'Date', { pinned: 'right' }),
            row('notes', 'Notes'),
          ]),
        ),
      );

      expect(description(box('name'))).toBe('Cannot be hidden · Pinned left');
      expect(description(box('date'))).toBe('Pinned right');
      expect(box('notes').hasAttribute('aria-describedby')).toBe(false);
      const separator = rowOf('name').querySelector('.reason [aria-hidden="true"]');
      expect(separator?.textContent).toBe(' · ');
    });

    it('describes a row whose column id has a space (#548)', async () => {
      await setUp((host) => host.rows.set(list([row('last name', 'Name', { pinned: 'left' })])));

      const id = box('last name').getAttribute('aria-describedby')!;
      expect(id).not.toMatch(/\s/);
      expect(document.getElementById(id)?.textContent?.trim()).toBe('Pinned left');
    });
  });

  describe('checkboxes', () => {
    it('emits toggle with the new visibility', async () => {
      await setUp();

      await userEvent.click(box('notes'));
      await userEvent.click(box('date'));

      expect(host.toggles).toEqual([
        { id: 'notes', visible: true },
        { id: 'date', visible: false },
      ]);
    });

    it('keeps a column that cannot be hidden checked, aria-disabled, with its reason', async () => {
      await setUp();
      const name = box('name');

      // Playwright waits for an enabled control; aria-disabled only looks disabled.
      await userEvent.click(name, { force: true });

      expect(name.checked).toBe(true);
      expect(name.disabled).toBe(false);
      expect(name.getAttribute('aria-disabled')).toBe('true');
      expect(description(name)).toBe('Cannot be hidden');
      expect(host.toggles).toEqual([]);
    });

    it('says when hideBelow hides a column, and still lets the user uncheck it', async () => {
      await setUp();
      const location = box('location');

      expect(description(location)).toBe('Hidden: not enough space');
      await userEvent.click(location);

      expect(host.toggles).toEqual([{ id: 'location', visible: false }]);
    });

    it('says when the group state hides a column, and still lets the user check it', async () => {
      await setUp((host) =>
        host.rows.set(
          list([row('end', 'End', { checked: false, boxAction: 'reveal', reason: 'collapsed' })]),
        ),
      );
      const end = box('end');

      expect(description(end)).toBe("Hidden: depends on its group's state");
      await userEvent.click(end);

      expect(host.toggles).toEqual([{ id: 'end', visible: true }]);
    });

    it('labels each checkbox with its header', async () => {
      await setUp();

      expect(box('date').labels![0].textContent!.trim()).toBe('Date');
      expect(box('date').getAttribute('aria-describedby')).toBeNull();
    });
  });

  describe('moves', () => {
    it('names the column on its buttons', async () => {
      await setUp();

      expect(moveButton('date', 'up').getAttribute('aria-label')).toBe('Move Date up');
      expect(moveButton('date', 'down').getAttribute('aria-label')).toBe('Move Date down');
    });

    it('emits move with a direction and keeps the focus on the moved row', async () => {
      await setUp();

      await userEvent.click(moveButton('notes', 'up'));
      await settle();

      expect(host.moved).toEqual([{ id: 'notes', direction: 'up' }]);
      expect(rowOf('notes').previousElementSibling).toBe(rowOf('name'));
      expect(active()).toBe(moveButton('notes', 'up'));
    });

    it('makes edge buttons aria-disabled but focusable, and inert', async () => {
      await setUp();
      const up = moveButton('name', 'up');
      const down = moveButton('location', 'down');

      expect(up.getAttribute('aria-disabled')).toBe('true');
      expect(down.getAttribute('aria-disabled')).toBe('true');
      expect(up.disabled).toBe(false);
      await userEvent.click(up, { force: true });
      await userEvent.click(down, { force: true });

      expect(active()).toBe(down);
      expect(host.moved).toEqual([]);
    });

    it('keeps the focus when a move reaches the edge', async () => {
      await setUp();

      await userEvent.click(moveButton('date', 'up'));
      await settle();

      expect(moveButton('date', 'up').getAttribute('aria-disabled')).toBe('true');
      expect(active()).toBe(moveButton('date', 'up'));
    });

    it('describes a button that a kept group stops (#447)', async () => {
      await setUp((host) =>
        host.rows.update((rows) =>
          rows.map((row) =>
            row.id === 'date' ? { ...row, down: { possible: false, keptIn: 'Contact' } } : row,
          ),
        ),
      );

      expect(moveButton('date', 'down').getAttribute('aria-disabled')).toBe('true');
      expect(description(moveButton('date', 'down'))).toBe('stays in group Contact');
      expect(moveButton('date', 'up').hasAttribute('aria-describedby')).toBe(false);
    });

    it('has no move buttons without moves', async () => {
      await setUp((host) => host.moves.set(false));

      expect(root.querySelectorAll('[data-move]').length).toBe(0);
    });
  });

  describe('actions', () => {
    it('emits reset', async () => {
      await setUp();

      await userEvent.click(button('Reset columns'));

      expect(host.resets).toBe(1);
    });

    it('does nothing on an aria-disabled Reset', async () => {
      await setUp((host) => host.canReset.set(false));
      const reset = button('Reset columns');

      expect(reset.getAttribute('aria-disabled')).toBe('true');
      await userEvent.click(reset, { force: true });

      expect(host.resets).toBe(0);
    });

    it('closes on Done', async () => {
      await setUp();

      await userEvent.click(button('Done'));
      await settle();

      expect(dialog().open).toBe(false);
      expect(host.closes).toBe(1);
    });

    it('closes on Escape, and keeps the key from the page', async () => {
      await setUp();
      const seen = vi.fn();
      document.addEventListener('keydown', seen);

      await userEvent.keyboard('{Escape}');
      await settle();
      document.removeEventListener('keydown', seen);

      expect(dialog().open).toBe(false);
      expect(host.closes).toBe(1);
      expect(seen).not.toHaveBeenCalled();
    });
  });

  describe('announcements', () => {
    function live(): string {
      return root.querySelector('[aria-live=polite]')!.textContent!;
    }

    it('reads the announcement, and the same text again on a new seq', async () => {
      await setUp();
      expect(live()).toBe('');

      host.announcement.set({ text: 'Notes shown', seq: 0 });
      await settle();
      const first = live();
      host.announcement.set({ text: 'Notes shown', seq: 1 });
      await settle();

      expect(first.trim()).toBe('Notes shown');
      expect(live().trim()).toBe('Notes shown');
      expect(live()).not.toBe(first);
    });
  });
});

describe('WjGridColumnChooser group rows (#450)', () => {
  afterEach(() => {
    if (dialog()?.open) {
      dialog().close();
    }
  });

  function group(
    groupId: string,
    header: string,
    children: ChooserItem[],
    extra: Partial<ChooserGroupRow> = {},
  ): ChooserItem {
    const originId = children[0].kind === 'column' ? children[0].row.id : children[0].row.originId;
    return {
      kind: 'group',
      row: {
        key: `${groupId}:${originId}`,
        groupId,
        originId,
        header,
        depth: 0,
        state: 'checked',
        reason: null,
        up: FREE,
        down: FREE,
        ...extra,
      },
      children,
    };
  }

  function column(id: string, header: string, extra: Partial<ChooserRow> = {}): ChooserItem {
    return { kind: 'column', row: row(id, header, extra) };
  }

  function groupBox(key: string): HTMLInputElement {
    return root.querySelector(`[data-group="${key}"] > .group-row input`)!;
  }

  it("nests a group's run in a list under its row, and indents no further past two levels", async () => {
    await setUp((host) => {
      host.moves.set(false);
      host.tree.set([
        column('name', 'Name'),
        group('outer', 'Outer', [
          group('inner', 'Inner', [group('deep', 'Deep', [column('a', 'A')], { depth: 2 })], {
            depth: 1,
          }),
        ]),
      ]);
    });

    const outer = root.querySelector('[data-group="outer:a"]')!;
    expect(outer.querySelector('.group-header')!.textContent!.trim()).toBe('Outer');
    expect(outer.querySelector(':scope > ul [data-group="inner:a"]')).not.toBeNull();
    const lists = Array.from(root.querySelectorAll<HTMLElement>('.nested'));
    expect(lists.map((list) => getComputedStyle(list).paddingInlineStart)).toEqual([
      '16px',
      '16px',
      '0px',
    ]);
  });

  it('shows a mixed group as indeterminate, and ticking it asks to show the group', async () => {
    await setUp((host) =>
      host.tree.set([
        group('details', 'Details', [column('amount', 'Amount'), column('date', 'Date')], {
          state: 'mixed',
        }),
      ]),
    );
    const details = groupBox('details:amount');

    expect(details.indeterminate).toBe(true);
    expect(details.labels![0].textContent!.trim()).toBe('Details');
    await userEvent.click(details);

    expect(host.groupToggles).toEqual([{ groupId: 'details', visible: true }]);
  });

  it('unticking a checked group asks to hide it', async () => {
    await setUp((host) =>
      host.tree.set([group('details', 'Details', [column('amount', 'Amount')])]),
    );

    await userEvent.click(groupBox('details:amount'));

    expect(host.groupToggles).toEqual([{ groupId: 'details', visible: false }]);
  });

  it('a group with nothing to toggle is aria-disabled, says why, and its box does not change', async () => {
    await setUp((host) =>
      host.tree.set([
        group('details', 'Details', [column('amount', 'Amount', { boxAction: 'none' })], {
          reason: 'cannot-hide',
        }),
      ]),
    );
    const details = groupBox('details:amount');

    expect(details.getAttribute('aria-disabled')).toBe('true');
    expect(description(details)).toBe('Cannot be hidden');
    // Playwright waits for an enabled control; aria-disabled only looks disabled.
    await userEvent.click(details, { force: true });

    expect(details.checked).toBe(true);
    expect(host.groupToggles).toEqual([]);
  });

  it('a group hidden by the one around it says so', async () => {
    await setUp((host) =>
      host.tree.set([
        group('details', 'Details', [column('amount', 'Amount', { boxAction: 'reveal' })], {
          reason: 'collapsed',
          state: 'unchecked',
        }),
      ]),
    );

    expect(description(groupBox('details:amount'))).toBe("Hidden: depends on its group's state");
  });

  function groupMove(key: string, direction: ChooserDirection): HTMLButtonElement {
    return root.querySelector(`[data-group="${key}"] > .group-row [data-move="${direction}"]`)!;
  }

  it("a group row's move buttons name the group and ask to move its run (D6)", async () => {
    await setUp((host) =>
      host.tree.set([
        column('name', 'Name'),
        group('details', 'Details', [column('amount', 'Amount'), column('date', 'Date')]),
      ]),
    );
    const up = groupMove('details:amount', 'up');

    expect(up.getAttribute('aria-label')).toBe('Move Details up');
    await userEvent.click(up);

    expect(host.groupMoves).toEqual([{ groupId: 'details', originId: 'amount', direction: 'up' }]);
    expect(host.moved).toEqual([]);
  });

  it('a group move button stopped by a kept group is aria-disabled, inert and names it', async () => {
    await setUp((host) =>
      host.tree.set([
        group('details', 'Details', [column('amount', 'Amount')], {
          up: { possible: false, keptIn: 'Contact' },
          down: BLOCKED,
        }),
      ]),
    );
    const up = groupMove('details:amount', 'up');

    expect(up.getAttribute('aria-disabled')).toBe('true');
    expect(description(up)).toBe('stays in group Contact');
    expect(groupMove('details:amount', 'down').getAttribute('aria-describedby')).toBeNull();
    await userEvent.click(up, { force: true });

    expect(host.groupMoves).toEqual([]);
  });
});
