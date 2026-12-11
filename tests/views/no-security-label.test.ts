// ====================================================================
// Tests — the `no_security` label is scoped to the security surface
// ====================================================================
// A test rig, a spare contact, a doorbell that is not a security concern:
// the only way to keep it out of the security view was `no_dboard`, which
// removes the entity from the whole dashboard. Upstream 522/523 asked for a
// label that means "not security", not "not here".
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

import '../../src/views/SecurityViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const hass = (labels: string[]) =>
  makeHass({
    areas: [{ area_id: 'hall', name: 'Hall' }],
    entities: [
      { entity_id: 'binary_sensor.test_rig', area_id: 'hall', state: 'off', labels, attributes: { device_class: 'door' } },
      { entity_id: 'binary_sensor.front_door', area_id: 'hall', state: 'off', attributes: { device_class: 'door' } },
    ],
  });

async function securityEntityIds(labels: string[]): Promise<string[]> {
  Registry.resetForTesting();
  const h = hass(labels);
  const strategy = customElements.get('ll-strategy-view-oriel-security') as any;
  const view = await strategy.generate({ config: {} }, h);
  return (view.sections as any[])
    .flatMap((s) => s.cards ?? [])
    .map((c: any) => c.entity)
    .filter(Boolean);
}

describe('no_security label', () => {
  it('keeps a labelled contact out of the security view', async () => {
    const ids = await securityEntityIds(['no_security']);
    expect(ids).toContain('binary_sensor.front_door');
    expect(ids).not.toContain('binary_sensor.test_rig');
  });

  it('leaves unlabelled entities alone', async () => {
    const ids = await securityEntityIds([]);
    expect(ids).toEqual(expect.arrayContaining(['binary_sensor.test_rig', 'binary_sensor.front_door']));
  });

  it('does not hide the entity from the rest of the dashboard', () => {
    const h = hass(['no_security']);
    Registry.initialize(h, {} as any);
    expect(Registry.isExcludedByLabel('binary_sensor.test_rig')).toBe(false);
    expect(Registry.getVisibleEntityIdsForDomain('binary_sensor')).toContain('binary_sensor.test_rig');
  });

  it('is a different label from no_dboard', () => {
    const h = hass(['no_dboard']);
    Registry.initialize(h, {} as any);
    expect(Registry.isExcludedByLabel('binary_sensor.test_rig')).toBe(true);
    expect(Registry.isExcludedFromSecurity('binary_sensor.test_rig')).toBe(false);
  });
});
