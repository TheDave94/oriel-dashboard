// ====================================================================
// Tests — button / input_button entities in room views (upstream 535)
// ====================================================================
// "Buttons zu Dashboard hinzufügen": a `button` (or `input_button`) has no
// domain block in the room view, so an action that clearly belongs to a room —
// "start the coffee machine", "cycle the irrigation" — was simply invisible
// there. It now renders as a tile in the room's misc group.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

import '../../src/views/RoomViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

async function roomView(entities: Array<Record<string, unknown>>): Promise<any> {
  const hass = makeHass({
    areas: [{ area_id: 'area_test', name: 'Test Area' }],
    entities: entities as any,
  });
  const area = (hass.areas as Record<string, any>)['area_test'];
  const strategy = customElements.get('ll-strategy-view-oriel-room') as any;
  return strategy.generate({ area, groups_options: {}, dashboardConfig: {} }, hass);
}

/** Every card of `type: tile` in the view, flattened across sections. */
function tiles(view: any): any[] {
  const out: any[] = [];
  const walk = (cards: any[]) => {
    for (const card of cards ?? []) {
      if (card?.type === 'tile') out.push(card);
      walk(card?.cards);
    }
  };
  for (const section of view?.sections ?? []) walk(section?.cards);
  return out;
}

const base = [
  { entity_id: 'light.room', area_id: 'area_test', state: 'on' },
];

describe('button entities in rooms', () => {
  it('renders a button entity as a tile', async () => {
    const view = await roomView([
      ...base,
      { entity_id: 'button.coffee', area_id: 'area_test', state: 'unknown' },
    ]);
    expect(tiles(view).some((t) => t.entity === 'button.coffee')).toBe(true);
  });

  it('renders input_button too', async () => {
    const view = await roomView([
      ...base,
      { entity_id: 'input_button.irrigation', area_id: 'area_test', state: '2026-12-12T08:00:00' },
    ]);
    expect(tiles(view).some((t) => t.entity === 'input_button.irrigation')).toBe(true);
  });

  it('attaches no feature: the whole tile is the press', async () => {
    const view = await roomView([
      ...base,
      { entity_id: 'button.coffee', area_id: 'area_test', state: 'unknown' },
    ]);
    const tile = tiles(view).find((t) => t.entity === 'button.coffee');
    expect(tile.features).toBeUndefined();
    expect(tile.state_content).toBeUndefined();
  });

  it('still honours a group hidden list for buttons', async () => {
    const hass = makeHass({
      areas: [{ area_id: 'area_test', name: 'Test Area' }],
      entities: [
        ...base,
        { entity_id: 'button.coffee', area_id: 'area_test', state: 'unknown' },
        { entity_id: 'button.kettle', area_id: 'area_test', state: 'unknown' },
      ] as any,
    });
    const area = (hass.areas as Record<string, any>)['area_test'];
    const strategy = customElements.get('ll-strategy-view-oriel-room') as any;
    const view = await strategy.generate(
      { area, groups_options: { buttons: { hidden: ['button.kettle'] } }, dashboardConfig: {} },
      hass
    );
    const ids = tiles(view).map((t) => t.entity);
    expect(ids).toContain('button.coffee');
    expect(ids).not.toContain('button.kettle');
  });
});
