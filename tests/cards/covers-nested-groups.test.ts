// ====================================================================
// Tests — nested cover groups (upstream 536)
// ====================================================================
// A cover group (a HA group helper, or an integration group) exposes its
// members through its own `entity_id` attribute. With nesting on, members
// follow their parent; with it off the flat order is untouched.
//
// The rules live in `orderNestedCovers`, a pure function, so they are
// testable without mounting the card and its tile pool — the same lesson as
// the cover-boundary fix.
// ====================================================================

import { describe, it, expect } from 'vitest';

import { orderNestedCovers } from '../../src/cards/CoversGroupCard';

const membersFrom =
  (map: Record<string, string[]>) =>
  (id: string): string[] =>
    map[id] ?? [];

describe('orderNestedCovers', () => {
  it('places a member directly after its parent', () => {
    const order = orderNestedCovers(
      ['cover.a', 'cover.parent', 'cover.zz_child'],
      membersFrom({ 'cover.parent': ['cover.zz_child'] })
    );
    expect(order.indexOf('cover.zz_child')).toBe(order.indexOf('cover.parent') + 1);
  });

  it('keeps every id — nesting reorders, it does not filter', () => {
    const ids = ['cover.a', 'cover.parent', 'cover.child'];
    const order = orderNestedCovers(ids, membersFrom({ 'cover.parent': ['cover.child'] }));
    expect([...order].sort()).toEqual([...ids].sort());
  });

  it('does not resurrect a member that is not selected', () => {
    const order = orderNestedCovers(
      ['cover.parent'],
      membersFrom({ 'cover.parent': ['cover.excluded'] })
    );
    expect(order).toEqual(['cover.parent']);
  });

  it('handles a two-level tree', () => {
    const order = orderNestedCovers(
      ['cover.top', 'cover.mid', 'cover.leaf'],
      membersFrom({ 'cover.top': ['cover.mid'], 'cover.mid': ['cover.leaf'] })
    );
    expect(order).toEqual(['cover.top', 'cover.mid', 'cover.leaf']);
  });

  it('survives a membership cycle without duplicating', () => {
    const order = orderNestedCovers(
      ['cover.a', 'cover.b'],
      membersFrom({ 'cover.a': ['cover.b'], 'cover.b': ['cover.a'] })
    );
    expect(order.length).toBe(2);
    expect(new Set(order).size).toBe(2);
  });

  it('ignores a self-reference', () => {
    const order = orderNestedCovers(['cover.a'], membersFrom({ 'cover.a': ['cover.a'] }));
    expect(order).toEqual(['cover.a']);
  });
});
