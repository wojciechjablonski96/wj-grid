import {
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  createElement,
  memo,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { WjGridColumnBase } from '../../../../projects/wj-grid/src/core/model/wj-grid-column-base';
import type { WjGridSortKey } from '../../../../projects/wj-grid/src/core/model/wj-grid-sort';
import { type DrawnRow, GridEngine, ROW_HEIGHT } from './grid-engine';
import { onWrite, signal } from './signals';

/** A column in React: a cell is drawn by a function. */
export type WjGridColumn<T> = WjGridColumnBase<T, (context: { row: T }) => ReactNode>;

export interface WjGridProps<T> {
  readonly rows: readonly T[];
  readonly columns: readonly WjGridColumn<T>[];
  readonly rowId: (row: T) => string | number;
  readonly label: string;
  /** The sort the app holds; without it the grid holds its own. */
  readonly sort?: readonly WjGridSortKey[];
  readonly onSortChange?: (sort: readonly WjGridSortKey[]) => void;
}

export function WjGrid<T>(props: WjGridProps<T>) {
  const host = useRef<HTMLElement>(null);
  const latest = useRef(props);
  const [{ engine, inputs }] = useState(() => engineOf(latest));
  const view = useSyncExternalStore(onWrite, engine.view);
  const [, showProps] = useState(0);

  // The app's values go in after a render that React keeps, never during one it may drop.
  useLayoutEffect(() => {
    latest.current = props;
    inputs.rows.set(props.rows);
    inputs.columns.set(props.columns);
    if (props.sort) {
      inputs.sort.set(props.sort);
    }
  });
  useLayoutEffect(() => engine.attach(host.current!), [engine]);
  useLayoutEffect(() => engine.rendered(view));

  const onKeyDown = useCallback((event: KeyboardEvent) => {
    engine.onKeyDown(event.nativeEvent);
    // An app that says no to a sort does not render: the grid does, and takes its value again.
    showProps((count) => count + 1);
  }, []);
  const active = view.active?.kind === 'cell' ? view.active : null;
  return createElement(
    'wj-grid',
    {
      ref: host,
      tabIndex: -1,
      onKeyDown,
      onFocus: (event: FocusEvent) => engine.onFocusIn(event.nativeEvent),
      onBlur: (event: FocusEvent) => engine.onFocusOut(event.nativeEvent),
      onClick: (event: { nativeEvent: MouseEvent }) => {
        engine.onClick(event.nativeEvent);
        showProps((count) => count + 1);
      },
      onScroll: () => engine.onScroll(),
    },
    <div
      role="grid"
      aria-label={props.label}
      aria-rowcount={view.rowCount + 1}
      aria-colcount={view.columns.length}
      style={{ minWidth: `${view.tableMinWidth}rem` }}
    >
      <div role="row" className="row header" aria-rowindex={1}>
        {view.columns.map(({ id, source }, column) => {
          const sorted = view.sortState.get(id);
          return (
            <div
              key={id}
              role="columnheader"
              data-wj-grid-cell=""
              data-row={0}
              data-col={column}
              aria-colindex={column + 1}
              aria-sort={sorted && (sorted.direction === 'asc' ? 'ascending' : 'descending')}
              tabIndex={active?.row === 0 && active.column === column ? 0 : -1}
              style={sizeOf(view.layout.get(id)!)}
            >
              {source.header}
              {sorted && (sorted.direction === 'asc' ? ' ↑' : ' ↓')}
            </div>
          );
        })}
      </div>
      <div role="rowgroup" className="body" style={{ height: view.rowCount * ROW_HEIGHT }}>
        {view.rows.map(({ row, key, index }) => (
          <Row
            key={key as string}
            row={row}
            index={index}
            engine={engine as never}
            columns={view.columns as never}
            layout={view.layout}
            activeColumn={active?.row === index + 1 ? active.column : -1}
          />
        ))}
      </div>
      <div role="status" className="hidden">
        {view.announcement}
      </div>
    </div>,
  );
}

function engineOf<T>(latest: { current: WjGridProps<T> }) {
  const { rows, columns, sort, rowId } = latest.current;
  const inputs = { rows: signal(rows), columns: signal(columns), sort: signal(sort ?? []) };
  const engine = new GridEngine<T, WjGridColumn<T>>({
    ...inputs,
    rowId,
    sorted: (next) => latest.current.onSortChange?.(next),
  });
  return { engine, inputs };
}

type View<T> = ReturnType<GridEngine<T, WjGridColumn<T>>['view']>;

interface RowProps<T> extends Omit<DrawnRow<T>, 'key'> {
  readonly engine: GridEngine<T, WjGridColumn<T>>;
  readonly columns: View<T>['columns'];
  readonly layout: View<T>['layout'];
  /** The column of the active cell when it is in this row, else -1. */
  readonly activeColumn: number;
}

/** Drawn again only when something of its own changed: a move of the focus draws two rows. */
const Row = memo(function Row({
  row,
  index,
  engine,
  columns,
  layout,
  activeColumn,
}: RowProps<unknown>) {
  drawn.rows++;
  return (
    <div
      role="row"
      className="row"
      aria-rowindex={index + 2}
      style={{ transform: `translateY(${index * ROW_HEIGHT}px)` }}
    >
      {columns.map(({ id, source }, column) => (
        <div
          key={id}
          role={source.rowHeader ? 'rowheader' : 'gridcell'}
          data-wj-grid-cell=""
          data-row={index + 1}
          data-col={column}
          aria-colindex={column + 1}
          tabIndex={activeColumn === column ? 0 : -1}
          style={sizeOf(layout.get(id)!)}
        >
          {source.cell ? source.cell({ row }) : engine.textOf(column, row)}
        </div>
      ))}
    </div>
  );
});

/** How many rows React drew, for the measures. */
export const drawn = { rows: 0 };

function sizeOf({
  flex,
  minWidth,
  maxWidth,
}: {
  flex: string;
  minWidth: number | null;
  maxWidth: number | null;
}) {
  return {
    flex,
    minWidth: minWidth === null ? undefined : `${minWidth}rem`,
    maxWidth: maxWidth === null ? undefined : `${maxWidth}rem`,
  };
}
