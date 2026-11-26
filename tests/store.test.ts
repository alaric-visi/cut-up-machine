import { describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/app/store';

describe('createStore', () => {
  it('merges patches and notifies with the new and previous state', () => {
    const store = createStore({ a: 1, b: 'x' });
    const listener = vi.fn();
    store.subscribe(listener);
    store.set({ a: 2 });
    expect(store.get()).toEqual({ a: 2, b: 'x' });
    expect(listener).toHaveBeenCalledWith({ a: 2, b: 'x' }, { a: 1, b: 'x' });
  });

  it('accepts a function patch', () => {
    const store = createStore({ count: 1 });
    store.set((s) => ({ count: s.count + 1 }));
    expect(store.get().count).toBe(2);
  });

  it('does nothing when no value actually changes', () => {
    const store = createStore({ a: 1 });
    const listener = vi.fn();
    store.subscribe(listener);
    store.set({ a: 1 });
    expect(listener).not.toHaveBeenCalled();
  });

  it('replaces state rather than mutating it, so listeners can compare by reference', () => {
    const store = createStore({ list: [1] });
    const before = store.get();
    store.set({ list: [1, 2] });
    expect(before.list).toEqual([1]);
    expect(store.get()).not.toBe(before);
  });

  it('unsubscribes', () => {
    const store = createStore({ a: 1 });
    const listener = vi.fn();
    const off = store.subscribe(listener);
    off();
    store.set({ a: 2 });
    expect(listener).not.toHaveBeenCalled();
  });
});
