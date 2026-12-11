// ====================================================================
// Tests — views_order reorders the generated tabs (upstream 545)
// ====================================================================
// The tab order of a generated dashboard was fixed by generation order;
// users asked to choose it. The rule mirrors sections_order: listed paths
// first, everything else after, in generated order — so a stale or partial
// list can never drop a view.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

import '../../src/oriel';

beforeEach(() => {
  Registry.resetForTesting();
});

const hass = () =>
  makeHass({
    areas: [{ area_id: 'kitchen', name: 'Kitchen' }],
    entities: [{ entity_id: 'light.kitchen', area_id: 'kitchen', state: 'on' }],
  });

async function paths(config: Record<string, unknown>): Promise<string[]> {
  Registry.resetForTesting();
  const strategy = customElements.get('ll-strategy-dashboard-oriel') as any;
  const dashboard = await strategy.generate(config, hass());
  return (dashboard.views as any[]).map((v) => v.path);
}

describe('views_order', () => {
  it('leaves the generated order alone when unset', async () => {
    const generated = await paths({ show_summary_views: true });
    expect(generated[0]).toBe('home');
  });

  it('moves a named view to the front', async () => {
    const generated = await paths({ show_summary_views: true });
    const target = generated[1];
    const ordered = await paths({ show_summary_views: true, views_order: [target] });
    expect(ordered[0]).toBe(target);
  });

  it('keeps every view — order is a preference, not a filter', async () => {
    const generated = await paths({ show_summary_views: true });
    const ordered = await paths({ show_summary_views: true, views_order: ['lights'] });
    expect([...ordered].sort()).toEqual([...generated].sort());
  });

  it('ignores a path that does not exist', async () => {
    const generated = await paths({ show_summary_views: true });
    const ordered = await paths({ show_summary_views: true, views_order: ['nope', 'covers'] });
    // Compare copies: sort() mutates, and sorting `ordered` before the
    // positional assertion below would test nothing.
    expect([...ordered].sort()).toEqual([...generated].sort());
    expect(ordered[0]).toBe('covers');
  });

  it('ignores duplicate entries', async () => {
    const ordered = await paths({ show_summary_views: true, views_order: ['lights', 'lights'] });
    expect(new Set(ordered).size).toBe(ordered.length);
  });
});
