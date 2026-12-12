// ====================================================================
// Tests — todos_hide_completed (upstream 443)
// ====================================================================
// The to-do section emits HA's `todo-list` card unchanged, so HA's own
// `hide_completed` option was unreachable: a shopping list stayed full of
// ticked-off items with no way to fold them away.
//
// The option is applied after the section is built (`withTodoCardOptions` in the
// overview), so the section keeps no knowledge of it and a dashboard that never
// set the key gets byte-identical cards.
// ====================================================================

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';
import { createTodosSection } from '../../src/sections/TodosSection';
import { hideCompletedTodoItems } from '../../src/utils/todo-card-options';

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

function section(): any {
  const h = hass();
  Registry.initialize(h, {});
  return createTodosSection(Registry.reader(), h, true, undefined, false);
}

const lists = (s: any): any[] => (s?.cards ?? []).filter((c: any) => c.type === 'todo-list');

describe('todos_hide_completed', () => {
  it('adds hide_completed to every to-do list card', () => {
    const cards = lists(hideCompletedTodoItems(section()));
    expect(cards).toHaveLength(2);
    for (const card of cards) expect(card.hide_completed).toBe(true);
  });

  it('leaves the heading card alone', () => {
    const options = hideCompletedTodoItems(section());
    const heading = (options.cards ?? []).find((c: any) => c.type === 'heading') as any;
    expect(heading).toBeDefined();
    expect('hide_completed' in heading).toBe(false);
  });

  it('does not mutate the section it was given', () => {
    const original = section();
    hideCompletedTodoItems(original);
    for (const card of lists(original)) expect('hide_completed' in card).toBe(false);
  });

  it('the untouched section emits the bare card, exactly as before', () => {
    for (const card of lists(section())) {
      expect(card).toEqual({ type: 'todo-list', entity: card.entity });
    }
  });
});
