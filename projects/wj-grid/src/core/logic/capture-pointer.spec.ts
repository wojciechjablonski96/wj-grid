import { capturePointer, followPointer } from './capture-pointer';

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

describe('followPointer (#750)', () => {
  let element: HTMLElement;
  let heard: string[];
  let stop: () => void;

  beforeEach(() => {
    element = document.createElement('div');
    document.body.append(element);
    heard = [];
    stop = followPointer(element, {
      onMove: () => heard.push('move'),
      onUp: () => heard.push('up'),
      onCancel: () => heard.push('cancel'),
    });
  });

  afterEach(() => {
    stop();
    element.remove();
  });

  function send(target: Element, ...types: string[]): void {
    types.forEach((type) => target.dispatchEvent(new PointerEvent(type, { bubbles: true })));
  }

  it('hears the pointer wherever it is, also when the app stops its events', () => {
    element.addEventListener('pointermove', (event) => event.stopPropagation());
    send(element, 'pointermove', 'pointercancel', 'lostpointercapture');
    send(document.body, 'pointermove', 'pointerup');
    expect(heard).toEqual(['move', 'cancel', 'cancel', 'move', 'up']);
  });

  it('cancels at the next event once the element is gone', () => {
    element.remove();
    send(document.body, 'pointermove', 'pointerup');
    expect(heard).toEqual(['cancel', 'cancel']);
  });

  it('ignores the capture that another element lost (#857, D6)', () => {
    send(document.body, 'lostpointercapture');
    expect(heard).toEqual([]);
  });

  it.each(['open', 'closed'] as const)('cancels in a shadow root that is %s', (mode) => {
    const shadowHost = document.createElement('div');
    document.body.append(shadowHost);
    // The page then sees the events as those of the host.
    shadowHost.attachShadow({ mode }).append(element);
    element.dispatchEvent(
      new PointerEvent('lostpointercapture', { bubbles: true, composed: true }),
    );
    shadowHost.remove();
    expect(heard).toEqual(['cancel']);
  });

  it('ignores the capture that a part of the element lost', () => {
    const part = document.createElement('span');
    element.append(part);
    send(part, 'lostpointercapture');
    expect(heard).toEqual([]);
  });

  it('cancels when the page loses the capture of an element that is gone', () => {
    element.remove();
    send(document.body, 'lostpointercapture');
    expect(heard).toEqual(['cancel']);
  });

  it('hears nothing once stopped', () => {
    stop();
    send(element, 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture');
    expect(heard).toEqual([]);
  });
});
