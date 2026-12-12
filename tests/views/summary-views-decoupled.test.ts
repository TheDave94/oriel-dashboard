// ====================================================================
// Tests — a summary view without its summary tile (upstream 391, 417)
// ====================================================================
// Only the batteries view could outlive its tile. Lights, covers, security and
// climate were tied to the tile flag, so a dashboard without the lights tile
// had no lights page — the page is useful on its own, especially on a wall
// panel reached by deep link.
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
    areas: [{ area_id: 'office', name: 'Office' }],
    entities: [
      { entity_id: 'light.office', area_id: 'office', state: 'on' },
      { entity_id: 'cover.office', area_id: 'office', state: 'open' },
    ] as any,
  });

async function paths(config: Record<string, unknown>): Promise<string[]> {
  Registry.resetForTesting();
  const strategy = customElements.get('ll-strategy-dashboard-oriel') as any;
  const dashboard = await strategy.generate(config, hass());
  return (dashboard.views ?? []).map((v: any) => v.path);
}

describe('summary views decoupled from their tiles', () => {
  it('omits the lights view while its tile is on? no — the tile needs it', async () => {
    const p = await paths({ show_light_view: false });
    expect(p).toContain('lights');
  });

  it('keeps the lights view when the tile is off but the view is asked for', async () => {
    const p = await paths({ show_light_summary: false, show_light_view: true });
    expect(p).toContain('lights');
  });

  it('lets a view go away by default when its tile is off', async () => {
    const p = await paths({ show_light_summary: false });
    expect(p).not.toContain('lights');
  });

  it('applies to covers, security and climate too', async () => {
    const p = await paths({
      show_covers_summary: false,
      show_covers_view: true,
      show_security_summary: false,
      show_security_view: true,
      show_climate_view: true,
    });
    expect(p).toContain('covers');
    expect(p).toContain('security');
    expect(p).toContain('climate');
  });
});
