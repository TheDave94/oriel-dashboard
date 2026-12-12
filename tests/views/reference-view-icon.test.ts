// ====================================================================
// Tests — a referenced view inherits its source icon (upstream 516/579)
// ====================================================================
// Pointing a custom view at another dashboard's view used to throw the source
// icon away and substitute a generic one, so every reference looked identical
// in the tab bar. The icon is the one identity field worth inheriting; title
// and path stay the user's.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach, vi } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

import '../../src/oriel';

beforeEach(() => {
  Registry.resetForTesting();
});

const hass = () =>
  makeHass({
    areas: [{ area_id: 'office', name: 'Office' }],
    entities: [{ entity_id: 'light.desk', area_id: 'office', state: 'on' }],
  });

/** Make `lovelace/config` resolve to a source dashboard with one view. */
function withSource(h: any, view: Record<string, unknown>): any {
  h.callWS = async () => ({ views: [view] });
  return h;
}

async function generate(config: Record<string, unknown>, source?: Record<string, unknown>): Promise<any> {
  Registry.resetForTesting();
  const h = hass();
  if (source) withSource(h, source);
  const strategy = customElements.get('ll-strategy-dashboard-oriel') as any;
  const dashboard = await strategy.generate(config, h);
  return dashboard.views as any[];
}

const refView = (extra: Record<string, unknown> = {}) => ({
  title: 'Map view',
  path: 'custom-map',
  ref_dashboard: 'map',
  ref_view: '0',
  ...extra,
});

describe('referenced view icon', () => {
  it('inherits the source icon when the user sets none', async () => {
    const views = await generate(
      { custom_views: [refView()] },
      { title: 'Source', path: '0', icon: 'mdi:map', cards: [] }
    );
    const view = views.find((v) => v.path === 'custom-map');
    expect(view?.icon).toBe('mdi:map');
  });

  it('prefers an explicitly configured icon', async () => {
    const views = await generate(
      { custom_views: [refView({ icon: 'mdi:star' })] },
      { title: 'Source', path: '0', icon: 'mdi:map', cards: [] }
    );
    expect(views.find((v) => v.path === 'custom-map')?.icon).toBe('mdi:star');
  });

  it('falls back to the generic marker when the source has no icon', async () => {
    const views = await generate(
      { custom_views: [refView()] },
      { title: 'Source', path: '0', cards: [] }
    );
    expect(views.find((v) => v.path === 'custom-map')?.icon).toBe('mdi:card-text-outline');
  });

  it('still does not inherit the source title or path', async () => {
    const views = await generate(
      { custom_views: [refView()] },
      { title: 'Source title', path: 'source-path', icon: 'mdi:map', cards: [] }
    );
    const view = views.find((v) => v.path === 'custom-map');
    expect(view?.title).toBe('Map view');
    expect(views.some((v) => v.path === 'source-path')).toBe(false);
  });
});
