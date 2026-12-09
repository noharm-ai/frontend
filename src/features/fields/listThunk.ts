// what a search thunk of features/lists/ListsSlice (still JS) resolves to
// once dispatched: the backend's `data` list, or `error` when it was rejected
export interface IListThunkResult<T> {
  error?: unknown;
  payload: { data: T[] };
}

// the thunks of ListsSlice are typed as taking no argument (their params are
// untyped JS); this passes the params through until the slice is typed
export const listThunkParams = <P extends object>(params: P) =>
  params as unknown as undefined;
