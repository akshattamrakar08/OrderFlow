import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Stepper } from './stepper';

@Component({
  imports: [Stepper, ReactiveFormsModule],
  template: `<app-stepper inputId="qty" [min]="0" [max]="10" [formControl]="control" />`,
})
class Host {
  control = new FormControl(3, { nonNullable: true });
}

describe('Stepper', () => {
  function render() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const buttons = element.querySelectorAll<HTMLButtonElement>('button');
    const input = element.querySelector('input') as HTMLInputElement;
    return { fixture, input, minus: buttons[0], plus: buttons[1] };
  }

  it('shows the form value', () => {
    expect(render().input.value).toBe('3');
  });

  it('steps up and down and tells the form', () => {
    const { fixture, input, minus, plus } = render();
    plus.click();
    plus.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.control.value).toBe(5);
    expect(input.value).toBe('5');
    minus.click();
    expect(fixture.componentInstance.control.value).toBe(4);
  });

  it('stops at the limits', () => {
    const { fixture, minus, plus } = render();
    fixture.componentInstance.control.setValue(10);
    fixture.detectChanges();
    expect(plus.disabled).toBe(true);
    fixture.componentInstance.control.setValue(0);
    fixture.detectChanges();
    expect(minus.disabled).toBe(true);
  });

  it('accepts a typed number, clamped to the limits and whole', () => {
    const { fixture, input } = render();
    input.value = '7.9';
    input.dispatchEvent(new Event('change'));
    expect(fixture.componentInstance.control.value).toBe(7);

    input.value = '999';
    input.dispatchEvent(new Event('change'));
    expect(fixture.componentInstance.control.value).toBe(10);
    expect(input.value).toBe('10');
  });

  it('falls back to the minimum for text that is not a number', () => {
    const { fixture, input } = render();
    input.value = 'abc';
    input.dispatchEvent(new Event('change'));
    expect(fixture.componentInstance.control.value).toBe(0);
  });

  it('follows the disabled state', () => {
    const { fixture, input, minus, plus } = render();
    fixture.componentInstance.control.disable();
    fixture.detectChanges();
    expect(input.disabled).toBe(true);
    expect(minus.disabled).toBe(true);
    expect(plus.disabled).toBe(true);
  });
});
