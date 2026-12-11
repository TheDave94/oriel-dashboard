// ====================================================================
// Tests — "hide this badge" must not hide the entity (#416/#418 upstream)
// ====================================================================
// The editor stores a room's badge selection under
// areas_options.<area>.groups_options.badges.hidden. The room builder
// honours that list when it decides which badges to emit — but the Registry
// also folds every groups_options.<group>.hidden into one dashboard-wide
// exclusion set, and 'badges' is not an entity group.
//
// The result was silent data loss: un-ticking a badge removed the entity
// from its room view, from the domain views and from the summaries, with
// nothing on screen and nothing in the log to explain where it went.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';
import type { OrielConfig } from '../../src/types/strategy';

import '../../src/views/RoomViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const hass = () =>
  makeHass({
    areas: [{ area_id: 'office', name: 'Office' }],
    entities: [
      { entity_id: 'sensor.office_pm25', area_id: 'office', state: '4', attributes: { device_class: 'pm25', unit_of_measurement: 'µg/m³' } },
      { entity_id: 'light.office', area_id: 'office', state: 'on' },
    ],
  });

const withBadgeHidden = (): OrielConfig =>
  ({
    areas_options: {
      office: { groups_options: { badges: { hidden: ['sensor.office_pm25'] } } },
    },
  }) as OrielConfig;

describe('badge hiding stays inside the badges', () => {
  it('does not remove the entity from the registry', () => {
    Registry.initialize(hass(), withBadgeHidden());
    const visible = Registry.getVisibleEntityIdsForDomain('sensor');
    expect(visible, 'un-badging must not hide the entity dashboard-wide').toContain(
      'sensor.office_pm25'
    );
  });

  it('still hides the badge inside the room', async () => {
    const h = hass();
    Registry.resetForTesting();
    const strategy = customElements.get('ll-strategy-view-oriel-room') as any;
    // The dashboard strategy hands the room view its area's groups_options
    // directly (oriel.ts), so the test must do the same — passing only the
    // dashboard config would silently exercise the "no badge config" path.
    const cfg = withBadgeHidden();
    const view = await strategy.generate(
      {
        area: h.areas['office'],
        dashboardConfig: cfg,
        groups_options: cfg.areas_options?.office?.groups_options ?? {},
      },
      h
    );
    const badges = ((view as any).badges ?? []) as any[];
    expect(badges.find((b) => b.entity === 'sensor.office_pm25')).toBeUndefined();
  });

  it('an entity group hidden list keeps working', () => {
    // The real entity groups must not lose their exclusion by this change.
    const cfg = {
      areas_options: { office: { groups_options: { sensors: { hidden: ['sensor.office_pm25'] } } } },
    } as OrielConfig;
    Registry.initialize(hass(), cfg);
    expect(Registry.getVisibleEntityIdsForDomain('sensor')).not.toContain('sensor.office_pm25');
  });
});
