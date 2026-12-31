import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { OrderDraft } from './order-draft';

describe('OrderDraft', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient()] });
  });

  it('keeps one key until the items change', () => {
    const draft = TestBed.inject(OrderDraft);
    draft.set('1', 2);
    const key = draft.keyForBasket();
    expect(draft.keyForBasket()).toBe(key);
    draft.set('1', 3);
    expect(draft.keyForBasket()).not.toBe(key);
  });

  it('keeps the basket and key across a reload', () => {
    const draft = TestBed.inject(OrderDraft);
    draft.set('1', 2);
    const key = draft.keyForBasket();
    draft.quantities.set({});
    draft.restore();
    expect(draft.lines()).toEqual([{ productId: '1', quantity: 2 }]);
    expect(draft.keyForBasket()).toBe(key);
  });

  it('starts again after the order is placed', () => {
    const draft = TestBed.inject(OrderDraft);
    draft.set('1', 1);
    const key = draft.keyForBasket();
    draft.clear();
    expect(draft.lines()).toEqual([]);
    draft.set('1', 1);
    expect(draft.keyForBasket()).not.toBe(key);
  });
});
