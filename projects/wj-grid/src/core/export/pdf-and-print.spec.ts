import type { WjGridTable } from '../model/wj-grid-table';
import { wjGridPdf } from './pdf';
import { readPdf } from './pdf-pages.testing';
import { fillPrintDocument } from './print-document';
import { rowOf, tableOf } from './xlsx-files.testing';

/* What is on paper is the same by both ways (#893): rows, sides and bold. */

interface PaperText {
  readonly text: string;
  readonly isAtEnd: boolean;
  readonly isBold: boolean;
}

function printed(table: WjGridTable): readonly PaperText[] {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  fillPrintDocument(frame.contentDocument!, table, {});
  const texts = [...frame.contentDocument!.querySelectorAll('th, td')].map((cell) => {
    const { textAlign, fontWeight } = frame.contentWindow!.getComputedStyle(cell);
    const isBold = fontWeight === '700';
    return { text: cell.textContent, isAtEnd: textAlign === 'right', isBold };
  });
  frame.remove();
  return texts.filter(({ text }) => text !== '');
}

async function written(table: WjGridTable): Promise<readonly PaperText[]> {
  const { width, texts } = (await readPdf(await wjGridPdf(table))).pages[0];
  const margin = (12 / 25.4) * 72;
  // The columns are equally wide; 4 points are left at the side of a text.
  const column = (width - 2 * margin) / table.columns.length;
  return texts.slice(0, -1).map(({ text, x, width: length, isBold }) => {
    const toEnd = column - ((x + length - margin) % column);
    return { text, isAtEnd: Math.abs(toEnd - 4) < 0.5, isBold };
  });
}

describe('the PDF and the print of a table', () => {
  it('have the same rows, with the same texts at the end and in bold', async () => {
    const number = (value: number) => ({ text: `${value}`, value });
    const table = tableOf(
      [
        rowOf([{ text: 'All' }, number(9), { text: 'pinned' }], { kind: 'pinned' }),
        rowOf([{ text: 'Italy' }, number(3), { text: '' }], { kind: 'group' }),
        rowOf([{ text: 'Rome' }, number(1), { text: '1' }], { level: 1 }),
        rowOf([number(2), { text: 'none' }, { text: 'x' }], { level: 1 }),
        rowOf([{ text: 'Total' }, number(3), { text: '' }], { kind: 'footer', level: 1 }),
        rowOf([{ text: 'Spain' }, number(6), { text: '' }], { kind: 'group', isOpen: false }),
        rowOf([{ text: 'Madrid' }, number(6), { text: 'y' }], { level: 1 }),
      ],
      { columns: ['Place', 'Count', 'Note'].map((header) => ({ id: header, header, width: 9 })) },
    );
    const texts = await written(table);
    expect(texts.map(({ text }) => text)).not.toContain('Madrid');
    expect(texts.some(({ isAtEnd, isBold }) => isAtEnd && !isBold)).toBe(true);
    expect(texts).toEqual(printed(table));
  });
});
