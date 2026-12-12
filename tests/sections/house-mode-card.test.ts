// ====================================================================
// Tests — house-mode dropdown on the overview (upstream 414)
// ====================================================================
// `house_mode_entity` produced a header badge: it showed the current mode and
// could not change it. The request was the selector itself — an input_select
// dropdown on the dashboard.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

import '../../src/views/OverviewViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const MODE = 'input_select.house_mode';

async function overview(config: Record<string, unknown>, withMode = true): Promise<any> {
  const hass = makeHass({
    areas: [{ area_id: 'office', name: 'Office' }],
    entities: [
      { entity_id: 'light.office', area_id: 'office', state: 'on' },
      ...(withMode
        ? [{ entity_id: MODE, area_id: 'office', state: 'Home', attributes: { options: ['Home', 'Away'] } }]
        : []),
    ] as any,
  });
  Registry.initialize(hass, config as any);
  const strategy = customElements.get('ll-strategy-view-oriel-overview') as any;
  return strategy.generate({ dashboardConfig: config }, hass);
}

/** Cards of the first (top) section that hold the mode tile. */
function modeTile(view: any): any {
  for (const section of view?.sections ?? []) {
    for (const card of section?.cards ?? []) {
      if (card?.entity === MODE) return card;
    }
  }
  return undefined;
}

describe('house mode card', () => {
  it('is absent unless asked for', async () => {
    const view = await overview({ house_mode_entity: MODE });
    expect(modeTile(view)).toBeUndefined();
  });

  it('renders a tile with the select-options dropdown when asked for', async () => {
    const view = await overview({ house_mode_entity: MODE, show_house_mode_card: true });
    const tile = modeTile(view);
    expect(tile?.type).toBe('tile');
    expect(tile.features).toEqual([{ type: 'select-options', style: 'dropdown' }]);
  });

  it('renders nothing when the configured entity does not exist', async () => {
    const view = await overview(
      { house_mode_entity: 'input_select.missing', show_house_mode_card: true },
      false
    );
    expect(JSON.stringify(view.sections ?? [])).not.toContain('input_select.missing');
  });
});
