// ====================================================================
// Tests — battery blocklist (upstream 492/508)
// ====================================================================
// A phone whose battery is always low, a sensor whose level is
// meaningless, a spare device in a drawer: excluding it from the batteries
// surface is not the same as hiding the entity everywhere, which is what
// every other exclusion mechanism in Oriel does.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';
import { getBatteryEntities } from '../../src/utils/entity-filter';
import type { OrielConfig } from '../../src/types/strategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const hass = () =>
  makeHass({
    areas: [{ area_id: 'hall', name: 'Hall' }],
    devices: [{ id: 'phone', area_id: 'hall', name: 'Phone' }],
    entities: [
      { entity_id: 'sensor.phone_battery', device_id: 'phone', state: '12', attributes: { device_class: 'battery', unit_of_measurement: '%' } },
      { entity_id: 'sensor.door_battery', state: '80', attributes: { device_class: 'battery', unit_of_measurement: '%' } },
    ],
  });

const ids = (cfg: OrielConfig): string[] => {
  const h = hass();
  Registry.initialize(h, cfg);
  return getBatteryEntities(Registry.reader(), h, cfg).sort();
};

describe('battery blocklist', () => {
  it('lists every battery when nothing is configured', () => {
    expect(ids({} as OrielConfig)).toEqual(['sensor.door_battery', 'sensor.phone_battery']);
  });

  it('drops an ignored entity id', () => {
    expect(ids({ battery_ignored_entities: ['sensor.phone_battery'] } as OrielConfig)).toEqual([
      'sensor.door_battery',
    ]);
  });

  it('drops every battery on an ignored device', () => {
    expect(ids({ battery_ignored_devices: ['phone'] } as OrielConfig)).toEqual([
      'sensor.door_battery',
    ]);
  });

  it('does not hide the entity from the rest of the dashboard', () => {
    const cfg = { battery_ignored_entities: ['sensor.phone_battery'] } as OrielConfig;
    const h = hass();
    Registry.initialize(h, cfg);
    // The exclusion is scoped to the batteries surface, not global.
    expect(Registry.getVisibleEntityIdsForDomain('sensor')).toContain('sensor.phone_battery');
  });

  it('an unknown id changes nothing', () => {
    expect(ids({ battery_ignored_entities: ['sensor.nope'] } as OrielConfig)).toHaveLength(2);
  });
});
