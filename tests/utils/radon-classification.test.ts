// ====================================================================
// Tests — radon sensors reach the room view (#464 upstream)
// ====================================================================
// Upstream's report: a radon sensor with no device_class and a Bq/m3 unit
// was dropped silently — the entity existed, the room showed nothing, and
// nothing warned. Radon sensors commonly ship with the unit and no class,
// so the unit has to be part of the match.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';
import { isBadgeCandidate } from '../../src/utils/badge-utils';

import '../../src/views/RoomViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const candidates = (entityId: string, attributes: Record<string, unknown>): boolean =>
  isBadgeCandidate(
    entityId.split('.')[0] as string,
    attributes.device_class as string | undefined,
    attributes.unit_of_measurement as string | undefined,
    entityId
  );

describe('radon is recognised by class or by unit', () => {
  it('accepts device_class radon', () => {
    expect(candidates('sensor.cellar', { device_class: 'radon' })).toBe(true);
  });

  it('accepts a becquerel unit with no device_class', () => {
    expect(candidates('sensor.cellar_gas', { unit_of_measurement: 'Bq/m³' })).toBe(true);
  });

  it('accepts the ASCII spelling and picocuries', () => {
    expect(candidates('sensor.cellar_gas', { unit_of_measurement: 'Bq/m3' })).toBe(true);
    expect(candidates('sensor.cellar_gas', { unit_of_measurement: 'pCi/L' })).toBe(true);
  });

  it('still rejects plain percentages and temperatures', () => {
    expect(candidates('sensor.humidity', { unit_of_measurement: '%' })).toBe(false);
    expect(candidates('sensor.temp', { unit_of_measurement: '°C' })).toBe(false);
  });
});

describe('room view emits a radon badge', () => {
  it('shows the sensor that used to disappear', async () => {
    const hass = makeHass({
      areas: [{ area_id: 'cellar', name: 'Cellar' }],
      entities: [
        {
          entity_id: 'sensor.cellar_radon',
          area_id: 'cellar',
          state: '148',
          attributes: { unit_of_measurement: 'Bq/m³', friendly_name: 'Cellar radon' },
        },
      ],
    });
    const strategy = customElements.get('ll-strategy-view-oriel-room') as any;
    const view = await strategy.generate(
      { area: hass.areas['cellar'], dashboardConfig: {} },
      hass
    );
    const badges = ((view as any).badges ?? []) as any[];
    const radon = badges.find((b) => b.entity === 'sensor.cellar_radon');
    expect(radon, `radon badge missing; badges were ${JSON.stringify(badges)}`).toBeDefined();
    expect(radon.color).toBe('purple');
  });
});
