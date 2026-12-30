import { Component, type TemplateRef, computed, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  WjGridCard,
  type WjGridCellContext,
  type WjGridColumn,
  type WjGridEditorContext,
  WjGridFind,
  WjGridRowDetail,
} from '@wojciechjablonski/grid-angular';
import { cell, gridElement, nextFrame, press, settle, useGrid } from './testing/grid-dom';

/* What marks the matches of a find (#882, D9 to D11). */

interface Person {
  readonly id: number;
  readonly name: string;
  readonly ward: string;
}

const person = (id: number, name: string): Person => ({ id, name, ward: 'East' });
const PEOPLE = [person(1, 'Anna Rossi'), person(2, 'Bruno Neri'), person(3, 'Carla Rossi')];

@Component({
  imports: [WjGrid, WjGridCard, WjGridFind, WjGridRowDetail],
  template: `
    <ng-template #split let-row="row">
      <span>{{ row.name.slice(0, 7) }}</span><b>{{ row.name.slice(7) }}</b>
    </ng-template>
    <ng-template #blocks let-row="row">
      @for (word of row.name.split(' '); track $index) {
        <div>{{ word }}</div>
      }
    </ng-template>
    <ng-template #live>{{ word() }}</ng-template>
    <ng-template #own let-value><input [value]="value" /></ng-template>
    @if (hasFind()) {
      <wj-grid-find [for]="isOnOther() ? other : grid" [(text)]="text" />
    }
    @if (hasOtherFind()) {
      <wj-grid-find [for]="other" [text]="text()" />
    }
    <wj-grid
      #grid
      ariaLabel="People"
      [cardBelow]="cards() ? 100 : undefined"
      [columns]="columns()"
      [isCellChanged]="isChanged"
      [openRowDetails]="open()"
      [rowId]="rowId"
      [rows]="rows()"
      [style.height.rem]="20"
      [style.width.rem]="40"
    >
      @if (hasOwnCard()) {
        <ng-template let-row wjGridCard>{{ $any(row).name }}</ng-template>
      }
      @if (hasDetail()) {
        <ng-template let-row [wjGridRowDetail]="rows()">
          <wj-grid ariaLabel="Detail" [columns]="plain" [rows]="[row]" [style.height.rem]="8" />
        </ng-template>
      }
    </wj-grid>
    <wj-grid #other ariaLabel="Others" [columns]="plain" [rows]="people" [style.height.rem]="10" />
  `,
})
class MarksHost {
  readonly people = PEOPLE;
  readonly text = signal('rossi');
  readonly word = signal('Rossi');
  readonly rows = signal<readonly Person[]>(PEOPLE);
  readonly open = signal<Readonly<Record<string, boolean>>>({});
  readonly hasFind = signal(true);
  readonly hasOtherFind = signal(false);
  readonly hasOwnCard = signal(false);
  readonly hasDetail = signal(false);
  readonly isOnOther = signal(false);
  readonly cards = signal(false);
  readonly hasOwnEditor = signal(false);
  readonly look = signal<'text' | 'split' | 'blocks' | 'live'>('text');
  readonly rowId = (row: Person): number => row.id;
  readonly changed = signal<readonly number[]>([]);
  readonly isChanged = (row: Person): boolean => this.changed().includes(row.id);

  private readonly split = viewChild<TemplateRef<WjGridCellContext<Person>>>('split');
  private readonly blocks = viewChild<TemplateRef<WjGridCellContext<Person>>>('blocks');
  private readonly live = viewChild<TemplateRef<WjGridCellContext<Person>>>('live');
  private readonly own = viewChild<TemplateRef<WjGridEditorContext<Person>>>('own');

  readonly plain: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true },
    { id: 'ward', header: 'Ward', field: 'ward' },
  ];
  readonly columns = computed<readonly WjGridColumn<Person>[]>(() => {
    const templates = { split: this.split(), blocks: this.blocks(), live: this.live() };
    const look = this.look();
    const template = look === 'text' ? undefined : templates[look];
    const editor = this.hasOwnEditor() ? this.own() : undefined;
    return [{ ...this.plain[0], editable: true, cell: template, editor }, this.plain[1]];
  });
}

async function show(configure: (host: MarksHost) => void = () => undefined): Promise<{
  fixture: ComponentFixture<MarksHost>;
  host: MarksHost;
}> {
  const fixture = TestBed.createComponent(MarksHost);
  configure(fixture.componentInstance);
  useGrid(fixture);
  await settle();
  return { fixture, host: fixture.componentInstance };
}

const highlight = () => CSS.highlights.get('wj-grid-find');

/** The painted pieces of text, in the grid or anywhere. */
function painted(within: Element = document.body): string[] {
  const ranges = [...(highlight() ?? [])] as Range[];
  return ranges.filter((range) => within.contains(range.startContainer)).map(String);
}

const marked = (word: string): number =>
  document.querySelectorAll(`[data-wj-grid-find~='${word}']`).length;

const markOf = (element: Element): string | null => element.getAttribute('data-wj-grid-find');

afterEach(() => {
  expect(highlight()).toBeUndefined();
});

/** Goes to the next match with the button, which takes the focus as a click does. */
function goOn(): void {
  const next = document.querySelector<HTMLButtonElement>('[aria-label="Next match"]')!;
  next.focus();
  next.click();
}

/** Destroys the page before the check that nothing is left. */
function leave(): void {
  TestBed.resetTestingModule();
}

describe('the text of a match (#882, D9)', () => {
  afterEach(leave);

  it('is painted, with nothing on the value', async () => {
    await show();
    expect(painted()).toEqual(['Rossi', 'Rossi']);
    expect(marked('whole')).toBe(0);
  });

  it('is painted at each place in a value', async () => {
    await show((h) => h.text.set('n'));
    expect(painted(cell(2, 0))).toEqual(['n', 'n']);
  });

  it('is painted over two elements of a template, a range for each', async () => {
    await show((h) => {
      h.look.set('split');
      h.text.set('rossi');
    });
    expect(painted(cell(2, 0))).toEqual(['Ro', 'ssi']);
  });

  it('marks the whole value where a template does not show it as it is', async () => {
    await show((h) => {
      h.look.set('blocks');
      h.text.set('anna rossi');
    });
    expect(painted()).toEqual([]);
    expect(markOf(cell(2, 0))).toBe('whole');
  });

  it('follows a template that changes by itself', async () => {
    const { host } = await show((h) => {
      h.look.set('live');
      h.word.set('…');
    });
    expect(markOf(cell(2, 0))).toBe('whole');
    host.word.set('Rossi');
    await settle();
    await nextFrame();
    expect(painted(cell(2, 0))).toEqual(['Rossi']);
    expect(markOf(cell(2, 0))).toBeNull();
  });

  it('is marked as a whole without the Custom Highlight API', async () => {
    vi.stubGlobal('Highlight', undefined);
    try {
      await show();
      expect(markOf(cell(2, 0))).toBe('whole');
      expect(marked('whole')).toBe(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('is not marked in a cell being edited, and is again after', async () => {
    const { host } = await show();
    cell(2, 0).focus();
    await press('{F2}');
    expect(cell(2, 0).querySelector('input')).not.toBeNull();
    expect(painted()).toEqual(['Rossi']);
    expect(markOf(cell(2, 0))).toBeNull();
    await press('{Escape}');
    await nextFrame();
    expect(painted()).toEqual(['Rossi', 'Rossi']);
    expect(host.text()).toBe('rossi');
  });

  it('is gone to with an editor of the app open, which stays open', async () => {
    await show((h) => h.hasOwnEditor.set(true));
    cell(2, 0).focus();
    await press('{F2}');
    expect(cell(2, 0).querySelector('input')).not.toBeNull();
    goOn();
    goOn();
    await settle();
    expect(markOf(cell(4, 0))).toBe('current');
    expect(cell(2, 0).querySelector('input')).not.toBeNull();
  });
});

describe('the marks in cards (#882, D10)', () => {
  afterEach(leave);

  it('leave out what the grid adds to a value', async () => {
    await show((h) => {
      h.cards.set(true);
      h.rows.set([person(1, 'Changed once')]);
      h.changed.set([1]);
      h.text.set('changed');
    });
    expect(gridElement().querySelector('.card-changed')!.textContent).toBe('Changed');
    expect(painted()).toEqual(['Changed']);
  });

  it('are on the value of a default card', async () => {
    await show((h) => h.cards.set(true));
    expect(painted(gridElement())).toEqual(['Rossi', 'Rossi']);
  });

  it('are on the whole of a card of the app', async () => {
    await show((h) => {
      h.cards.set(true);
      h.hasOwnCard.set(true);
    });
    expect(painted()).toEqual([]);
    expect(marked('whole')).toBe(2);
  });
});

describe('the marks, as the grid changes (#882, D11)', () => {
  afterEach(leave);

  it('follow the rows that are drawn', async () => {
    const many = Array.from({ length: 200 }, (_, id) => person(id, id === 150 ? 'Rossi' : 'Neri'));
    await show((h) => h.rows.set(many));
    expect(painted()).toEqual([]);
    gridElement().scrollTop = gridElement().scrollHeight * 0.75;
    await settle();
    await nextFrame();
    expect(painted()).toEqual(['Rossi']);
  });

  it('are looked for in the cells of the matches only', async () => {
    await show();
    const lookUp = vi.spyOn(gridElement(), 'querySelectorAll');
    cell(1, 1).append(document.createComment('a change'));
    await nextFrame();
    const cells = lookUp.mock.calls.filter(([selector]) => selector.includes('data-col'));
    expect(cells).toHaveLength(2);
  });

  it('come back after a time without rows', async () => {
    const { host } = await show();
    host.rows.set([]);
    await settle();
    await nextFrame();
    expect(painted()).toEqual([]);
    host.rows.set(PEOPLE);
    await settle();
    await nextFrame();
    expect(painted()).toEqual(['Rossi', 'Rossi']);
  });

  it('are not in a grid in a detail', async () => {
    await show((h) => {
      h.hasDetail.set(true);
      h.open.set({ 1: true });
    });
    await nextFrame();
    expect(document.querySelector('[aria-label="Detail"]')).not.toBeNull();
    expect(painted()).toEqual(['Rossi', 'Rossi']);
  });

  it('are apart in two grids of a page', async () => {
    const { host } = await show((h) => h.hasOtherFind.set(true));
    expect(painted()).toHaveLength(4);
    host.hasOtherFind.set(false);
    await settle();
    expect(painted()).toEqual(['Rossi', 'Rossi']);
    expect(painted(gridElement())).toHaveLength(2);
  });

  it('move to another grid with the find', async () => {
    const { host } = await show();
    host.isOnOther.set(true);
    await settle();
    expect(painted(gridElement())).toEqual([]);
    expect(painted()).toHaveLength(2);
  });

  it('go away with the text, and with the find', async () => {
    const { host } = await show((h) => h.look.set('blocks'));
    host.text.set('anna rossi');
    await settle();
    expect(marked('whole')).toBe(1);
    host.text.set('');
    await settle();
    expect(marked('whole')).toBe(0);
    expect(highlight()).toBeUndefined();
    host.text.set('rossi');
    await settle();
    host.hasFind.set(false);
    await settle();
    expect(highlight()).toBeUndefined();
    expect(marked('whole') + marked('current')).toBe(0);
  });
});

describe('the current match (#882, D10)', () => {
  afterEach(leave);

  it('is marked once the user goes to it, and one at a time', async () => {
    await show();
    expect(marked('current')).toBe(0);
    const next = document.querySelector<HTMLButtonElement>('[aria-label="Next match"]')!;
    next.click();
    await settle();
    expect(markOf(cell(2, 0))).toBe('current');
    next.click();
    await settle();
    expect(markOf(cell(2, 0))).toBeNull();
    expect(markOf(cell(4, 0))).toBe('current');
  });

  it('is told apart from the other matches where the whole is marked', async () => {
    await show((h) => {
      h.cards.set(true);
      h.hasOwnCard.set(true);
    });
    document.querySelector<HTMLButtonElement>('[aria-label="Next match"]')!.click();
    await settle();
    expect(marked('whole')).toBe(2);
    expect(marked('current')).toBe(1);
  });
});
