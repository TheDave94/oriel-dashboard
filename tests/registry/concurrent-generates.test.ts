// ====================================================================
// Tests — two Oriel dashboards generating at once do not cross wires
// ====================================================================
// The case that made P2.12 worth finishing: a household where more than one
// dashboard is alive in the same page (a second dashboard element, a dashboard
// and its editor's live preview, a view strategy running while the dashboard
// strategy is still generating).
//
// Registry.initialize now returns the snapshot *it* resolved, and the reader is
// bound to that snapshot and to that snapshot's `hass` — so a generate that
// finishes later cannot change what an earlier one is looking at.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

import '../../src/views/RoomViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const home = (areaId: string, name: string, light: string) =>
  makeHass({
    areas: [{ area_id: areaId, name }],
    entities: [{ entity_id: light, area_id: areaId, state: 'on' }] as any,
  });

describe('concurrent generates', () => {
  it('each reader resolves against the hass it was created for', () => {
    const a = home('office', 'Office', 'light.office');
    const b = home('kitchen', 'Kitchen', 'light.kitchen');

    const readerA = Registry.registryReaderFor(a, {});
    const readerB = Registry.registryReaderFor(b, {});

    // A second generate happened after A bound its reader; A must not follow it.
    expect(readerA.getVisibleEntityIdsForDomain('light')).toEqual(['light.office']);
    expect(readerB.getVisibleEntityIdsForDomain('light')).toEqual(['light.kitchen']);
  });

  it('a config-scoped exclusion in one generate does not leak into the other', () => {
    const a = home('office', 'Office', 'light.office');
    const b = home('kitchen', 'Kitchen', 'light.kitchen');

    const excluded = { areas_options: { office: { groups_options: { lights: { hidden: ['light.office'] } } } } };
    const readerA = Registry.registryReaderFor(a, excluded as any);
    // B passes a real config of its own: an *empty* config deliberately inherits
    // the previous one (a view strategy generating under a dashboard relies on
    // that), so the isolation claim is about two configs, not one config and {}.
    const readerB = Registry.registryReaderFor(b, { show_clock_card: false } as any);

    expect(readerA.isHiddenByConfig('light.office')).toBe(true);
    expect(readerB.isHiddenByConfig('light.office')).toBe(false);
    expect(readerB.getVisibleEntityIdsForDomain('light')).toEqual(['light.kitchen']);
  });

  it('a room view generated for A still describes A after B generates', async () => {
    const a = home('office', 'Office', 'light.office');
    const b = home('kitchen', 'Kitchen', 'light.kitchen');

    const strategy = customElements.get('ll-strategy-view-oriel-room') as any;
    const viewA = await strategy.generate(
      { area: (a.areas as any)['office'], groups_options: {}, dashboardConfig: {} },
      a
    );
    // B generates second and would have moved any global pointer.
    await strategy.generate(
      { area: (b.areas as any)['kitchen'], groups_options: {}, dashboardConfig: {} },
      b
    );

    const json = JSON.stringify(viewA);
    expect(json).toContain('light.office');
    expect(json).not.toContain('light.kitchen');
  });
});
