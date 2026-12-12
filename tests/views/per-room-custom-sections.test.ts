// ====================================================================
// Tests — per-room custom sections (upstream 317)
// ====================================================================
// The census row asks for "custom_sections scoped to one room". Oriel already
// has the mechanism under a different name: `areas_options.<area>.
// room_view_overrides.sections`, with an editor YAML box, a `append_default`
// switch and its own tests elsewhere. This pins the scoping that makes it the
// same feature — one room only, appended by default, replaceable.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

import '../../src/views/RoomViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const ENTITIES = [
  { entity_id: 'light.office', area_id: 'office', state: 'on' },
  { entity_id: 'light.kitchen', area_id: 'kitchen', state: 'on' },
];

async function roomView(areaId: string, config: Record<string, unknown>): Promise<any> {
  const hass = makeHass({
    areas: [
      { area_id: 'office', name: 'Office' },
      { area_id: 'kitchen', name: 'Kitchen' },
    ],
    entities: ENTITIES as any,
  });
  const area = (hass.areas as Record<string, any>)[areaId];
  const strategy = customElements.get('ll-strategy-view-oriel-room') as any;
  return strategy.generate({ area, groups_options: {}, dashboardConfig: config }, hass);
}

const CUSTOM_SECTION = {
  type: 'grid',
  cards: [{ type: 'markdown', content: 'Office notes' }],
};

const perArea = (extra: Record<string, unknown> = {}) => ({
  areas_options: {
    office: { room_view_overrides: { sections: [CUSTOM_SECTION], ...extra } },
  },
});

describe('per-room custom sections', () => {
  it('adds the section to the room it is configured for', async () => {
    const view = await roomView('office', perArea());
    expect(JSON.stringify(view.sections)).toContain('Office notes');
  });

  it('appends by default, keeping the generated sections', async () => {
    const view = await roomView('office', perArea());
    expect(view.sections.length).toBeGreaterThan(1);
    expect(JSON.stringify(view.sections[view.sections.length - 1])).toContain('Office notes');
  });

  it('replaces the generated sections when append_default is false', async () => {
    const view = await roomView('office', perArea({ append_default: false }));
    expect(view.sections).toHaveLength(1);
    expect(JSON.stringify(view.sections[0])).toContain('Office notes');
  });

  it('never leaks into another room', async () => {
    const view = await roomView('kitchen', perArea());
    expect(JSON.stringify(view.sections)).not.toContain('Office notes');
  });
});
