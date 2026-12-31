import { Pause } from './pause';
import { wjGridPdf } from './pdf';
import { DrawnFont } from './pdf-drawn-font';
import { hexText, PdfFile } from './pdf-file';
import { objectsOf } from './pdf-files.testing';
import { type ReadPage, readPdf } from './pdf-pages.testing';
import { rowOf, tableOf } from './xlsx-files.testing';

const pagesOf = async (texts: readonly string[], change = {}): Promise<readonly ReadPage[]> => {
  const table = tableOf(
    texts.map((text) => rowOf([{ text }])),
    change,
  );
  return (await readPdf(await wjGridPdf(table))).pages;
};

/** The texts of the rows as a program finds them. */
const readBack = async (texts: readonly string[], change = {}): Promise<readonly string[]> =>
  (await pagesOf(texts, change)).flatMap((page) => page.texts.map(({ text }) => text).slice(1, -1));

describe('a font that the browser draws', () => {
  afterEach(() => vi.restoreAllMocks());

  it('has each glyph once, by its direction', () => {
    const font = new DrawnFont('R', false);
    expect(font.show(['Ł', 'ó', 'Ł'], false, 9)).toBe('/R0 9 Tf <000100> Tj');
    expect(font.show(['ó', 'ź'], false, 14)).toBe('/R0 14 Tf <0102> Tj');
    expect(font.show([' '], false, 9)).not.toBe(font.show([' '], true, 9));
    expect(font.show([], false, 9)).toBe('');
  });

  it('is more fonts for more than 255 glyphs', () => {
    const font = new DrawnFont('B', true);
    const texts = Array.from({ length: 257 }, (_, index) => String.fromCharCode(0x4e00 + index));
    expect(font.show(texts.slice(0, 254), false, 9)).toMatch(/^\/B0 9 Tf <0001[\da-f]+fd> Tj$/);
    expect(font.show(texts.slice(253), false, 9)).toBe('/B0 9 Tf <fdfe> Tj /B1 9 Tf <0001> Tj');
  });

  it('writes each of its fonts, with the glyphs that are left in the last', async () => {
    const text = String.fromCharCode(...Array.from({ length: 300 }, (_, index) => 0x4e00 + index));
    const columns = [{ id: 'a', header: 'A', width: 30 }];
    const file = await wjGridPdf(tableOf([rowOf([{ text }])], { columns }));
    const objects = [...(await objectsOf(file)).texts.values()];
    expect(objects.some((object) => /\/R0 \d+ 0 R\/R1 \d+ 0 R/.test(object))).toBe(true);
    const lastCodes = objects.map((object) => /\/Type3.*\/LastChar (\d+)/.exec(object)?.[1]);
    expect(lastCodes.filter(Boolean)).toEqual(['255', '45']);
    expect((await readBack([text], { columns })).join('')).toBe(text);
  });

  it('draws only what is on a sheet, and once', async () => {
    const draw = vi.spyOn(CanvasRenderingContext2D.prototype, 'fillText');
    const font = new DrawnFont('R', false);
    font.widthOf(['Ł', 'ó', 'd', 'ź'], false);
    font.show(['Ł', 'ź', 'Ł'], false, 9);
    expect(draw).not.toHaveBeenCalled();
    const entries = await font.write(new PdfFile(), new Pause());
    expect(draw.mock.calls.map(([text]) => text)).toEqual(['Ł', 'ź']);
    expect(entries).toMatch(/^\/R0 \d+ 0 R$/);
  });

  it('is not made for a table that does not need it', async () => {
    const make = vi.spyOn(document, 'createElement');
    await wjGridPdf(tableOf([rowOf([{ text: 'Müller' }])]));
    expect(make).not.toHaveBeenCalled();
  });

  it('is found and copied as text, whatever its alphabet', async () => {
    const texts = [
      'Łódź żółć',
      'Ελλάδα',
      'Привет (12)',
      '東京都',
      'हिन्दी भाषा',
      '٢٠٢٥/١٢/٣١',
      'Ł ⭐️ 👩‍💻',
    ];
    expect(await readBack(texts, { columns: [{ id: 'a', header: 'A', width: 30 }] })).toEqual(
      texts,
    );
  });

  it('is found and copied in the order of reading, from right to left', async () => {
    const texts = ['שלום עולם', 'محمد علي', 'می\u200cخواهم', 'שלום 12', 'שלום abc', 'שלום (עולם)'];
    for (const isRtl of [true, false]) {
      const columns = [{ id: 'a', header: 'A', width: 30 }];
      expect(await readBack(texts, { columns, isRtl })).toEqual(texts);
    }
  });

  it('is bold in the header and in groups', async () => {
    const table = tableOf(
      [rowOf([{ text: 'Łódź' }], { kind: 'group' }), rowOf([{ text: 'Żary' }])],
      { columns: [{ id: 'a', header: 'Święto', width: 10 }] },
    );
    const { streams, texts } = await objectsOf(await wjGridPdf(table));
    const shown = [...streams.values()].join('\n').match(/\/[RB]0 9 Tf <\d+>/g);
    expect(shown).toEqual([
      '/B0 9 Tf <000102030405>',
      '/B0 9 Tf <06070809>',
      '/R0 9 Tf <00010203>',
    ]);
    expect([...texts.values()].some((text) => text.includes('/FontName/Drawn-Bold'))).toBe(true);
  });

  it('has the first characters of a line that is one long glyph, and its whole text', async () => {
    const text = `א${'1'.repeat(255)}😀 last`;
    const columns = [{ id: 'a', header: 'A', width: 600 }];
    const paper = { width: 1500, height: 200 };
    const file = await wjGridPdf(tableOf([rowOf([{ text }])], { columns }), { paper });
    const streams = [...(await objectsOf(file)).streams.values()];
    const all = streams.join('\n');
    expect(all).toContain(`/Span<</ActualText${hexText(text)}>>BDC`);
    // The emoji is of two units, of which only one would fit.
    const listed = /<00> <((?:[\da-f]{4})+)>\n/.exec(all)![1];
    expect(listed.length / 4).toBe(255);
  });

  it('loses nothing of a long text without spaces', async () => {
    const text = 'ស្ត្រី'.repeat(50);
    const columns = [{ id: 'a', header: 'A', width: 600 }];
    const paper = { width: 1500, height: 200 };
    const file = await wjGridPdf(tableOf([rowOf([{ text }])], { columns }), { paper });
    const streams = [...(await objectsOf(file)).streams.values()].join('\n');
    expect(streams).toContain(`/Span<</ActualText${hexText(text)}>>BDC`);
  });

  it('has the letter from which some programs take the size of a font', async () => {
    const file = await wjGridPdf(tableOf([rowOf([{ text: 'שלום 12' }])]));
    const fonts = [...(await objectsOf(file)).texts.values()].filter((text) =>
      text.includes('/Type3'),
    );
    expect(fonts).toHaveLength(1);
    expect(fonts[0]).toContain('/Differences[0/g0/m]');
    expect(fonts[0]).toMatch(/\/LastChar 1\/Widths\[[\d.]+ 45\]/);
  });

  it('refuses a browser that gives false pixels', async () => {
    vi.spyOn(CanvasRenderingContext2D.prototype, 'getImageData').mockImplementation(
      (_x, _y, width, height) =>
        new ImageData(new Uint8ClampedArray(4 * width * height).fill(255), width, height),
    );
    await expect(wjGridPdf(tableOf([rowOf([{ text: 'Łódź' }])]))).rejects.toThrow('wj-grid: ');
    await expect(wjGridPdf(tableOf([rowOf([{ text: 'Lodz' }])]))).resolves.toBeInstanceOf(Blob);
  });
});
