// ====================================================================
// Tests — per-section theme and background (audit P1.5)
// ====================================================================
// Sections came out as `{ type: 'grid', cards }` and nothing else, so a block
// that should stand out — an alert, the security summary — needed a custom card
// to do it. HA supports `theme` and `background` on a section itself.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

import '../../src/views/OverviewViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

async function overview(config: Record<string, unknown>): Promise<any> {
  const hass = makeHass({
    areas: [{ area_id: 'office', name: 'Office' }],
    entities: [
      { entity_id: 'weather.home', area_id: 'office', state: 'sunny' },
      { entity_id: 'light.office', area_id: 'office', state: 'on' },
    ] as any,
  });
  Registry.initialize(hass, config as any);
  const strategy = customElements.get('ll-strategy-view-oriel-overview') as any;
  return strategy.generate({ dashboardConfig: config }, hass);
}

const weather = (view: any): any =>
  (view.sections ?? []).find((s: any) => JSON.stringify(s).includes('weather.home'));

describe('section theme and background', () => {
  it('applies a theme to the named section only', async () => {
    const view = await overview({ section_theme: { weather: 'dark' } });
    expect(weather(view)?.theme).toBe('dark');
    const others = (view.sections ?? []).filter((s: any) => s !== weather(view));
    expect(others.every((s: any) => s.theme === undefined)).toBe(true);
  });

  it('applies a background string', async () => {
    const view = await overview({ section_background: { weather: 'linear-gradient(#300, #000)' } });
    expect(weather(view)?.background).toBe('linear-gradient(#300, #000)');
  });

  it('passes an image object through untouched', async () => {
    const image = { image: '/local/alert.png', size: 'cover' };
    const view = await overview({ section_background: { weather: image } });
    expect(weather(view)?.background).toEqual(image);
  });

  it('ignores keys that name no section', async () => {
    const view = await overview({ section_theme: { not_a_section: 'dark' } });
    expect(JSON.stringify(view.sections ?? [])).not.toContain('not_a_section');
  });

  it('leaves sections alone when nothing is configured', async () => {
    const view = await overview({});
    expect(weather(view)?.theme).toBeUndefined();
    expect(weather(view)?.background).toBeUndefined();
  });
});
