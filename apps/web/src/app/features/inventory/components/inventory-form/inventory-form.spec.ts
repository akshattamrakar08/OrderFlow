import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { InventoryItem } from '../../interfaces/inventory.interface';
import { InventoryForm, InventoryFormValue } from './inventory-form';

const ITEM: InventoryItem = {
  id: '1',
  sku: 'MUG-BLUE',
  name: 'Blue mug',
  description: 'Holds 300 ml',
  unitPrice: null,
  quantity: 12,
  available: 9,
  reserved: 3,
  createdAt: '2026-12-27T10:00:00.000Z',
};

@Component({
  imports: [InventoryForm],
  template: `<app-inventory-form
    [item]="item()"
    [error]="error()"
    (submitted)="values.push($event)"
  />`,
})
class Host {
  item = signal<InventoryItem | null>(null);
  error = signal('');
  values: InventoryFormValue[] = [];
  form = viewChild.required(InventoryForm);
}

describe('InventoryForm', () => {
  async function render(item: InventoryItem | null = null) {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.item.set(item);
    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  const type = (element: HTMLElement, selector: string, value: string) => {
    const input = element.querySelector(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  it('starts empty with a quantity of one for a new item', async () => {
    const { element } = await render();
    expect((element.querySelector('#name') as HTMLInputElement).value).toBe('');
    expect((element.querySelector('#quantity') as HTMLInputElement).value).toBe('1');
  });

  it('shows the details of the item being changed', async () => {
    const { element } = await render(ITEM);
    expect((element.querySelector('#name') as HTMLInputElement).value).toBe('Blue mug');
    expect((element.querySelector('#sku') as HTMLInputElement).value).toBe('MUG-BLUE');
    expect((element.querySelector('#description') as HTMLInputElement).value).toBe('Holds 300 ml');
    expect((element.querySelector('#quantity') as HTMLInputElement).value).toBe('12');
  });

  it('explains the lowest quantity when units are reserved', async () => {
    const { fixture, element } = await render(ITEM);
    expect(element.textContent).toContain('3 reserved for orders');
    for (let i = 0; i < 20; i++) {
      (element.querySelector('[aria-label="Decrease"]') as HTMLButtonElement).click();
      fixture.detectChanges();
    }
    expect((element.querySelector('#quantity') as HTMLInputElement).value).toBe('3');
  });

  it('emits trimmed values when valid', async () => {
    const { fixture, element } = await render();
    type(element, '#name', ' Blue mug ');
    type(element, '#sku', ' MUG-BLUE ');
    fixture.componentInstance.form().submit();
    expect(fixture.componentInstance.values).toEqual([
      { name: 'Blue mug', sku: 'MUG-BLUE', description: '', unitPrice: '', quantity: 1 },
    ]);
  });

  it('emits nothing for a name of only spaces', async () => {
    const { fixture, element } = await render();
    type(element, '#name', '   ');
    type(element, '#sku', 'MUG');
    fixture.componentInstance.form().submit();
    expect(fixture.componentInstance.values).toEqual([]);
  });

  it('emits nothing for a missing name or a bad SKU', async () => {
    const { fixture, element } = await render();
    type(element, '#sku', 'has space');
    fixture.componentInstance.form().submit();
    expect(fixture.componentInstance.values).toEqual([]);
  });

  it('can be cleared for the next new item', async () => {
    const { fixture, element } = await render();
    type(element, '#name', 'Something');
    fixture.componentInstance.form().reset();
    expect((element.querySelector('#name') as HTMLInputElement).value).toBe('');
  });

  it('shows an error from the server', async () => {
    const { fixture, element } = await render();
    fixture.componentInstance.error.set('An item with this SKU already exists.');
    fixture.detectChanges();
    expect(element.querySelector('.alert')?.textContent).toContain('already exists');
  });
});
