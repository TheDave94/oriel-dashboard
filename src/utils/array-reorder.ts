// Moving one entry in a list one position up or down.
//
// The editor's order tabs offer explicit move buttons next to each
// row, so reordering goes through these helpers rather than drag
// gestures. Two conventions matter to those callers:
//
//   * a successful move returns a new array and leaves the input
//     untouched, ready to be written back into the config;
//   * a move that would go past either end returns the input array
//     itself, so a caller wired to a button or key handler can tell
//     "nothing changed" by reference and skip its follow-up work.

/** Copy `arr` with the entries at `first` and `second` exchanged. */
function exchangeEntries<T>(arr: readonly T[], first: number, second: number): readonly T[] {
  const copy = arr.slice() as T[];
  const held = copy[first];
  copy[first] = copy[second]!;
  copy[second] = held!;
  return copy;
}

/**
 * The entry at `idx` moved one place toward the start.
 * Returns `arr` unchanged (same reference) when `idx` is the first
 * position or outside the list.
 */
export function swapAdjacentUp<T>(arr: readonly T[], idx: number): readonly T[] {
  if (idx <= 0 || idx >= arr.length) return arr;
  return exchangeEntries(arr, idx - 1, idx);
}

/**
 * The entry at `idx` moved one place toward the end.
 * Returns `arr` unchanged (same reference) when `idx` is the last
 * position or outside the list.
 */
export function swapAdjacentDown<T>(arr: readonly T[], idx: number): readonly T[] {
  if (idx < 0 || idx >= arr.length - 1) return arr;
  return exchangeEntries(arr, idx, idx + 1);
}
