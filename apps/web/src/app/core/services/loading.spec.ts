import { TestBed } from '@angular/core/testing';
import { Loading } from './loading';

describe('Loading', () => {
  it('is busy while anything is in flight', () => {
    const loading = TestBed.inject(Loading);
    expect(loading.busy()).toBe(false);
    loading.begin();
    loading.begin();
    loading.end();
    expect(loading.busy()).toBe(true);
    loading.end();
    expect(loading.busy()).toBe(false);
  });

  it('never goes below zero', () => {
    const loading = TestBed.inject(Loading);
    loading.end();
    loading.begin();
    expect(loading.busy()).toBe(true);
  });
});
