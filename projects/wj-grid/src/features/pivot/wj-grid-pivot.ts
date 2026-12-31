import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  type OnChanges,
  type OnDestroy,
  type SimpleChanges,
  computed,
  effect,
  inject,
  input,
  isDevMode,
  output,
  signal,
  untracked,
} from '@angular/core';
import type { PivotPort } from '../../core/contracts/pivot-port';
import { WJ_GRID_PIVOT_EN, type WjGridPivotTexts } from '../../core/i18n/pivot-texts';
import { focusedFrom } from '../../core/logic/shadow-root';
import { gridPortsOf } from '../../core/services/grid-ports';
import { PivotColumns } from './pivot-columns';
import { PivotEditor } from './pivot-editor';
import type { PivotField, PivotList } from './pivot-fields';
import { pivotProblems } from './pivot-problems';
import { type PivotFieldMove, WjGridPivotList } from './wj-grid-pivot-list';

/** The place of a grid that this component has taken. */
interface BoundPivot {
  readonly port: PivotPort;
  readonly columns: PivotColumns;
  readonly editor: PivotEditor;
  /** Leaves the place free. */
  readonly unbind: () => void;
}

/** For the ids of the title and of the switch. */
let panels = 0;

/**
 * Shows the rows of a `wj-grid` as a pivot (#888): a row for each value of the columns in `groupBy`,
 * a column for each value of those in `pivot`, and a total where they meet. A sibling of the grid,
 * bound with a template reference:
 *
 * ```html
 * <wj-grid #grid [rows]="shifts()" [columns]="columns" [groupBy]="['ward']" [(pivot)]="pivot" />
 * <wj-grid-pivot [for]="grid" />
 * ```
 *
 * In it people turn the pivot on, and choose its rows, columns and values: it writes the `groupBy`
 * and the `pivot` of the grid. For a pivot that only the app changes, hide it with `hidden`.
 *
 * While the `pivot` of the grid is `null` it changes nothing. The filters choose the rows that are
 * counted. A server makes the pivot of its rows with `wjGridRemotePivot`; with the rows of another
 * server, or in a tree, there is none. One for each grid: a second one is refused with a dev
 * warning.
 */
@Component({
  selector: 'wj-grid-pivot',
  imports: [WjGridPivotList],
  templateUrl: './wj-grid-pivot.html',
  styleUrl: './wj-grid-pivot.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridPivotPanel implements OnChanges, OnDestroy {
  /** The grid that is pivoted: a template reference to a `wj-grid`. */
  readonly for = input.required<object>();
  /** The words, in English by default; `WJ_GRID_PIVOT_IT` has the Italian ones. */
  readonly texts = input<WjGridPivotTexts>(WJ_GRID_PIVOT_EN);
  /**
   * The most columns that are made. Beyond them only the totals of the rows are shown, and
   * `tooManyColumns` says so.
   */
  readonly maxColumns = input(200);
  /** There would be this many columns, more than `maxColumns`. */
  readonly tooManyColumns = output<number>();

  /** @internal */
  protected readonly id = `wj-grid-pivot-${++panels}`;
  /** @internal */
  protected readonly announcement = signal('');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly bound = signal<BoundPivot | null>(null);
  /** What the panel is about; `null` when the grid can have no pivot. @internal */
  protected readonly shown = computed(() => {
    const bound = this.bound();
    return bound && !bound.port.isRefused() ? bound : null;
  });
  /** How many columns there would be, when they are too many; else 0. */
  private readonly excess = computed(() => {
    const bound = this.bound();
    return bound?.port.isShown() ? bound.columns.excess() : 0;
  });
  /** Why the columns are not there; empty when they are. @internal */
  protected readonly tooMany = computed(() => {
    const count = this.excess();
    return count > 0 ? this.texts().tooManyColumns(count, this.maxColumns()) : '';
  });

  constructor() {
    effect(() => {
      const count = this.excess();
      if (count > 0) {
        untracked(() => this.tellExcess(count));
      }
    });
    if (isDevMode()) {
      this.warnOfProblems();
    }
  }

  /** Binds when `for` changes. */
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['for']) {
      this.leave();
      this.bindTo(this.for());
    }
  }

  /** The grid shows its own columns again. */
  ngOnDestroy(): void {
    this.leave();
  }

  /**
   * Safari does not focus a box that is clicked, and the focus decides where a change is said.
   * @internal
   */
  protected toggle(panel: BoundPivot, box: HTMLInputElement): void {
    box.focus();
    if (box.checked) {
      panel.editor.turnOn();
      this.sayColumns(panel, '');
    } else {
      panel.editor.turnOff();
    }
  }

  /** @internal */
  protected add(panel: BoundPivot, { name }: PivotList, columnId: string): void {
    panel.editor.add(name, columnId);
    const added = panel.editor
      .lists()
      .find((list) => list.name === name)
      ?.fields.at(-1);
    this.say(panel, this.texts().added(added?.name ?? '', this.texts().listNames[name]));
  }

  /** @internal */
  protected remove(panel: BoundPivot, { name }: PivotList, field: PivotField): void {
    panel.editor.remove(name, field.key);
    this.say(panel, this.texts().removed(field.name, this.texts().listNames[name]));
  }

  /** @internal */
  protected move(panel: BoundPivot, { name, fields }: PivotList, move: PivotFieldMove): void {
    const { field, to } = move;
    panel.editor.swap(name, field.key, fields[to].key);
    this.say(panel, this.texts().moved(field.name, to + 1, fields.length));
  }

  private say(panel: BoundPivot, change: string): void {
    if (panel.port.isRemote()) {
      panel.port.announcer.announce(change);
    }
    this.sayColumns(panel, `${change}. `);
  }

  /** How many columns there are now, or once a server has said it (#889, D7). */
  private sayColumns(panel: BoundPivot, change: string): void {
    const { announcer, isRemote } = panel.port;
    if (isRemote()) {
      announcer.announceLater(() => this.columnCount(panel));
    } else {
      announcer.announce(change + this.columnCount(panel));
    }
  }

  /** Without the column of the labels. */
  private columnCount({ columns }: BoundPivot): string {
    return this.texts().columnCount(columns.columns().length - 1);
  }

  private bindTo(grid: object): void {
    const port = gridPortsOf(grid)?.pivot;
    const columns = port && new PivotColumns(port, this.texts, this.maxColumns);
    const free = columns && port.bind(columns, () => this.leave());
    if (free) {
      const hush = port.announcer.speakThrough({
        announcement: this.announcement,
        hasFocus: () => this.host.contains(focusedFrom(this.host)),
      });
      const unbind = (): void => {
        hush();
        free();
      };
      this.bound.set({ port, columns, editor: new PivotEditor(port, this.texts), unbind });
    } else if (isDevMode()) {
      console.warn(
        port
          ? 'wj-grid-pivot: a second one is bound to this grid and is ignored; bind one per grid.'
          : 'wj-grid-pivot: `for` is not a wj-grid; bind it with a template reference.',
      );
    }
  }

  /** Each once, as a problem comes back with each change of what it is read from. */
  private warnOfProblems(): void {
    const said = new Set<string>();
    effect(() => {
      const port = this.bound()?.port;
      for (const problem of port ? pivotProblems(port) : []) {
        if (!said.has(problem)) {
          said.add(problem);
          console.warn(`wj-grid-pivot: ${problem}`);
        }
      }
    });
  }

  private leave(): void {
    untracked(this.bound)?.unbind();
    this.bound.set(null);
  }

  private tellExcess(count: number): void {
    const text = this.tooMany();
    this.tooManyColumns.emit(count);
    this.bound()?.port.announcer.announceLater(() => text);
    if (isDevMode()) {
      console.warn(`wj-grid-pivot: ${text}`);
    }
  }
}
