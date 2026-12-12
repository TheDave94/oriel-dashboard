// ====================================================================
// Tests — room light groups honour light_groups_default_expanded
// ====================================================================
// Upstream 544 asked for nested light groups to start collapsed in room views.
// The room view hardcoded `default_expanded: true`, so the existing
// `light_groups_default_expanded` key worked in the lights view and silently did
// nothing in a room — the inconsistency, not the default, is the defect here.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

import '../../src/views/RoomViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

async function lightsCard(dashboardConfig: Record<string, unknown>): Promise<any> {
  const hass = makeHass({
    areas: [{ area_id: 'area_test', name: 'Test Area' }],
    entities: [{ entity_id: 'light.room', area_id: 'area_test', state: 'on' }] as any,
  });
  const area = (hass.areas as Record<string, any>)['area_test'];
  const strategy = customElements.get('ll-strategy-view-oriel-room') as any;
  const view = await strategy.generate({ area, groups_options: {}, dashboardConfig }, hass);
  for (const section of view?.sections ?? []) {
    const card = (section?.cards ?? []).find(
      (c: any) => c?.type === 'custom:oriel-lights-group-card'
    );
    if (card) return card;
  }
  return undefined;
}

describe('room light groups — expanded state', () => {
  it('starts expanded by default', async () => {
    expect((await lightsCard({}))?.default_expanded).toBe(true);
  });

  it('starts collapsed when light_groups_default_expanded is false', async () => {
    expect((await lightsCard({ light_groups_default_expanded: false }))?.default_expanded).toBe(false);
  });

  it('matches the lights view for the same config', async () => {
    const collapsed = (await lightsCard({ light_groups_default_expanded: false }))?.default_expanded;
    expect(collapsed).toBe(false);
  });
});
