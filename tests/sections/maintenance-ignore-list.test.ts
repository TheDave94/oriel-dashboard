// ====================================================================
// Tests — maintenance ignore list (upstream 395/431/485)
// ====================================================================
// An update on a device that is deliberately powered off — a camera on a
// switch, a seasonal device — can never be taken, so the maintenance row
// becomes a permanent false alarm. The ignore list drops it by entity id or
// by the device the entity belongs to.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';
import { createMaintenanceSection } from '../../src/sections/MaintenanceSection';
import type { OrielConfig } from '../../src/types/strategy';

beforeEach(() => {
  Registry.resetForTesting();
});

/** The reader for whatever snapshot the test just initialized. */
const registryFor = () => Registry.reader();

const hass = () =>
  makeHass({
    areas: [{ area_id: 'garden', name: 'Garden' }],
    devices: [{ id: 'cam', area_id: 'garden', name: 'Camera' }],
    entities: [
      { entity_id: 'update.camera_firmware', device_id: 'cam', state: 'on' },
      { entity_id: 'update.core', state: 'on' },
    ],
  });

const tiles = (section: any): string[] =>
  (section?.cards ?? []).filter((c: any) => c.type === 'tile').map((c: any) => c.entity);

describe('maintenance ignore list', () => {
  it('shows every pending update when nothing is configured', () => {
    Registry.initialize(hass(), {} as OrielConfig);
    const section = createMaintenanceSection(registryFor(), hass(), true);
    expect(tiles(section)).toEqual(['update.camera_firmware', 'update.core']);
  });

  it('drops an ignored entity id', () => {
    const cfg = { maintenance_ignored_entities: ['update.camera_firmware'] } as OrielConfig;
    Registry.initialize(hass(), cfg);
    const section = createMaintenanceSection(registryFor(), hass(), true, false, cfg);
    expect(tiles(section)).toEqual(['update.core']);
  });

  it('drops every update on an ignored device', () => {
    const cfg = { maintenance_ignored_devices: ['cam'] } as OrielConfig;
    Registry.initialize(hass(), cfg);
    const section = createMaintenanceSection(registryFor(), hass(), true, false, cfg);
    expect(tiles(section)).toEqual(['update.core']);
  });

  it('returns nothing when every pending update is ignored', () => {
    const cfg = {
      maintenance_ignored_entities: ['update.camera_firmware', 'update.core'],
    } as OrielConfig;
    Registry.initialize(hass(), cfg);
    expect(createMaintenanceSection(registryFor(), hass(), true, false, cfg)).toBeNull();
  });

  it('ignores ids that are not pending without disturbing the rest', () => {
    const cfg = { maintenance_ignored_entities: ['update.not_here'] } as OrielConfig;
    Registry.initialize(hass(), cfg);
    const section = createMaintenanceSection(registryFor(), hass(), true, false, cfg);
    expect(tiles(section)).toHaveLength(2);
  });
});
