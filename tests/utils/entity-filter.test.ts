// ============================================================================
// Tests — entity-filter utilities
// ============================================================================
// Verifies person collection and weather entity lookup behaviours.
// These functions operate over the Registry singleton — tests reset it
// between cases via Registry.resetForTesting().
// ============================================================================

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import {
  collectPersons,
  findWeatherEntity,
} from '../../src/utils/entity-filter';
import { makeHass } from '../fixtures/hass';

beforeEach(() => {
  Registry.resetForTesting();
});

describe('collectPersons', () => {
  it('returns empty array when no person domain entities exist', () => {
    const hass = makeHass({ 
      entities: [
        { entity_id: 'light.kitchen', state: 'on' },
        { entity_id: 'sensor.temperature', state: '22' },
      ] 
    });
    Registry.initialize(hass, {});
    const result = collectPersons(Registry.reader(), hass, {});
    expect(result).toEqual([]);
    expect(result.length).toBe(0);
  });

  it('collects each visible person with display name and home status', () => {
    const hass = makeHass({
      entities: [
        { entity_id: 'person.alice', state: 'home', attributes: { friendly_name: 'Alice Smith' } },
        { entity_id: 'person.bob', state: 'work', attributes: { friendly_name: 'Bob' } },
        { entity_id: 'person.charlie', state: 'home', attributes: { friendly_name: 'Charlie' } },
      ],
    });
    Registry.initialize(hass, {});
    const result = collectPersons(Registry.reader(), hass, {});
    
    expect(result).toHaveLength(3);
    expect(result[0]).toMatchObject({
      entity_id: 'person.alice',
      name: 'Alice Smith',
      state: 'home',
      isHome: true,
    });
    expect(result[1]).toMatchObject({
      entity_id: 'person.bob',
      name: 'Bob',
      state: 'work',
      isHome: false,
    });
    expect(result[2]).toMatchObject({
      entity_id: 'person.charlie',
      name: 'Charlie',
      state: 'home',
      isHome: true,
    });
  });

  it('derives display name from entity id when friendly_name is absent', () => {
    const hass = makeHass({
      entities: [
        { entity_id: 'person.diana', state: 'home' },
        { entity_id: 'person.eve.smith', state: 'away' },
      ],
    });
    Registry.initialize(hass, {});
    const result = collectPersons(Registry.reader(), hass, {});
    
    expect(result).toHaveLength(2);
    expect(result[0].name).toBe('diana');
    expect(result[1].name).toBe('eve');
  });

  it('derives display name from entity id when friendly_name is not a string', () => {
    const hass = makeHass({
      entities: [
        { entity_id: 'person.frank', state: 'home', attributes: { friendly_name: 123 } },
        { entity_id: 'person.grace', state: 'home', attributes: { friendly_name: null } },
        { entity_id: 'person.heidi', state: 'home', attributes: { friendly_name: undefined } },
      ],
    });
    Registry.initialize(hass, {});
    const result = collectPersons(Registry.reader(), hass, {});
    
    expect(result[0].name).toBe('frank');
    expect(result[1].name).toBe('grace');
    expect(result[2].name).toBe('heidi');
  });

  it('marks isHome true only for exact "home" state', () => {
    const hass = makeHass({
      entities: [
        { entity_id: 'person.alice', state: 'home' },
        { entity_id: 'person.bob', state: 'Home' },
        { entity_id: 'person.charlie', state: 'away' },
        { entity_id: 'person.diana', state: 'not_home' },
      ],
    });
    Registry.initialize(hass, {});
    const result = collectPersons(Registry.reader(), hass, {});
    
    const byId = Object.fromEntries(result.map(p => [p.entity_id, p]));
    expect(byId['person.alice'].isHome).toBe(true);
    expect(byId['person.bob'].isHome).toBe(false);
    expect(byId['person.charlie'].isHome).toBe(false);
    expect(byId['person.diana'].isHome).toBe(false);
  });
});

describe('findWeatherEntity', () => {
  it('returns undefined when no weather entities exist', () => {
    const hass = makeHass({ 
      entities: [
        { entity_id: 'sensor.temperature', state: '22' },
        { entity_id: 'light.living_room', state: 'on' },
      ] 
    });
    Registry.initialize(hass, {});
    expect(findWeatherEntity(Registry.reader(), hass)).toBeUndefined();
  });

  it('returns the first visible weather entity in registry order', () => {
    const hass = makeHass({
      entities: [
        { entity_id: 'weather.home', state: 'sunny' },
        { entity_id: 'weather.forecast', state: 'cloudy' },
        { entity_id: 'weather.backup', state: 'rainy' },
      ],
    });
    Registry.initialize(hass, {});
    expect(findWeatherEntity(Registry.reader(), hass)).toBe('weather.home');
  });

  it('returns undefined when weather entities exist but lack states', () => {
    const hass = makeHass({
      entities: [
        { entity_id: 'weather.home', stateOnly: true },
      ],
    });
    Registry.initialize(hass, {});
    // stateOnly entities have states but no registry entry, so Registry won't see them
    expect(findWeatherEntity(Registry.reader(), hass)).toBeUndefined();
  });
});
