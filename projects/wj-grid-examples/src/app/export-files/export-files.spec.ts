import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { ExportFiles } from './export-files';

describe('ExportFiles', () => {
  let fixture: ComponentFixture<ExportFiles>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(ExportFiles);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('saves every product, as Excel and as CSV', async () => {
    const files: Blob[] = [];
    vi.stubGlobal('URL', {
      createObjectURL: (file: Blob) => `blob:${files.push(file)}`,
      revokeObjectURL: () => undefined,
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const [excel, csv] = example.querySelectorAll('button');

    csv.click();
    // The line of the headers, and eight products.
    expect((await files[0].text()).trimEnd().split('\r\n')).toHaveLength(9);

    excel.click();
    await vi.waitFor(() => expect(files[1]?.type).toContain('spreadsheetml'));
  });

  it('says that the Excel file could not be made', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    example.querySelector('button')!.click();
    await vi.waitFor(() =>
      expect(example.querySelector('[role=status]')?.textContent).toContain('could not be made'),
    );
  });
});
