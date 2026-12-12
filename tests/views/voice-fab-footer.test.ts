// ====================================================================
// Tests — the voice FAB lives in the view's native footer (audit P1.6)
// ====================================================================
// `show_voice_fab` used to append a full-width grid row at the end of the
// sections, which is not pinned: it scrolled away like everything else. HA's
// sections view has a `footer` — one card that stays above the scrolling content
// — so the FAB belongs there.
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
    entities: [{ entity_id: 'light.office', area_id: 'office', state: 'on' }] as any,
  });
  Registry.initialize(hass, config as any);
  const strategy = customElements.get('ll-strategy-view-oriel-overview') as any;
  return strategy.generate({ dashboardConfig: config }, hass);
}

describe('voice FAB footer', () => {
  it('is a view footer, not a section', async () => {
    const view = await overview({ show_voice_fab: true });
    expect(view.footer?.card?.type).toBe('custom:oriel-voice-fab');
    expect(JSON.stringify(view.sections ?? [])).not.toContain('oriel-voice-fab');
  });

  it('is absent when the option is off', async () => {
    const view = await overview({});
    expect(view.footer).toBeUndefined();
  });

  it('does not disturb the sections when it is on', async () => {
    const off = await overview({});
    const on = await overview({ show_voice_fab: true });
    expect((on.sections ?? []).length).toBe((off.sections ?? []).length);
  });
});
