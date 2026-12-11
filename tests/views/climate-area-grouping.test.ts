// ====================================================================
// Tests — climate view grouped by area (upstream 467/528)
// ====================================================================
// The climate view buckets by activity, which answers "what is running
// now". In a house with several identically named thermostats it stops
// answering "which one" — so area grouping is offered as an opt-in.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';
import { setupLocalize, localize } from '../../src/utils/localize';

import '../../src/views/ClimateViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const hass = () => {
  const h = makeHass({
    areas: [
      { area_id: 'living', name: 'Living' },
      { area_id: 'bedroom', name: 'Bedroom' },
    ],
    entities: [
      { entity_id: 'climate.living', area_id: 'living', state: 'heat', attributes: { hvac_action: 'heating' } },
      { entity_id: 'climate.bedroom', area_id: 'bedroom', state: 'cool', attributes: { hvac_action: 'cooling' } },
      { entity_id: 'climate.spare', state: 'off' },
    ],
  });
  setupLocalize(h);
  return h;
};

async function headings(config: Record<string, unknown>): Promise<string[]> {
  Registry.resetForTesting();
  const h = hass();
  const strategy = customElements.get('ll-strategy-view-oriel-climate') as any;
  const view = await strategy.generate({ config }, h);
  return ((view.sections as any[]) ?? [])
    .flatMap((s) => s.cards ?? [])
    .filter((c: any) => c.type === 'heading')
    .map((c: any) => c.heading);
}

describe('climate area grouping', () => {
  it('emits the reactive climate card by default (D17)', async () => {
    Registry.resetForTesting();
    const h = hass();
    const strategy = customElements.get('ll-strategy-view-oriel-climate') as any;
    const view = await strategy.generate({ config: {} }, h);
    const cards = ((view.sections as any[]) ?? []).flatMap((s) => s.cards ?? []);
    expect(cards.some((c: any) => c.type === 'custom:oriel-climate-group-card')).toBe(true);
    expect(cards.filter((c: any) => c.type === 'heading')).toHaveLength(0);
  });

  it('groups by activity when the reactive card is switched off', async () => {
    const found = await headings({ climate_reactive_grouping: false });
    expect(found.some((h) => h.startsWith(localize('climate.heating')))).toBe(true);
    expect(found.some((h) => h.startsWith(localize('climate.cooling')))).toBe(true);
  });

  it('groups by area when asked, in area-name order', async () => {
    const found = await headings({ climate_group_by_area: true });
    expect(found[0]).toContain('Bedroom');
    expect(found[1]).toContain('Living');
  });

  it('keeps an entity with no area instead of dropping it', async () => {
    const found = await headings({ climate_group_by_area: true });
    expect(found.some((h) => h.startsWith(localize('climate.unassigned')))).toBe(true);
  });

  it('no longer emits activity headings in that mode', async () => {
    const found = await headings({ climate_group_by_area: true });
    expect(found.some((h) => h.startsWith(localize('climate.heating')))).toBe(false);
  });
});
