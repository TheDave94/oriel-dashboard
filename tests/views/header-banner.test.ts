// ====================================================================
// Tests — a text bar on every generated view (upstream 463)
// ====================================================================
// Upstream asked for a banner / notification bar in the view headers. Oriel had
// entity-watched safety banners on the overview only; there was no way to show a
// plain line — "Guests this weekend", "Heating off for the summer" — anywhere.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

import '../../src/oriel';

beforeEach(() => {
  Registry.resetForTesting();
});

const hass = (flag = 'on') =>
  makeHass({
    areas: [{ area_id: 'office', name: 'Office' }],
    entities: [
      { entity_id: 'light.office', area_id: 'office', state: 'on' },
      { entity_id: 'input_boolean.guests', area_id: 'office', state: flag },
    ] as any,
  });

async function dashboard(config: Record<string, unknown>, flag = 'on'): Promise<any> {
  Registry.resetForTesting();
  const strategy = customElements.get('ll-strategy-dashboard-oriel') as any;
  return strategy.generate(config, hass(flag));
}

/** True when the given view carries the banner text anywhere in its sections. */
function hasBanner(view: any, text: string): boolean {
  return JSON.stringify(view ?? {}).includes(text);
}

describe('header banner', () => {
  it('puts the bar at the top of every view', async () => {
    const d = await dashboard({ header_banner: { text: 'Guests this weekend' } });
    expect(d.views.length).toBeGreaterThan(1);
    for (const view of d.views) if (view.sections) expect(hasBanner(view, 'Guests')).toBe(true);
  });

  it('the bar is the first thing in a view, above the generated sections', async () => {
    const d = await dashboard({ header_banner: { text: 'Guests this weekend' } });
    const view = d.views.find((v: any) => Array.isArray(v.sections) && v.sections.length > 1);
    expect(JSON.stringify(view.sections[0])).toContain('Guests');
  });

  it('is absent when no text is set', async () => {
    const d = await dashboard({ header_banner: {} });
    expect(hasBanner(d.views[0], 'Guests')).toBe(false);
  });

  it('honours a visibility rule', async () => {
    const config = {
      header_banner: { text: 'Guests this weekend', visibility: { entity: 'input_boolean.guests' } },
    };
    const shown = await dashboard(config, 'on');
    const hidden = await dashboard(config, 'off');
    expect(hasBanner(shown.views[0], 'Guests')).toBe(true);
    expect(hasBanner(hidden.views[0], 'Guests')).toBe(false);
  });
});
