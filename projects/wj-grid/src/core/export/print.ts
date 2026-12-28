import type { WjGridTable } from '../model/wj-grid-table';
import { fillPrintDocument } from './print-document';

/** How {@link wjGridPrint} prints. */
export interface WjGridPrintOptions {
  /** Above the table on the first sheet, and the title of the document. */
  readonly title?: string;
  /**
   * Whether to ask for landscape. Some browsers then do not let the user change it, others ignore it.
   */
  readonly landscape?: boolean;
}

/** A frame that may not print says nothing: how long to wait for the browser to begin, in ms. */
const BEGIN_LIMIT = 3000;
/** A phone may read the document after it said it was done, in ms. */
const REMOVE_DELAY = 60_000;

/**
 * Prints a table, all its sheets, without the app around it (#291):
 *
 * ```ts
 * await wjGridPrint(gridApi.getTable(), { title: 'Visits of March' });
 * ```
 *
 * Rows in closed groups or under closed rows are left out. To print them, open them in the table:
 * `rows: table.rows.map((row) => ({ ...row, isOpen: true }))`.
 *
 * The promise resolves when the browser is done with the document; whether the user printed is not
 * known. It is rejected with an `Error` when the browser cannot print it, or the table has no
 * columns.
 */
export async function wjGridPrint(
  table: WjGridTable,
  options: WjGridPrintOptions = {},
): Promise<void> {
  if (table.columns.length === 0) {
    throw new Error('wj-grid: a table without columns cannot be printed.');
  }
  // It is written later: the app may change its table meanwhile.
  const kept = { ...table, rows: [...table.rows], columns: [...table.columns] };
  const frame = hiddenFrame();
  try {
    await added(frame);
    fillPrintDocument(frame.contentDocument!, kept, options);
    await printed(frame.contentWindow!);
  } catch (error) {
    frame.remove();
    throw new Error('wj-grid: the browser did not print the table.', { cause: error });
  }
  setTimeout(() => frame.remove(), REMOVE_DELAY);
}

function hiddenFrame(): HTMLIFrameElement {
  const frame = document.createElement('iframe');
  frame.tabIndex = -1;
  // Never `display: none`: some browsers print nothing then.
  Object.assign(frame.style, {
    position: 'fixed',
    width: '0',
    height: '0',
    border: '0',
    visibility: 'hidden',
  });
  return frame;
}

/** Firefox gives the frame another document until it has loaded. */
function added(frame: HTMLIFrameElement): Promise<unknown> {
  return new Promise((loaded) => {
    frame.addEventListener('load', loaded, { once: true });
    document.body.append(frame);
  });
}

function printed(view: Window): Promise<void> {
  return new Promise((done, fail) => {
    const limit = setTimeout(() => fail(new Error('It did not begin.')), BEGIN_LIMIT);
    view.addEventListener('beforeprint', () => clearTimeout(limit), { once: true });
    view.addEventListener(
      'afterprint',
      () => {
        clearTimeout(limit);
        done();
      },
      { once: true },
    );
    try {
      view.print();
    } catch (error) {
      clearTimeout(limit);
      fail(error);
    }
  });
}
