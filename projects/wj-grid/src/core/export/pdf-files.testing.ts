/* A PDF taken apart as its table of places says, without a library that would forgive errors. */

const LATIN = new TextDecoder('windows-1252');

export interface PdfObjects {
  /** Each object by its number: its text, or the dictionary of a stream. */
  readonly texts: ReadonlyMap<number, string>;
  /** The content of the streams. */
  readonly streams: ReadonlyMap<number, string>;
  /** What the last dictionary says, such as `/Root`. */
  readonly trailer: string;
}

interface Stream {
  readonly id: number;
  readonly dictionary: string;
  readonly bytes: Uint8Array<ArrayBuffer>;
}

async function inflated(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The stream that starts exactly there. */
async function streamAt(file: Uint8Array<ArrayBuffer>, start: number): Promise<Stream> {
  const head = /^(\d+) 0 obj\n<<(.*?)\/Length (\d+)>>stream\n/s.exec(
    LATIN.decode(file.subarray(start, start + 20_000)),
  );
  if (!head) {
    throw new Error(`no stream at ${start}`);
  }
  const from = start + head[0].length;
  const to = from + Number(head[3]);
  expect(LATIN.decode(file.subarray(to, to + 18))).toBe('\nendstream\nendobj\n');
  return { id: Number(head[1]), dictionary: head[2], bytes: await inflated(file.slice(from, to)) };
}

function numbersOf(dictionary: string, name: string): readonly number[] {
  const found = new RegExp(`/${name}\\s?\\[?([\\d ]+)`).exec(dictionary);
  return found ? found[1].trim().split(' ').map(Number) : [];
}

/** The objects of a pack, each where the head of the pack says. */
function unpacked({ dictionary, bytes }: Stream): readonly (readonly [number, string])[] {
  const text = LATIN.decode(bytes);
  const [count] = numbersOf(dictionary, 'N');
  const [first] = numbersOf(dictionary, 'First');
  const head = text.slice(0, first).trim().split(' ').map(Number);
  expect(head.length).toBe(count * 2);
  return Array.from({ length: count }, (_, index) => {
    const start = first + head[index * 2 + 1];
    const end = index + 1 < count ? first + head[index * 2 + 3] - 1 : text.length;
    return [head[index * 2], text.slice(start, end)];
  });
}

/** Reads a file from its end, as a program does. */
export async function objectsOf(file: Blob): Promise<PdfObjects> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  expect(LATIN.decode(bytes.subarray(0, 9))).toBe('%PDF-1.7\n');
  const end = /startxref\n(\d+)\n%%EOF\n$/.exec(LATIN.decode(bytes.subarray(-40)))!;
  const table = await streamAt(bytes, Number(end[1]));
  expect(numbersOf(table.dictionary, 'W')).toEqual([1, 4, 2]);
  const view = new DataView(table.bytes.buffer);
  expect(view.byteLength).toBe(numbersOf(table.dictionary, 'Size')[0] * 7);
  // The first place is the head of the list of free objects, always with these numbers.
  expect([...table.bytes.subarray(0, 7)]).toEqual([0, 0, 0, 0, 0, 0xff, 0xff]);
  const texts = new Map<number, string>();
  const streams = new Map<number, string>();
  const packs = new Map<number, readonly (readonly [number, string])[]>();
  for (let id = 1; id < view.byteLength / 7; id++) {
    if (view.getUint8(id * 7) === 1) {
      const stream = await streamAt(bytes, view.getUint32(id * 7 + 1));
      expect(stream.id).toBe(id);
      texts.set(id, stream.dictionary);
      streams.set(id, LATIN.decode(stream.bytes));
      if (stream.dictionary.includes('/ObjStm')) {
        packs.set(id, unpacked(stream));
      }
    }
  }
  for (let id = 1; id < view.byteLength / 7; id++) {
    if (view.getUint8(id * 7) === 2) {
      const [number, text] = packs.get(view.getUint32(id * 7 + 1))![view.getUint16(id * 7 + 5)];
      expect(number).toBe(id);
      texts.set(id, text);
    }
  }
  return { texts, streams, trailer: table.dictionary };
}
