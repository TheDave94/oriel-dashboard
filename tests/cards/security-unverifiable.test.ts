// ====================================================================
// Tests — "safe" is only claimed when it was actually verified (593)
// ====================================================================
// The security summary tile said "Everything secure" whenever the unsafe
// count was zero — including when the monitored entities were
// unavailable, i.e. when nothing could be checked at all. A false
// all-clear on a safety surface is the worst failure mode a dashboard has.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect } from 'vitest';
import { localize, setupLocalize } from '../../src/utils/localize';
import { makeHass } from '../fixtures/hass';

import { Registry } from '../../src/Registry';
import '../../src/cards/SummaryCard';

const mount = async (entities: Array<Record<string, unknown>>): Promise<any> => {
  const hass = makeHass({ entities } as any);
  // The card reads its entity set from the Registry, which the dashboard
  // strategy initialises in production.
  Registry.resetForTesting();
  Registry.initialize(hass, {} as any);
  setupLocalize(hass);
  const el = document.createElement('oriel-summary-card') as any;
  el.setConfig({ type: 'custom:oriel-summary-card', summary_type: 'security' });
  el.hass = hass;
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
};

const tileName = (el: any): string =>
  String(el.shadowRoot?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('security summary — verified vs unverifiable', () => {
  it('claims "everything secure" only when every monitored entity is readable', async () => {
    const el = await mount([
      { entity_id: 'lock.front', state: 'locked' },
      { entity_id: 'binary_sensor.door', state: 'off', attributes: { device_class: 'door' } },
    ]);
    expect(tileName(el)).toContain(localize('summary.security_safe'));
    el.remove();
  });

  it('says it cannot verify when a monitored entity is unavailable', async () => {
    const el = await mount([
      { entity_id: 'lock.front', state: 'locked' },
      { entity_id: 'binary_sensor.door', state: 'unavailable', attributes: { device_class: 'door' } },
    ]);
    const text = tileName(el);
    expect(text).toContain(localize('summary.security_unverifiable'));
    expect(text).not.toContain(localize('summary.security_safe'));
    el.remove();
  });

  it('treats unknown like unavailable', async () => {
    const el = await mount([{ entity_id: 'lock.front', state: 'unknown' }]);
    expect(tileName(el)).toContain(localize('summary.security_unverifiable'));
    el.remove();
  });

  it('a real unsafe entity still wins over "cannot verify"', async () => {
    const el = await mount([
      { entity_id: 'lock.front', state: 'unlocked' },
      { entity_id: 'binary_sensor.door', state: 'unavailable', attributes: { device_class: 'door' } },
    ]);
    expect(tileName(el)).toContain(localize('summary.security_unsafe'));
    el.remove();
  });
});
