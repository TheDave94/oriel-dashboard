// ============================================================================
// Tests — WeatherEnergySection builders
// ============================================================================
// Pins the public contract of createWeatherSection and createEnergySection:
// when sections are returned, their shape, and the existence guards.
// Pure functions — no DOM, no Lit, no HA runtime.
// ============================================================================

import { describe, it, expect } from 'vitest';

import { createEnergySection, createWeatherSection } from '../../src/sections/WeatherEnergySection';
import { makeHass } from '../fixtures/hass';

describe('createWeatherSection — sensor existence guard', () => {
  it('omits configured weather sensors whose entities do not exist', () => {
    const hass = makeHass({
      entities: [
        { entity_id: 'weather.home', state: 'sunny' },
        { entity_id: 'sensor.outdoor_temp', state: '22' },
        { entity_id: 'sensor.humidity', state: '65' },
      ],
    });
    
    const section = createWeatherSection(
      'weather.home',
      true,
      false, // no forecast card — isolate the sensor row
      [
        { entity: 'sensor.outdoor_temp', icon: 'mdi:thermometer' },
        { entity: 'sensor.missing_sensor', icon: 'mdi:gauge' },
        { entity: 'sensor.humidity', icon: 'mdi:water-percent' },
      ],
      undefined,
      false,
      hass,
    );
    
    const serialized = JSON.stringify(section);
    expect(serialized).toContain('sensor.outdoor_temp');
    expect(serialized).toContain('sensor.humidity');
    expect(serialized).not.toContain('sensor.missing_sensor');
  });

  it('includes all configured sensors when every entity exists', () => {
    const hass = makeHass({
      entities: [
        { entity_id: 'weather.home', state: 'sunny' },
        { entity_id: 'sensor.temp', state: '20' },
        { entity_id: 'sensor.pressure', state: '1013' },
      ],
    });
    
    const section = createWeatherSection(
      'weather.home',
      true,
      false,
      [
        { entity: 'sensor.temp' },
        { entity: 'sensor.pressure' },
      ],
      undefined,
      false,
      hass,
    );
    
    const serialized = JSON.stringify(section);
    expect(serialized).toContain('sensor.temp');
    expect(serialized).toContain('sensor.pressure');
  });
});

describe('createWeatherSection', () => {
  it('returns null when weather entity is null', () => {
    expect(createWeatherSection(null, true)).toBeNull();
    expect(createWeatherSection(null, false)).toBeNull();
  });

  it('returns null when showWeather flag is false', () => {
    expect(createWeatherSection('weather.home', false)).toBeNull();
  });

  it('returns grid section with heading and daily forecast for valid inputs', () => {
    const section = createWeatherSection('weather.home', true);
    
    expect(section).not.toBeNull();
    expect(section?.type).toBe('grid');
    expect(Array.isArray(section?.cards)).toBe(true);
    expect(section?.cards).toHaveLength(2);
    
    const [heading, forecast] = section!.cards;
    expect(heading.type).toBe('heading');
    expect(forecast.type).toBe('weather-forecast');
    expect(forecast.entity).toBe('weather.home');
  });

  it('uses daily forecast type by default', () => {
    const section = createWeatherSection('weather.metoffice', true);
    const forecastCard = section?.cards.find(c => c.type === 'weather-forecast');
    expect(forecastCard).toMatchObject({
      forecast_type: 'daily',
      entity: 'weather.metoffice',
    });
  });

  it('omits forecast card when showForecastCard is false', () => {
    const section = createWeatherSection(
      'weather.home', 
      true, 
      false, // showForecastCard = false
    );
    
    expect(section).not.toBeNull();
    const hasForecast = section?.cards.some(c => c.type === 'weather-forecast');
    expect(hasForecast).toBe(false);
  });
});

describe('createEnergySection', () => {
  it('returns null when showEnergy is false', () => {
    expect(createEnergySection(false)).toBeNull();
  });

  it('returns grid section with heading and energy distribution card', () => {
    const section = createEnergySection(true);
    
    expect(section).not.toBeNull();
    expect(section?.type).toBe('grid');
    expect(section?.cards).toHaveLength(2);
    
    const [heading, distribution] = section!.cards;
    expect(heading.type).toBe('heading');
    expect(distribution.type).toBe('energy-distribution');
  });

  it('honors the linkDashboard parameter', () => {
    const linked = createEnergySection(true, true);
    const unlinked = createEnergySection(true, false);
    const defaultCase = createEnergySection(true);
    
    const linkedCard = linked?.cards.find(c => c.type === 'energy-distribution');
    const unlinkedCard = unlinked?.cards.find(c => c.type === 'energy-distribution');
    const defaultCard = defaultCase?.cards.find(c => c.type === 'energy-distribution');
    
    expect(linkedCard).toMatchObject({ link_dashboard: true });
    expect(unlinkedCard).toMatchObject({ link_dashboard: false });
    expect(defaultCard).toMatchObject({ link_dashboard: true }); // default is true
  });

  it('omits distribution card when showDistributionCard is false', () => {
    const section = createEnergySection(true, true, false);
    
    expect(section).not.toBeNull();
    const hasDistribution = section?.cards.some(c => c.type === 'energy-distribution');
    expect(hasDistribution).toBe(false);
  });

  it('returns null when presentation is none and heading hidden', () => {
    const section = createEnergySection(true, true, true, true, 'none');
    expect(section).toBeNull();
  });

  it('returns heading-only section when presentation is none', () => {
    const section = createEnergySection(true, true, true, false, 'none');
    
    expect(section).not.toBeNull();
    expect(section?.cards).toHaveLength(1);
    expect(section?.cards[0].type).toBe('heading');
  });
});
