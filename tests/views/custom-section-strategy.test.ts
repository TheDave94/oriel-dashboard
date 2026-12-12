// ====================================================================
// Tests — a custom section may be a native section strategy (upstream 543)
// ====================================================================
// `custom_sections` accepted a card list or a full section object with `cards`.
// A native section strategy carries neither — it builds its own cards — so it
// was silently dropped, with no error to explain the missing section.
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

const strategySection = {
  key: 'strategy-block',
  parsed_config: {
    strategy: { type: 'custom:my-section-strategy', filter: { area: 'office' } },
  },
};

/** Every section of the generated view, flattened for substring checks. */
const allSections = (view: any): string => JSON.stringify(view?.sections ?? []);

describe('custom sections: native section strategies', () => {
  it('passes a strategy section through instead of dropping it', async () => {
    const view = await overview({ custom_sections: [strategySection] });
    expect(allSections(view)).toContain('custom:my-section-strategy');
  });

  it('keeps the strategy config untouched', async () => {
    const view = await overview({ custom_sections: [strategySection] });
    const found = (view.sections ?? []).find((s: any) => s?.strategy);
    expect(found.strategy).toEqual({ type: 'custom:my-section-strategy', filter: { area: 'office' } });
  });

  it('still drops a section object with neither cards nor a strategy', async () => {
    const view = await overview({
      custom_sections: [{ key: 'empty', parsed_config: { column_span: 2 } }],
    });
    expect(allSections(view)).not.toContain('column_span');
  });

  it('still builds a plain card list into a section', async () => {
    const view = await overview({
      custom_sections: [
        { key: 'plain', heading: 'Bits', parsed_config: [{ type: 'markdown', content: 'hello' }] },
      ],
    });
    expect(allSections(view)).toContain('hello');
  });
});
