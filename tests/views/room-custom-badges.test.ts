// ====================================================================
// Tests — custom badges in room views (upstream 538)
// ====================================================================
// `custom_badges` only ever landed in the dashboard header. A badge is often
// about one room ("Open the garage", a humidity probe), and there was no way to
// put it where it belongs.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

import '../../src/views/RoomViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const ENTITIES = [{ entity_id: 'light.office', area_id: 'office', state: 'on' }];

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

const badge = () => ({ parsed_config: { type: 'entity', entity: 'sun.sun' } });

describe('custom badges in rooms', () => {
  it('adds a badge aimed at that area to its room header', async () => {
    const view = await roomView('office', {
      custom_badges: [{ ...badge(), target_area: 'office' }],
    });
    const json = JSON.stringify(view.badges);
    expect(json).toContain('sun.sun');
  });

  it('keeps it out of every other room', async () => {
    const view = await roomView('kitchen', {
      custom_badges: [{ ...badge(), target_area: 'office' }],
    });
    expect(JSON.stringify(view.badges)).not.toContain('sun.sun');
  });

  it('ignores a dashboard-wide badge here — it belongs on the dashboard', async () => {
    const view = await roomView('office', { custom_badges: [badge()] });
    expect(JSON.stringify(view.badges)).not.toContain('sun.sun');
  });

  it('skips an entry whose YAML never parsed', async () => {
    const view = await roomView('office', {
      custom_badges: [{ target_area: 'office', yaml: 'type: [' }],
    });
    expect(JSON.stringify(view.badges)).not.toContain('sun.sun');
  });
});
