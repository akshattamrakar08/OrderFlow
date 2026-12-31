import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Counter } from './counter';

@Component({ imports: [Counter], template: `<app-counter [value]="value()" />` })
class Host {
  value = signal('1,299.50');
}

describe('Counter', () => {
  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const strips = () =>
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.strip'),
        (strip) => strip.style.getPropertyValue('--d'),
      );
    return { fixture, strips };
  }

  it('shows each digit on its own strip and keeps the symbols', () => {
    const { fixture, strips } = setup();
    expect(strips()).toEqual(['1', '2', '9', '9', '5', '0']);
    const symbols = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.sym'),
      (symbol) => symbol.textContent,
    );
    expect(symbols).toEqual([',', '.']);
  });

  it('is read as the whole number', () => {
    const { fixture } = setup();
    expect(fixture.nativeElement.querySelector('app-counter').getAttribute('aria-label')).toBe(
      '1,299.50',
    );
  });

  it('keeps the strips it has when the number changes, so they can roll', async () => {
    const { fixture, strips } = setup();
    const before = Array.from(fixture.nativeElement.querySelectorAll('.strip'));
    fixture.componentInstance.value.set('1,399.50');
    fixture.detectChanges();
    const after = Array.from(fixture.nativeElement.querySelectorAll('.strip'));
    expect(after).toEqual(before);
    expect(strips()).toEqual(['1', '3', '9', '9', '5', '0']);
  });

  it('adds a place on the left when the number grows', () => {
    const { fixture, strips } = setup();
    fixture.componentInstance.value.set('11,299.50');
    fixture.detectChanges();
    expect(strips()).toEqual(['1', '1', '2', '9', '9', '5', '0']);
  });
});
