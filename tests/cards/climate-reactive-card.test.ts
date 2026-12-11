// ====================================================================
// Tests — the climate group card re-buckets on state change (546)
// ====================================================================
// The climate *view* buckets at generate() time; Home Assistant never
// re-runs generate() on a state change, so a thermostat that starts heating
// stays under "idle" until a reload. The card regroups on every hass update.
//
// The bucket rule and the grouping are pure functions; the DOM behaviour is
// asserted on top of them so a regression in either is visible.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect } from 'vitest';

import '../../src/cards/ClimateGroupCard';
import { bucketClimateEntities, climateBucket } from '../../src/cards/ClimateGroupCard';

class TileStub extends HTMLElement {
  public config: Record<string, unknown> | undefined;
  public hass: unknown;
  setConfig(cfg: Record<string, unknown>): void {
    this.config = cfg;
  }
}
class HeadingStub extends HTMLElement {
  public config: Record<string, unknown> | undefined;
  public hass: unknown;
  setConfig(cfg: Record<string, unknown>): void {
    this.config = cfg;
  }
}
if (!customElements.get('hui-tile-card')) customElements.define('hui-tile-card', TileStub);
if (!customElements.get('hui-heading-card')) customElements.define('hui-heading-card', HeadingStub);

const hassWith = (states: Record<string, { state: string; hvac_action?: string }>): any => ({
  states: Object.fromEntries(
    Object.entries(states).map(([id, s]) => [
      id,
      { entity_id: id, state: s.state, attributes: { hvac_action: s.hvac_action }, last_changed: '', last_updated: '' },
    ])
  ),
  entities: {},
  devices: {},
  areas: {},
  floors: {},
});

describe('climateBucket', () => {
  it('reads the reported action first', () => {
    expect(climateBucket('heat', 'idle')).toBe('idle');
    expect(climateBucket('heat', 'heating')).toBe('heating');
  });

  it('falls back to the coarse state', () => {
    expect(climateBucket('heat', undefined)).toBe('heating');
    expect(climateBucket('cool', undefined)).toBe('cooling');
  });

  it('treats off, unavailable and unknown as off', () => {
    for (const s of ['off', 'unavailable', 'unknown']) {
      expect(climateBucket(s, 'heating')).toBe('off');
    }
  });

  it('counts preheating and defrosting as heating', () => {
    expect(climateBucket('heat', 'preheating')).toBe('heating');
    expect(climateBucket('heat', 'defrosting')).toBe('heating');
  });
});

describe('bucketClimateEntities', () => {
  it('groups without reordering within a bucket', () => {
    const grouped = bucketClimateEntities(['climate.a', 'climate.b', 'climate.c'], (id) =>
      id === 'climate.a' || id === 'climate.c'
        ? { state: 'heat', hvacAction: 'heating' }
        : { state: 'cool', hvacAction: 'cooling' }
    );
    expect(grouped.heating).toEqual(['climate.a', 'climate.c']);
    expect(grouped.cooling).toEqual(['climate.b']);
  });
});

describe('oriel-climate-group-card', () => {
  const mount = (): any => {
    const card = document.createElement('oriel-climate-group-card') as any;
    card.setConfig({ type: 'custom:oriel-climate-group-card', entities: ['climate.living'] });
    return card;
  };

  it('moves a thermostat between buckets when its state changes', () => {
    const card = mount();

    card.hass = hassWith({ 'climate.living': { state: 'heat', hvac_action: 'idle' } });
    let heads = [...card.querySelectorAll('hui-heading-card')].map(
      (h: any) => h.config?.heading
    );
    expect(heads[0]).toMatch(/Idle/);

    // Same element, new state: this is the case the view cannot handle.
    card.hass = hassWith({ 'climate.living': { state: 'heat', hvac_action: 'heating' } });
    heads = [...card.querySelectorAll('hui-heading-card')].map((h: any) => h.config?.heading);
    expect(heads[0]).toMatch(/Heating/);
  });

  it('reuses the tile element instead of rebuilding it', () => {
    const card = mount();
    card.hass = hassWith({ 'climate.living': { state: 'heat', hvac_action: 'idle' } });
    const first = card.querySelector('hui-tile-card');
    card.hass = hassWith({ 'climate.living': { state: 'heat', hvac_action: 'heating' } });
    expect(card.querySelector('hui-tile-card')).toBe(first);
  });

  it('drops the heading when a bucket empties', () => {
    const card = mount();
    card.hass = hassWith({ 'climate.living': { state: 'heat', hvac_action: 'heating' } });
    expect(card.querySelectorAll('hui-heading-card').length).toBe(1);
    card.hass = hassWith({ 'climate.living': { state: 'off', hvac_action: 'idle' } });
    const heads = [...card.querySelectorAll('hui-heading-card')].map((h: any) => h.config?.heading);
    expect(heads.length).toBe(1);
    expect(heads[0]).toMatch(/Off/);
  });
});

describe('parity with the static sections', () => {
  const mountWith = (cfg: Record<string, unknown>): any => {
    const card = document.createElement('oriel-climate-group-card') as any;
    card.setConfig({
      type: 'custom:oriel-climate-group-card',
      entities: ['climate.living'],
      ...cfg,
    });
    return card;
  };

  it('rewires the tile to the Bubble pop-up when drawers are on', () => {
    const card = mountWith({ bubble_drawers: true });
    card.hass = hassWith({ 'climate.living': { state: 'heat', hvac_action: 'heating' } });
    const tile = card.querySelector('hui-tile-card') as any;
    expect(tile.config?.tap_action?.action).toBe('navigate');
  });

  it('leaves the tap action alone when drawers are off', () => {
    const card = mountWith({});
    card.hass = hassWith({ 'climate.living': { state: 'heat', hvac_action: 'heating' } });
    const tile = card.querySelector('hui-tile-card') as any;
    expect(tile.config?.tap_action).toBeUndefined();
  });
});
