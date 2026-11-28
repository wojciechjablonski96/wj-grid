import { capturePointer } from './capture-pointer';

describe('capturePointer', () => {
  it('captures the pointer on the element', () => {
    const element = document.createElement('div');
    const capture = vi.spyOn(element, 'setPointerCapture').mockImplementation(() => undefined);

    capturePointer(element, 7);

    expect(capture).toHaveBeenCalledWith(7);
  });

  it('drops the error of a pointer that is already gone', () => {
    const element = document.createElement('div');
    vi.spyOn(element, 'setPointerCapture').mockImplementation(() => {
      throw new DOMException('No active pointer', 'NotFoundError');
    });

    expect(() => capturePointer(element, 7)).not.toThrow();
  });
});
