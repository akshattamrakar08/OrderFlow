import { OrderUpdatesFeed } from './order-updates.feed';

describe('OrderUpdatesFeed', () => {
  it('tells only those watching that order', () => {
    const feed = new OrderUpdatesFeed();
    const mine = jest.fn();
    const other = jest.fn();
    feed.watch(5).subscribe(mine);
    feed.watch(6).subscribe(other);
    feed.publish(5);
    expect(mine).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
  });

  it('stops telling once the watcher leaves', () => {
    const feed = new OrderUpdatesFeed();
    const seen = jest.fn();
    feed.watch(5).subscribe(seen).unsubscribe();
    feed.publish(5);
    expect(seen).not.toHaveBeenCalled();
  });
});
