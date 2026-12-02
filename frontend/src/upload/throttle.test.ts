import { throttle } from './throttle';

describe('throttle', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('n’applique que la dernière valeur toutes les 100 ms', () => {
    const fn = vi.fn();
    const t = throttle(fn, 100);
    for (let i = 1; i <= 50; i++) t.push(i);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenLastCalledWith(50);
    t.push(51);
    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenLastCalledWith(51);
  });

  it('flush applique immédiatement, cancel abandonne', () => {
    const fn = vi.fn();
    const t = throttle(fn, 100);
    t.push(1);
    t.flush();
    expect(fn).toHaveBeenCalledWith(1);
    t.push(2);
    t.cancel();
    vi.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
