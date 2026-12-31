import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { ExportPdf } from './export-pdf';

describe('ExportPdf', () => {
  let fixture: ComponentFixture<ExportPdf>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(ExportPdf);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('saves a PDF', async () => {
    const files: Blob[] = [];
    const names: string[] = [];
    vi.stubGlobal('URL', {
      createObjectURL: (file: Blob) => `blob:${files.push(file)}`,
      revokeObjectURL: () => undefined,
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    example.querySelector('button')!.click();
    await vi.waitFor(() => expect(names).toEqual(['products.pdf']));
    expect(files[0].type).toBe('application/pdf');
    expect(await files[0].slice(0, 5).text()).toBe('%PDF-');
    expect(example.querySelector('[role=status]')?.textContent).toBe('');
  });

  it('says that the file could not be made', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    example.querySelector('button')!.click();
    await vi.waitFor(() =>
      expect(example.querySelector('[role=status]')?.textContent).toContain('could not be made'),
    );
  });
});
