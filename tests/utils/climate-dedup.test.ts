// ====================================================================
// Tests — one thermostat per room, even with Better Thermostat (upstream 21)
// ====================================================================
// Better Thermostat wraps one or more TRVs plus a room sensor into a single
// virtual climate entity. A dashboard that lists every climate entity then shows
// the room twice or three times: BT plus each TRV it already drives.
//
// Detection is by registry `platform`, and the TRVs are found by scanning BT's
// own attribute values for climate ids — so nothing is guessed, and when the
// attributes name nothing, nothing is removed.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';
import {
  betterThermostatManagedIds,
  withoutManagedClimate,
} from '../../src/utils/climate-dedup';

import '../../src/views/ClimateViewStrategy';
import '../../src/views/RoomViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

/** A home with BT driving two TRVs in one room, plus an unrelated thermostat. */
function home(btAttributes: Record<string, unknown>) {
  return makeHass({
    areas: [{ area_id: 'living', name: 'Living' }],
    entities: [
      // `platform` is the integration that created the entity — the fact the
      // de-duplication keys on.
      {
        entity_id: 'climate.living_bt',
        area_id: 'living',
        state: 'heat',
        platform: 'better_thermostat',
        attributes: btAttributes,
      },
      { entity_id: 'climate.trv_a', area_id: 'living', state: 'heat', platform: 'mqtt' },
      { entity_id: 'climate.trv_b', area_id: 'living', state: 'off', platform: 'mqtt' },
      { entity_id: 'climate.hallway', area_id: 'living', state: 'off', platform: 'mqtt' },
    ] as any,
  });
}

const entries = (hass: any) => Object.values(hass.entities ?? {}) as any[];

describe('better thermostat de-duplication', () => {
  it('finds the TRVs BT names, whatever the attribute is called', () => {
    const hass = home({ real_trvs: ['climate.trv_a', 'climate.trv_b'] });
    const managed = betterThermostatManagedIds(hass as any, entries(hass));
    expect([...managed].sort()).toEqual(['climate.trv_a', 'climate.trv_b']);
  });

  it('also reads them from a nested attribute', () => {
    const hass = home({ specific_states: { real_trv: 'climate.trv_a' } });
    const managed = betterThermostatManagedIds(hass as any, entries(hass));
    expect([...managed]).toEqual(['climate.trv_a']);
  });

  it('removes nothing when BT names nothing', () => {
    const hass = home({});
    const managed = betterThermostatManagedIds(hass as any, entries(hass));
    expect(managed.size).toBe(0);
    expect(withoutManagedClimate(['climate.living_bt', 'climate.trv_a'], managed)).toHaveLength(2);
  });

  it('never removes the BT entity itself', () => {
    const hass = home({ real_trvs: ['climate.living_bt', 'climate.trv_a'] });
    const managed = betterThermostatManagedIds(hass as any, entries(hass));
    expect(managed.has('climate.living_bt')).toBe(false);
  });

  it('the climate view shows one thermostat per room', async () => {
    const hass = home({ real_trvs: ['climate.trv_a', 'climate.trv_b'] });
    Registry.initialize(hass as any, {});
    const strategy = customElements.get('ll-strategy-view-oriel-climate') as any;
    const view = await strategy.generate({ dashboardConfig: {} }, hass);
    const json = JSON.stringify(view);
    expect(json).toContain('climate.living_bt');
    expect(json).not.toContain('climate.trv_a');
  });

  it('the room view leaves the TRVs out of its climate section', async () => {
    const hass = home({ real_trvs: ['climate.trv_a', 'climate.trv_b'] });
    Registry.initialize(hass as any, {});
    const area = (hass.areas as Record<string, any>)['living'];
    const strategy = customElements.get('ll-strategy-view-oriel-room') as any;
    const view = await strategy.generate({ area, groups_options: {}, dashboardConfig: {} }, hass);
    const json = JSON.stringify(view);
    expect(json).toContain('climate.living_bt');
    expect(json).not.toContain('climate.trv_a');
    // An unrelated thermostat in the same area is untouched.
    expect(json).toContain('climate.hallway');
  });
});
