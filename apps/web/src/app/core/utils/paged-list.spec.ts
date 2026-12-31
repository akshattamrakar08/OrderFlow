import { of, Subject, throwError } from 'rxjs';
import { PagedList } from './paged-list';

describe('PagedList', () => {
  it('loads the first page, then more, and knows when there is no more', () => {
    const fetch = vi.fn((_limit: number, offset: number) =>
      of({ items: offset === 0 ? ['a', 'b'] : ['c'], total: 3 }),
    );
    const list = new PagedList<string>(fetch, vi.fn(), 2);
    expect(list.loading()).toBe(true);
    list.load();
    expect(list.items()).toEqual(['a', 'b']);
    expect(list.loading()).toBe(false);
    expect(list.hasMore()).toBe(true);
    list.more();
    expect(fetch).toHaveBeenLastCalledWith(2, 2);
    expect(list.items()).toEqual(['a', 'b', 'c']);
    expect(list.hasMore()).toBe(false);
  });

  it('shows the error when the first load fails, and clears it on retry', () => {
    const fetch = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new Error('down')))
      .mockReturnValueOnce(of({ items: ['a'], total: 1 }));
    const list = new PagedList<string>(fetch, vi.fn(), 2);
    list.load();
    expect(list.loadError()).not.toBe('');
    expect(list.loading()).toBe(false);
    list.reload();
    expect(list.loadError()).toBe('');
    expect(list.refreshing()).toBe(false);
  });

  it('reports a failed "load more" without losing the list', () => {
    const fail = vi.fn();
    const fetch = vi
      .fn()
      .mockReturnValueOnce(of({ items: ['a'], total: 2 }))
      .mockReturnValueOnce(throwError(() => new Error('down')));
    const list = new PagedList<string>(fetch, fail, 1);
    list.load();
    list.more();
    expect(fail).toHaveBeenCalledOnce();
    expect(list.items()).toEqual(['a']);
    expect(list.loadingMore()).toBe(false);
  });

  it('ignores "load more" while one is running, and drops a removed item', () => {
    const pending = new Subject<{ items: string[]; total: number }>();
    const fetch = vi
      .fn()
      .mockReturnValueOnce(of({ items: ['a', 'b'], total: 5 }))
      .mockReturnValue(pending);
    const list = new PagedList<string>(fetch, vi.fn(), 2);
    list.load();
    list.more();
    list.more();
    expect(fetch).toHaveBeenCalledTimes(2);
    list.drop((item) => item === 'a');
    expect(list.items()).toEqual(['b']);
    expect(list.total()).toBe(4);
  });
});
