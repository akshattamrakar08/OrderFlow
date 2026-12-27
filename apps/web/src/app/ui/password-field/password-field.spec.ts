import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { PasswordField } from './password-field';

@Component({
  imports: [PasswordField, ReactiveFormsModule],
  template: `<app-password-field inputId="pw" [formControl]="control" />`,
})
class Host {
  control = new FormControl('secret-one', { nonNullable: true });
}

describe('PasswordField', () => {
  function render() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector('input') as HTMLInputElement;
    return { fixture, element, input };
  }

  it('shows the form value, hidden by default', () => {
    const { input } = render();
    expect(input.value).toBe('secret-one');
    expect(input.type).toBe('password');
    expect(input.id).toBe('pw');
  });

  it('writes what the user types to the form', () => {
    const { fixture, input } = render();
    input.value = 'another-one';
    input.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.control.value).toBe('another-one');
  });

  it('reveals and hides the password', () => {
    const { fixture, element, input } = render();
    const toggle = element.querySelector('.toggle') as HTMLButtonElement;
    toggle.click();
    fixture.detectChanges();
    expect(input.type).toBe('text');
    expect(toggle.getAttribute('aria-label')).toBe('Hide password');
    toggle.click();
    fixture.detectChanges();
    expect(input.type).toBe('password');
  });

  it('follows the disabled state and marks the control touched on blur', () => {
    const { fixture, input } = render();
    fixture.componentInstance.control.disable();
    fixture.detectChanges();
    expect(input.disabled).toBe(true);
    fixture.componentInstance.control.enable();
    input.dispatchEvent(new Event('blur'));
    expect(fixture.componentInstance.control.touched).toBe(true);
  });
});
