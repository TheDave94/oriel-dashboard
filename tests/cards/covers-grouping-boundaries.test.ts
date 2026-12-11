// ====================================================================
// Tests — covers do not vanish at the position boundaries (#481/#454/#474)
// ====================================================================
// With `show_partially_open` on, the three groups split by position:
// open = 100 %, partial = 0 < pos < 100, closed = 0 %. A cover that is
// *moving* sits at a boundary while in transit — opening reports 0 %,
// closing reports 100 % — and matched neither group, so it disappeared from
// the dashboard mid-travel. A cover in state 'unknown' matched nothing at
// all and was invisible and uncounted.
//
// The decision lives in `coverMatchesGroup` so these rules can be tested
// without mounting a card and its tile pool.
// ====================================================================

import { describe, it, expect } from 'vitest';

import { coverMatchesGroup } from '../../src/cards/CoversGroupCard';

const KIND_OPEN = 'open' as const;
const KIND_CLOSED = 'closed' as const;
const KIND_PARTIAL = 'partially_open' as const;

describe('coverMatchesGroup — transit at a boundary', () => {
  it('an opening cover at 0 % appears in the open group', () => {
    expect(coverMatchesGroup(KIND_OPEN, 'opening', 0, true)).toBe(true);
  });

  it('a closing cover at 100 % appears in the closed group', () => {
    expect(coverMatchesGroup(KIND_CLOSED, 'closing', 100, true)).toBe(true);
  });

  it('mid-travel stays in the partial group only', () => {
    expect(coverMatchesGroup(KIND_PARTIAL, 'opening', 40, true)).toBe(true);
    expect(coverMatchesGroup(KIND_OPEN, 'opening', 40, true)).toBe(false);
    expect(coverMatchesGroup(KIND_CLOSED, 'closing', 40, true)).toBe(false);
  });

  it('the boundaries still land in exactly one group', () => {
    // opening@0: open yes, partial no (partial needs pos > 0)
    expect(coverMatchesGroup(KIND_PARTIAL, 'opening', 0, true)).toBe(false);
    // closing@100: closed yes, partial no (partial needs pos < 100)
    expect(coverMatchesGroup(KIND_PARTIAL, 'closing', 100, true)).toBe(false);
  });
});

describe('coverMatchesGroup — settled states', () => {
  it('open and closed behave as before', () => {
    expect(coverMatchesGroup(KIND_OPEN, 'open', 100, true)).toBe(true);
    expect(coverMatchesGroup(KIND_CLOSED, 'closed', 0, true)).toBe(true);
    expect(coverMatchesGroup(KIND_CLOSED, 'open', 100, true)).toBe(false);
    expect(coverMatchesGroup(KIND_OPEN, 'closed', 0, true)).toBe(false);
  });

  it('an unknown-state cover is listed instead of dropped', () => {
    expect(coverMatchesGroup(KIND_CLOSED, 'unknown', undefined, true)).toBe(true);
  });

  it('unavailable is not claimed as closed', () => {
    expect(coverMatchesGroup(KIND_CLOSED, 'unavailable', undefined, true)).toBe(false);
  });

  it('without partial separation, every opening cover is open', () => {
    expect(coverMatchesGroup(KIND_OPEN, 'opening', 40, false)).toBe(true);
    expect(coverMatchesGroup(KIND_CLOSED, 'closing', 40, false)).toBe(true);
    expect(coverMatchesGroup(KIND_CLOSED, 'closing', 40, true)).toBe(false);
  });
});
