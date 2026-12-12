// ====================================================================
// Tests — visibility rules HA can evaluate itself (audit P1.7)
// ====================================================================
// `section_visibility` was always resolved at generate time, so a section hidden
// by a rule could only come back on a regenerate — the entity could flip all day
// and the dashboard would not notice.
//
// A `{entity, state}` rule is exactly HA's native visibility condition, so it is
// handed to HA instead: the section is emitted with `visibility` and HA shows or
// hides it live. Rules with no native equivalent keep the generate-time decision.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

import '../../src/views/OverviewViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const GATE = 'input_boolean.show_weather';

async function overview(config: Record<string, unknown>, gateState = 'off'): Promise<any> {
  const hass = makeHass({
    areas: [{ area_id: 'office', name: 'Office' }],
    entities: [
      { entity_id: 'weather.home', area_id: 'office', state: 'sunny' },
      { entity_id: GATE, area_id: 'office', state: gateState },
    ] as any,
  });
  Registry.initialize(hass, config as any);
  const strategy = customElements.get('ll-strategy-view-oriel-overview') as any;
  return strategy.generate({ dashboardConfig: config }, hass);
}

const weatherSection = (view: any): any =>
  (view.sections ?? []).find((s: any) => JSON.stringify(s).includes('weather.home'));

describe('native visibility for 1:1 rules', () => {
  it('emits the section with a native condition instead of dropping it', async () => {
    const view = await overview({
      section_visibility: { weather: { entity: GATE, state: 'on' } },
    });
    const section = weatherSection(view);
    expect(section).toBeDefined();
    expect(section.visibility).toEqual([{ condition: 'state', entity: GATE, state: 'on' }]);
  });

  it('keeps the section when the gate is already open', async () => {
    const view = await overview(
      { section_visibility: { weather: { entity: GATE, state: 'on' } } },
      'on'
    );
    expect(weatherSection(view)?.visibility).toHaveLength(1);
  });

  it('still resolves a rule with no native equivalent at generate time', async () => {
    // A role rule cannot be expressed as a state condition, so the section must
    // be decided here — and with no matching role it is absent.
    const view = await overview({
      section_visibility: { weather: { role: 'admin' } as any },
    });
    expect(weatherSection(view)).toBeUndefined();
  });

  it('leaves sections without a rule alone', async () => {
    const view = await overview({});
    expect(weatherSection(view)?.visibility).toBeUndefined();
  });
});
