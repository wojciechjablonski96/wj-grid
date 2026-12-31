import type { WjGridTable, WjGridTableCell, WjGridTableRow } from '../model/wj-grid-table';

/* Tables to write, and an Excel file taken apart again. */

export const rowOf = (
  cells: readonly WjGridTableCell[],
  place: Partial<WjGridTableRow> = {},
): WjGridTableRow => ({ kind: 'row', level: 0, isOpen: true, cells, ...place });

export function tableOf(
  rows: readonly WjGridTableRow[],
  change: Partial<WjGridTable> = {},
): WjGridTable {
  return {
    locale: 'en',
    isRtl: false,
    columns: [{ id: 'a', header: 'A', width: 5 }],
    rows,
    ...change,
  };
}

async function unpacked(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(stream).text();
}

/** As the browser counts it: `gzip` ends with the checksum and the size. */
async function checksumOf(text: string): Promise<number> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  const buffer = await new Response(stream).arrayBuffer();
  return new DataView(buffer).getUint32(buffer.byteLength - 8, true);
}

/** The files of a ZIP by name, found from its end as a program does. */
export async function filesOf(file: Blob): Promise<ReadonlyMap<string, string>> {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  const end = buffer.byteLength - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const files = new Map<string, string>();
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const packedSize = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    const local = view.getUint32(at + 42, true);
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    const start = local + 30 + view.getUint16(local + 26, true);
    const text = await unpacked(new Uint8Array(buffer, start, packedSize));
    expect(new TextEncoder().encode(text)).toHaveLength(view.getUint32(at + 24, true));
    expect(view.getUint32(at + 16, true)).toBe(await checksumOf(text));
    // The checksum and both sizes, said twice.
    const said = (from: number): string => new Uint8Array(buffer, from, 12).join();
    expect(said(local + 14)).toBe(said(at + 16));
    files.set(name, text);
    at += 46 + nameLength;
  }
  return files;
}

export function parsed(xml: string): Document {
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  expect(document.querySelector('parsererror')).toBeNull();
  return document;
}
