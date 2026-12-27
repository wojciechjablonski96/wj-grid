import { wjGridDownload } from './download';

describe('wjGridDownload (#290, D12)', () => {
  afterEach(() => vi.useRealTimers());

  it('clicks a link to the file, and frees its URL later', () => {
    vi.useFakeTimers();
    const clicked: { name: string; url: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push({ name: this.download, url: this.href });
    });
    const free = vi.spyOn(URL, 'revokeObjectURL');

    wjGridDownload(new Blob(['a']), 'visits.csv');
    expect(clicked).toEqual([{ name: 'visits.csv', url: expect.stringMatching(/^blob:/) }]);
    expect(free).not.toHaveBeenCalled();

    vi.runAllTimers();
    expect(free).toHaveBeenCalledWith(clicked[0].url);
  });
});
