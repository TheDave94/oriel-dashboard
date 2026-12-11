// ====================================================================
// Tests — entities on sub-devices find their room (upstream 475)
// ====================================================================
// A sub-device (a plug behind a hub, a sensor behind a bridge) often has no
// area of its own: the area lives on the device it hangs off, referenced by
// `via_device_id`. Resolving only the direct parent left those entities with
// no area, so they dropped out of every room view, area card and grouped
// list even though the user had assigned the parent.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

import '../../src/views/RoomViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const spec = {
  areas: [{ area_id: 'kitchen', name: 'Kitchen' }],
  devices: [
    { id: 'hub', area_id: 'kitchen', name: 'Hub' },
    { id: 'child', area_id: null, name: 'Plug', via_device_id: 'hub' },
    { id: 'grandchild', area_id: null, name: 'Plug meter', via_device_id: 'child' },
    { id: 'orphan', area_id: null, name: 'Rogue' },
  ],
  entities: [
    { entity_id: 'switch.hub_plug', device_id: 'child', state: 'on' },
    { entity_id: 'sensor.plug_power', device_id: 'grandchild', state: '42' },
    { entity_id: 'switch.orphan', device_id: 'orphan', state: 'on' },
  ],
};

describe('device area inheritance', () => {
  it('an entity on a child device joins the parent device area', async () => {
    const hass = makeHass(spec as any);
    Registry.initialize(hass, {});
    const strategy = customElements.get('ll-strategy-view-oriel-room') as any;
    const view = await strategy.generate(
      { area: hass.areas['kitchen'], dashboardConfig: {} },
      hass
    );
    const entities = (view.sections as any[])
      .flatMap((s) => s.cards ?? [])
      .map((c: any) => c.entity)
      .filter(Boolean);
    expect(entities).toContain('switch.hub_plug');
  });

  it('walks more than one level up via_device_id', async () => {
    const hass = makeHass(spec as any);
    Registry.initialize(hass, {});
    const visible = Registry.getVisibleEntityIdsForDomain('sensor');
    expect(visible, 'grandchild device should inherit through its parent').toContain(
      'sensor.plug_power'
    );
  });

  it('does not invent an area for a device with no chain', () => {
    const hass = makeHass(spec as any);
    Registry.initialize(hass, {});
    expect(Registry.getVisibleEntitiesForArea('kitchen').map((e: any) => e.entity_id)).not.toContain(
      'switch.orphan'
    );
  });

  it('survives a cycle in via_device_id', () => {
    const hass = makeHass({
      areas: [{ area_id: 'attic', name: 'Attic' }],
      devices: [
        { id: 'a', area_id: null, via_device_id: 'b', name: 'A' },
        { id: 'b', area_id: null, via_device_id: 'a', name: 'B' },
      ],
      entities: [{ entity_id: 'switch.loop', device_id: 'a', state: 'on' }],
    } as any);
    expect(() => Registry.initialize(hass, {})).not.toThrow();
  });
});
