// ====================================================================
// Tests — area cards can show the area's picture (upstream 380/386)
// ====================================================================
// HA's area card supports display_type 'picture' and uses the picture the
// user already assigned to the area. Oriel hardcoded 'compact'. The catch:
// HA renders a picture card with no picture as nothing useful, so a
// configured 'picture' mode must fall back per area rather than blank it.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';
import { createAreasSection } from '../../src/sections/AreasSection';
import type { OrielConfig } from '../../src/types/strategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const hass = () =>
  makeHass({
    areas: [
      { area_id: 'garden', name: 'Garden', picture: 'https://example.invalid/g.png' },
      { area_id: 'hall', name: 'Hall' },
    ],
    entities: [{ entity_id: 'light.hall', area_id: 'hall', state: 'on' }],
  });

const areaCards = (cfg: OrielConfig): any[] => {
  const h = hass();
  Registry.initialize(h, cfg);
  const areas = Object.values(h.areas) as any[];
  const section = createAreasSection(Registry.reader(), cfg, areas, false, h, false, false) as any;
  const cards = (section?.cards ?? []) as any[];
  return cards.filter((c) => c.type === 'area');
};

describe('area card display', () => {
  it('is compact by default', () => {
    for (const card of areaCards({} as OrielConfig)) {
      expect(card.display_type).toBe('compact');
    }
  });

  it('uses the area picture when asked and the area has one', () => {
    const cards = areaCards({ area_card_display: 'picture' } as OrielConfig);
    const garden = cards.find((c) => c.area === 'garden');
    expect(garden?.display_type).toBe('picture');
  });

  it('falls back to compact for an area without a picture', () => {
    const cards = areaCards({ area_card_display: 'picture' } as OrielConfig);
    const hall = cards.find((c) => c.area === 'hall');
    expect(hall?.display_type).toBe('compact');
  });

  it('an unknown value behaves like the default', () => {
    const cards = areaCards({ area_card_display: 'nonsense' as any } as OrielConfig);
    for (const card of cards) expect(card.display_type).toBe('compact');
  });
});
