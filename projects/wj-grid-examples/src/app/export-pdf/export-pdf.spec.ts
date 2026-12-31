import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { ExportPdf } from './export-pdf';

const A4_UPRIGHT = '/MediaBox[0 0 595.28 841.89]';
const A4_ON_ITS_SIDE = '/MediaBox[0 0 841.89 595.28]';

/** The objects of a PDF, which are packed in the one compressed stream that lists them. */
async function objectsIn(file: Blob): Promise<string> {
  const latin = new TextDecoder('windows-1252');
  const bytes = await file.arrayBuffer();
  const pack = /\/Type\/ObjStm.*?\/Length (\d+)>>stream\n/s.exec(latin.decode(bytes))!;
  const start = pack.index + pack[0].length;
  const packed = new Blob([bytes.slice(start, start + Number(pack[1]))]);
  return new Response(packed.stream().pipeThrough(new DecompressionStream('deflate'))).text();
}

describe('ExportPdf', () => {
  let fixture: ComponentFixture<ExportPdf>;
  let example: HTMLElement;
  let files: Blob[];
  let names: string[];

  beforeEach(async () => {
    files = [];
    names = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation(
      (file) => `blob:${files.push(file as Blob)}`,
    );
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    fixture = TestBed.createComponent(ExportPdf);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('saves a PDF', async () => {
    example.querySelector('button')!.click();
    await vi.waitFor(() => expect(names).toEqual(['price-list.pdf']));
    expect(files[0].type).toBe('application/pdf');
    expect(await files[0].slice(0, 5).text()).toBe('%PDF-');
    expect(await objectsIn(files[0])).toContain(A4_UPRIGHT);
    expect(example.querySelector('[role=status]')?.textContent).toBe('');
  });

  it('turns the sheet on its side', async () => {
    example.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    example.querySelector('button')!.click();
    await vi.waitFor(() => expect(files).toHaveLength(1));
    expect(await objectsIn(files[0])).toContain(A4_ON_ITS_SIDE);
  });

  it('says that the file could not be made', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    example.querySelector('button')!.click();
    await vi.waitFor(() =>
      expect(example.querySelector('[role=status]')?.textContent).toContain('could not be made'),
    );
  });
});
