import { TestBed } from '@angular/core/testing';
import { Toast } from './toast';

describe('Toast', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows a message and removes it after a while', () => {
    const toast = TestBed.inject(Toast);
    toast.success('Saved');
    expect(toast.messages()).toEqual([expect.objectContaining({ kind: 'success', text: 'Saved' })]);
    vi.advanceTimersByTime(3600);
    expect(toast.messages()).toEqual([]);
  });

  it('keeps at most three on screen', () => {
    const toast = TestBed.inject(Toast);
    ['a', 'b', 'c', 'd'].forEach((text) => toast.info(text));
    expect(toast.messages().map((message) => message.text)).toEqual(['b', 'c', 'd']);
  });

  it('dismisses one message by id', () => {
    const toast = TestBed.inject(Toast);
    toast.error('Nope');
    toast.dismiss(toast.messages()[0].id);
    expect(toast.messages()).toEqual([]);
  });

  it('offers an undo that runs once and closes the message', () => {
    const toast = TestBed.inject(Toast);
    const undo = vi.fn();
    toast.undoable('Removed Mug', undo);
    const [message] = toast.messages();
    expect(message.action?.label).toBe('Undo');
    toast.act(message);
    expect(undo).toHaveBeenCalledTimes(1);
    expect(toast.messages()).toEqual([]);
    vi.advanceTimersByTime(7000);
    expect(undo).toHaveBeenCalledTimes(1);
  });

  it('gives an undo more time than a plain message', () => {
    const toast = TestBed.inject(Toast);
    toast.undoable('Removed Mug', vi.fn());
    vi.advanceTimersByTime(4000);
    expect(toast.messages()).toHaveLength(1);
    vi.advanceTimersByTime(2100);
    expect(toast.messages()).toEqual([]);
  });
});
