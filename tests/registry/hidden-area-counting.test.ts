// ====================================================================
// Tests — hiding an area's entities also removes them from the counts
// ====================================================================
// Upstream 428: "Etagen global ausblenden / Anzahl falsch berechnet" — 38
// covers counted where 18 existed. Home Assistant's area registry has no
// "hidden" flag, so there is nothing to honour there; the supported mechanism
// for "this area's entities should not appear" is a label or a hidden list.
//
// This pins the property that made the reported symptom possible: the summary
// tiles and the views must read the SAME visible-id lists. If an exclusion takes
// an entity out of a view, it cannot survive in a count.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

beforeEach(() => {
  Registry.resetForTesting();
});

function hassWith(entities: Array<Record<string, unknown>>) {
  return makeHass({
    areas: [{ area_id: 'area_test', name: 'Test Area' }],
    entities: entities as any,
  });
}

const covers = [
  { entity_id: 'cover.keep_1', area_id: 'area_test', state: 'open' },
  { entity_id: 'cover.keep_2', area_id: 'area_test', state: 'open' },
  { entity_id: 'cover.hidden_1', area_id: 'area_test', state: 'open', labels: ['no_dboard'] },
  { entity_id: 'cover.hidden_2', area_id: 'area_test', state: 'open', labels: ['no_dboard'] },
];

describe('hidden areas and summary counts', () => {
  it('drops no_dboard-labelled entities from the domain count', () => {
    const hass = hassWith(covers);
    Registry.initialize(hass, {});
    expect(Registry.getVisibleEntityIdsForDomain('cover')).toEqual([
      'cover.keep_1',
      'cover.keep_2',
    ]);
  });

  it('drops config-hidden entities from the same count', () => {
    const hass = hassWith(covers);
    Registry.initialize(hass, {
      areas_options: {
        area_test: { groups_options: { covers: { hidden: ['cover.keep_2'] } } },
      },
    } as any);
    expect(Registry.getVisibleEntityIdsForDomain('cover')).toEqual(['cover.keep_1']);
  });

  it('counts what the room view renders — no second, wider list', () => {
    const hass = hassWith(covers);
    Registry.initialize(hass, {});
    const rendered = Registry.getVisibleEntitiesForArea('area_test').map((e) => e.entity_id);
    const counted = Registry.getVisibleEntityIdsForDomain('cover');
    expect(rendered.filter((id) => id.startsWith('cover.'))).toEqual(counted);
  });
});
