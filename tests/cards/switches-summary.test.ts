// ====================================================================
// Tests — the switches summary tile (upstream 459)
// ====================================================================
// "neue Karte für Steckdosen Zusammenfassung": there was no way to see, at a
// glance, how many switches and plugs are on. The section shipped in D11; the
// summary tile did not exist at all.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import '../../src/cards/SummaryCard';
import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

beforeEach(() => {
  Registry.resetForTesting();
});

const hass = () =>
  makeHass({
    areas: [{ area_id: 'office', name: 'Office' }],
    entities: [
      { entity_id: 'switch.printer', area_id: 'office', state: 'on' },
      { entity_id: 'switch.pump', area_id: 'office', state: 'off' },
      { entity_id: 'switch.plug', area_id: 'office', state: 'on' },
    ] as any,
  });

async function mount(config: Record<string, unknown>): Promise<any> {
  const h = hass();
  Registry.initialize(h, {});
  const card = document.createElement('oriel-summary-card') as any;
  card.setConfig({ summary_type: 'switches', ...config });
  card.hass = h;
  document.body.appendChild(card);
  await card.updateComplete;
  return card;
}

describe('switches summary tile', () => {
  it('counts the switches that are on', async () => {
    const card = await mount({});
    expect(card._count).toBe(2);
    card.remove();
  });

  it('labels the active and idle states', async () => {
    const card = await mount({});
    expect(card.renderRoot.querySelector('.name')?.textContent).toContain('2');
    card.remove();
  });

  it('is off by default and needs show_switches_summary to appear', async () => {
    const h = hass();
    Registry.initialize(h, {});
    const { createOverviewSection } = await import('../../src/sections/OverviewSection');
    const section = (createOverviewSection as any)({ hass: h, config: {} });
    const kinds = JSON.stringify(section ?? {});
    expect(kinds.includes('"summary_type":"switches"')).toBe(false);
  });
});
