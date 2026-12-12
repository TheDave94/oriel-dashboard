// ====================================================================
// Tests — shouldRegenerate() states the staleness rule where HA reads it
// ====================================================================
// Audit P2.10. Oriel compared four registry object identities inside
// `Registry.initialize()`; the strategy API offers `shouldRegenerate(config,
// oldHass, newHass)` for exactly this. Same rule, stated where Home Assistant
// asks for it — the Registry keeps its own check for the paths that never reach
// this hook.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect } from 'vitest';

import { makeHass } from '../fixtures/hass';

import '../../src/oriel';

const strategy = () => customElements.get('ll-strategy-dashboard-oriel') as any;

const base = () => makeHass({ areas: [{ area_id: 'office', name: 'Office' }] });

describe('shouldRegenerate', () => {
  it('regenerates when there is no previous hass', () => {
    expect(strategy().shouldRegenerate({}, undefined, base())).toBe(true);
  });

  it('does not regenerate when nothing registry-shaped changed', () => {
    const hass = base();
    expect(strategy().shouldRegenerate({}, hass, hass)).toBe(false);
  });

  it('regenerates when the entity registry is replaced', () => {
    const before = base();
    const after = { ...before, entities: { ...before.entities } } as any;
    expect(strategy().shouldRegenerate({}, before, after)).toBe(true);
  });

  it('regenerates for areas, devices and floors too', () => {
    const before = base();
    for (const key of ['areas', 'devices', 'floors'] as const) {
      const after = { ...before, [key]: { ...(before as any)[key] } } as any;
      expect(strategy().shouldRegenerate({}, before, after), key).toBe(true);
    }
  });

  it('ignores a state-only change, which needs no rebuild', () => {
    const before = base();
    // Same registry objects, new states object: HA pushes states constantly and
    // regenerating on that would rebuild the dashboard on every sensor tick.
    const after = { ...before, states: { ...before.states } } as any;
    expect(strategy().shouldRegenerate({}, before, after)).toBe(false);
  });
});
