export type Listener<T> = (state: T, previous: T) => void;

export interface Store<T> {
  get(): T;
  /** Shallow-merges a patch (or the patch a function returns) and notifies listeners if anything changed. */
  set(patch: Partial<T> | ((state: T) => Partial<T>)): void;
  /** Calls `listener` after every change. Returns a function that unsubscribes. */
  subscribe(listener: Listener<T>): () => void;
}

/** A minimal observable store: enough for one page, small enough to read in a minute. */
export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<Listener<T>>();

  return {
    get: () => state,
    set(patch) {
      const changes = typeof patch === 'function' ? patch(state) : patch;
      const changed = (Object.keys(changes) as (keyof T)[]).some((key) => !Object.is(state[key], changes[key]));
      if (!changed) return;
      const previous = state;
      state = { ...state, ...changes };
      for (const listener of listeners) listener(state, previous);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
