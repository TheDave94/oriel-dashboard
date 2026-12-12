// ====================================================================
// Tests — todos_hide_completed (upstream 443)
// ====================================================================
// The to-do section emitted a bare `{type: 'todo-list', entity}`, so HA's own
// `hide_completed` option was never reachable: a shopping list stayed full of
// ticked-off items with no way to fold them away.
//
// The option is forwarded only when asked for, so a dashboard that never set it
// keeps the exact card config it had before.
// ====================================================================

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';
import { createTodosSection } from '../../src/sections/TodosSection';

beforeEach(() => {
  Registry.resetForTesting();
});

const hass = () =>
  makeHass({
    areas: [{ area_id: 'office', name: 'Office' }],
    entities: [
      { entity_id: 'todo.shopping', area_id: 'office', state: '1' },
      { entity_id: 'todo.chores', area_id: 'office', state: '2' },
    ],
  });

function cards(hideCompleted: boolean): any[] {
  const h = hass();
  Registry.initialize(h, {});
  const section = createTodosSection(h, true, undefined, false, hideCompleted);
  return ((section as any)?.cards ?? []).filter((c: any) => c.type === 'todo-list');
}

describe('todos_hide_completed', () => {
  it('forwards hide_completed to every todo-list card when set', () => {
    const lists = cards(true);
    expect(lists).toHaveLength(2);
    for (const card of lists) expect(card.hide_completed).toBe(true);
  });

  it('emits the bare card unchanged when not set', () => {
    for (const card of cards(false)) {
      expect(card).toEqual({ type: 'todo-list', entity: card.entity });
      expect('hide_completed' in card).toBe(false);
    }
  });
});
