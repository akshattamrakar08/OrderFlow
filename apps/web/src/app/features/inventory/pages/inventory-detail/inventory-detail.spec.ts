import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { InventoryItem } from '../../interfaces/inventory.interface';
import { Confirm } from '@core/services/confirm';
import { Toast } from '@core/services/toast';
import { InventoryDetail } from './inventory-detail';

const ITEM: InventoryItem = {
  id: '30000000000007',
  sku: 'MUG-BLUE',
  name: 'Blue mug',
  description: 'Holds 300 ml',
  unitPrice: null,
  quantity: 12,
  available: 10,
  reserved: 2,
  createdAt: '2026-12-27T10:00:00.000Z',
};

describe('InventoryDetail', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function render(item: InventoryItem | null = ITEM) {
    const fixture = TestBed.createComponent(InventoryDetail);
    fixture.componentRef.setInput('id', ITEM.id);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    if (item) {
      http.expectOne(`/inventory/${ITEM.id}`).flush(item);
      fixture.detectChanges();
    }
    return { fixture, element };
  }

  it('shows placeholders while loading', () => {
    const { element } = render(null);
    expect(element.querySelectorAll('app-skeleton').length).toBeGreaterThan(0);
    http.expectOne(`/inventory/${ITEM.id}`).flush(ITEM);
  });

  it('shows the name, SKU, the three quantities and the description', () => {
    const { element } = render();
    expect(element.querySelector('h1')?.textContent).toBe('Blue mug');
    expect(element.querySelector('.sku')?.textContent).toBe('MUG-BLUE');
    const numbers = Array.from(element.querySelectorAll('.stat .number'), (n) => n.textContent);
    expect(numbers).toEqual(['12', '10', '2']);
    expect(element.textContent).toContain('Holds 300 ml');
    expect(element.textContent).toContain('Dec 27, 2026');
    expect(element.querySelector('.chip')?.textContent?.trim()).toBe('In stock');
  });

  it('flags an item that has run out and has no description', () => {
    const { element } = render({
      ...ITEM,
      quantity: 0,
      available: 0,
      reserved: 0,
      description: null,
    });
    expect(element.querySelector('.chip')?.getAttribute('data-level')).toBe('out');
    expect(element.textContent).toContain('No description.');
  });

  it('shows the server message when the item cannot be found', () => {
    const { fixture, element } = render(null);
    http
      .expectOne(`/inventory/${ITEM.id}`)
      .flush(
        { code: 7002, status: 404, message: 'We could not find this item.' },
        { status: 404, statusText: 'Not Found' },
      );
    fixture.detectChanges();
    expect(element.querySelector('.alert')?.textContent).toContain('could not find');
    expect(element.querySelector('h1')).toBeNull();
  });

  describe('editing', () => {
    const type = (element: HTMLElement, selector: string, value: string) => {
      const input = element.querySelector(selector) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const save = (fixture: ReturnType<typeof render>['fixture']) => {
      const footer = fixture.nativeElement.querySelectorAll('.foot button');
      (footer[footer.length - 1] as HTMLButtonElement).click();
    };

    it('opens with the current details', async () => {
      const { fixture, element } = render();
      (element.querySelector('[aria-label="Edit item"]') as HTMLButtonElement).click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
      expect((element.querySelector('#name') as HTMLInputElement).value).toBe('Blue mug');
      expect((element.querySelector('#quantity') as HTMLInputElement).value).toBe('12');
      expect(element.textContent).toContain('2 reserved for orders');
    });

    it('sends only what changed, then reloads the item', async () => {
      const toast = vi.spyOn(TestBed.inject(Toast), 'success');
      const { fixture, element } = render();
      (element.querySelector('[aria-label="Edit item"]') as HTMLButtonElement).click();
      fixture.detectChanges();
      await fixture.whenStable();

      type(element, '#name', 'Big blue mug');
      (element.querySelector('[aria-label="Increase"]') as HTMLButtonElement).click();
      fixture.detectChanges();
      save(fixture);

      const request = http.expectOne(`/inventory/update/${ITEM.id}`);
      expect(request.request.body).toEqual({ name: 'Big blue mug', quantity: 13 });
      request.flush({ status: true });
      http
        .expectOne(`/inventory/${ITEM.id}`)
        .flush({ ...ITEM, name: 'Big blue mug', quantity: 13, available: 11 });
      fixture.detectChanges();
      expect(toast).toHaveBeenCalledWith('Item updated');
      expect(element.querySelector('h1')?.textContent).toBe('Big blue mug');
      expect(element.querySelector('app-skeleton')).toBeNull();
    });

    it('clears the description when it is emptied', async () => {
      const { fixture, element } = render();
      (element.querySelector('[aria-label="Edit item"]') as HTMLButtonElement).click();
      fixture.detectChanges();
      await fixture.whenStable();
      type(element, '#description', '');
      save(fixture);
      const request = http.expectOne(`/inventory/update/${ITEM.id}`);
      expect(request.request.body).toEqual({ description: '' });
      request.flush({ status: true });
      http.expectOne(`/inventory/${ITEM.id}`).flush({ ...ITEM, description: null });
    });

    it('sends nothing when nothing changed', async () => {
      const { fixture, element } = render();
      (element.querySelector('[aria-label="Edit item"]') as HTMLButtonElement).click();
      fixture.detectChanges();
      await fixture.whenStable();
      save(fixture);
      http.expectNone(`/inventory/update/${ITEM.id}`);
    });

    it('shows the server message when the SKU is taken', async () => {
      const { fixture, element } = render();
      (element.querySelector('[aria-label="Edit item"]') as HTMLButtonElement).click();
      fixture.detectChanges();
      await fixture.whenStable();
      type(element, '#sku', 'OTHER');
      save(fixture);
      http
        .expectOne(`/inventory/update/${ITEM.id}`)
        .flush(
          { code: 7003, status: 409, message: 'An item with this SKU already exists.' },
          { status: 409, statusText: 'Conflict' },
        );
      fixture.detectChanges();
      expect(element.querySelector('form .alert')?.textContent).toContain('already exists');
    });
  });

  it('removes only after confirming, then goes back to the list', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const toast = vi.spyOn(TestBed.inject(Toast), 'success');
    const confirm = TestBed.inject(Confirm);
    const { element } = render();
    const remove = element.querySelector('.remove') as HTMLButtonElement;

    remove.click();
    await vi.waitFor(() => expect(confirm.visible()).toBe(true));
    confirm.answer(false);
    await Promise.resolve();
    http.expectNone(`/inventory/delete/${ITEM.id}`);

    remove.click();
    await vi.waitFor(() => expect(confirm.visible()).toBe(true));
    confirm.answer(true);
    const request = await vi.waitFor(() => http.expectOne(`/inventory/delete/${ITEM.id}`));
    request.flush({ status: true });
    expect(toast).toHaveBeenCalledWith('Item removed');
    expect(navigate).toHaveBeenCalledWith(['/inventory']);
  });

  it('shows why an item could not be removed', async () => {
    const toast = vi.spyOn(TestBed.inject(Toast), 'error');
    const confirm = TestBed.inject(Confirm);
    const { element } = render();
    (element.querySelector('.remove') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(confirm.visible()).toBe(true));
    confirm.answer(true);
    const request = await vi.waitFor(() => http.expectOne(`/inventory/delete/${ITEM.id}`));
    request.flush(
      { code: 7004, status: 409, message: 'This item has units reserved for orders.' },
      { status: 409, statusText: 'Conflict' },
    );
    expect(toast).toHaveBeenCalledWith('This item has units reserved for orders.');
  });
});
