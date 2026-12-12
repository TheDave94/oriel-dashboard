// ====================================================================
// Tests — a custom view can sit after a named view (upstream 377)
// ====================================================================
// "Verschieben der Custom Views innerhalb der Räume": custom views always
// appended at the very end, so a view about the living room could not sit next
// to the living room. `after_view` names the view it follows.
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
    areas: [
      { area_id: 'living_room', name: 'Living room' },
      { area_id: 'kitchen', name: 'Kitchen' },
    ],
    entities: [{ entity_id: 'light.sofa', area_id: 'living_room', state: 'on' }] as any,
  });

async function paths(config: Record<string, unknown>): Promise<string[]> {
  Registry.resetForTesting();
  const strategy = customElements.get('ll-strategy-dashboard-oriel') as any;
  const dashboard = await strategy.generate(config, hass());
  return (dashboard.views ?? []).map((v: any) => v.path);
}

const custom = (path: string, extra: Record<string, unknown> = {}) => ({
  title: path,
  path,
  icon: 'mdi:star',
  parsed_config: { title: path, path, cards: [] },
  ...extra,
});

describe('custom view placement', () => {
  it('appends at the end when no anchor is given', async () => {
    const p = await paths({ custom_views: [custom('notes')] });
    expect(p.at(-1)).toBe('notes');
  });

  it('sits directly after the named view', async () => {
    const p = await paths({ custom_views: [custom('notes', { after_view: 'living_room' })] });
    const i = p.indexOf('living_room');
    expect(p[i + 1]).toBe('notes');
  });

  it('keeps several views aimed at one anchor in declared order', async () => {
    const p = await paths({
      custom_views: [
        custom('one', { after_view: 'kitchen' }),
        custom('two', { after_view: 'kitchen' }),
      ],
    });
    const i = p.indexOf('kitchen');
    expect([p[i + 1], p[i + 2]]).toEqual(['one', 'two']);
  });

  it('falls back to the end when the anchor does not exist', async () => {
    const p = await paths({ custom_views: [custom('notes', { after_view: 'nope' })] });
    expect(p.at(-1)).toBe('notes');
  });
});
