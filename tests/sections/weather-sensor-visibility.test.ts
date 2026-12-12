// ====================================================================
// Tests — conditional weather sensors (upstream 394)
// ====================================================================
// The extra weather sensors rendered as one markdown row, always, with no way to
// make one conditional: a "rain today" reading sat on the card in a dry week, a
// heating-flow reading showed in summer.
// ====================================================================

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';
import { createWeatherSection } from '../../src/sections/WeatherEnergySection';

beforeEach(() => {
  Registry.resetForTesting();
});

const hass = (rainState = 'on') =>
  makeHass({
    areas: [{ area_id: 'office', name: 'Office' }],
    entities: [
      { entity_id: 'weather.home', area_id: 'office', state: 'sunny' },
      { entity_id: 'sensor.outdoor', area_id: 'office', state: '12', attributes: { unit_of_measurement: '°C' } },
      { entity_id: 'binary_sensor.rain', area_id: 'office', state: rainState },
    ] as any,
  });

function content(rainState: string, sensors: any[]): string {
  const h = hass(rainState);
  Registry.initialize(h, {});
  const section = createWeatherSection('weather.home', true, true, sensors, undefined, false, h);
  return JSON.stringify(section ?? {});
}

const SENSORS = [
  { entity: 'sensor.outdoor', icon: 'mdi:thermometer' },
  { entity: 'binary_sensor.rain', icon: 'mdi:weather-pouring', visibility: { entity: 'binary_sensor.rain' } },
];

describe('conditional weather sensors', () => {
  it('shows an unconditional sensor always', () => {
    expect(content('off', SENSORS)).toContain('sensor.outdoor');
  });

  it('hides a sensor whose rule does not hold', () => {
    expect(content('off', SENSORS)).not.toContain('binary_sensor.rain');
  });

  it('shows it again when the rule holds', () => {
    expect(content('on', SENSORS)).toContain('binary_sensor.rain');
  });

  it('shows every sensor when no rule is set', () => {
    const plain = [{ entity: 'binary_sensor.rain' }];
    expect(content('off', plain)).toContain('binary_sensor.rain');
  });
});
