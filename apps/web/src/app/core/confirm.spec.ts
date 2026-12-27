import { TestBed } from '@angular/core/testing';
import { Confirm } from './confirm';

describe('Confirm', () => {
  it('resolves with the answer and hides', async () => {
    const confirm = TestBed.inject(Confirm);
    const result = confirm.ask({ title: 'Delete?' });
    expect(confirm.visible()).toBe(true);
    expect(confirm.current().title).toBe('Delete?');
    confirm.answer(true);
    await expect(result).resolves.toBe(true);
    expect(confirm.visible()).toBe(false);
    expect(confirm.current().title).toBe('Delete?');
  });

  it('treats a new question as a no to the old one', async () => {
    const confirm = TestBed.inject(Confirm);
    const first = confirm.ask({ title: 'One' });
    const second = confirm.ask({ title: 'Two' });
    await expect(first).resolves.toBe(false);
    confirm.answer(true);
    await expect(second).resolves.toBe(true);
  });

  it('ignores an answer when nothing was asked', () => {
    expect(() => TestBed.inject(Confirm).answer(true)).not.toThrow();
  });
});
