import { hexText, PdfFile, ref } from './pdf-file';
import { objectsOf } from './pdf-files.testing';

describe('the file of a PDF', () => {
  it('has each object where its table of places says', async () => {
    const file = new PdfFile();
    const later = file.reserve();
    const early = file.add(`<</Next ${ref(later)}>>`);
    const stream = file.reserve();
    await file.setStream(stream, 'q Q', '/Kind/Test');
    file.set(later, '[1 2]');
    const { texts, streams, trailer } = await objectsOf(await file.end(`/Root ${ref(early)}`));
    expect(texts.get(early)).toBe('<</Next 1 0 R>>');
    expect(texts.get(later)).toBe('[1 2]');
    expect(texts.get(stream)).toContain('/Kind/Test');
    expect(streams.get(stream)).toBe('q Q');
    expect(trailer).toContain('/Root 2 0 R');
  });

  it('packs many objects by 500', async () => {
    const file = new PdfFile();
    const ids = Array.from({ length: 1200 }, (_, index) => file.add(`(${index})`));
    await file.flush();
    const more = file.add('(last)');
    const { texts } = await objectsOf(await file.end(''));
    expect(ids.map((id) => texts.get(id))).toEqual(ids.map((_, index) => `(${index})`));
    expect(texts.get(more)).toBe('(last)');
    expect([...texts.values()].filter((text) => text.includes('/ObjStm')).length).toBe(3);
  });

  it('writes a stream of bytes, also a large one', async () => {
    const file = new PdfFile();
    const id = file.reserve();
    await file.setStream(id, new Uint8Array(300_000).fill(65));
    const { streams } = await objectsOf(await file.end(''));
    expect(streams.get(id)).toBe('A'.repeat(300_000));
  });

  it('is of its type, and the same each time', async () => {
    const write = async (): Promise<Blob> => {
      const file = new PdfFile();
      file.add('[1]');
      return file.end('');
    };
    const [first, second] = [await write(), await write()];
    expect(first.type).toBe('application/pdf');
    expect(await first.text()).toBe(await second.text());
  });

  it('refuses more objects than readers take', () => {
    const file = new PdfFile();
    for (let count = 0; count < 4_194_304; count++) {
      file.reserve();
    }
    expect(() => file.reserve()).toThrow(RangeError);
  });

  it('writes a text in codes', () => {
    expect(hexText('a)😀')).toBe('<FEFF00610029d83dde00>');
  });
});
