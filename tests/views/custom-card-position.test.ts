// ====================================================================
// Tests — custom card position inside a target section (upstream 514)
// ====================================================================
// A card aimed at a section always landed after that section's generated cards.
// "Before this section's content" is the common want — a note above the area
// cards, a shortcut above the covers — so `position: top` puts the card directly
// under the section's heading, without jumping over the heading itself.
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

/** Cards of the section whose heading is `heading`. */
function sectionCards(view: any, heading: string): any[] {
  for (const section of view?.sections ?? []) {
    const cards = section?.cards ?? [];
    if (cards.some((c: any) => c?.type === 'heading' && c?.heading === heading)) return cards;
  }
  return [];
}

const markdown = (content: string) => ({ type: 'markdown', content });

describe('custom card position', () => {
  it('appends by default, after the section it targets', async () => {
    const view = await overview({
      custom_cards: [{ target_section: 'areas', parsed_config: markdown('af-ter') }],
    });
    const cards = sectionCards(view, 'Areas');
    expect(cards.at(-1)?.content).toBe('af-ter');
  });

  it('places a top card first, under the section heading', async () => {
    const view = await overview({
      custom_cards: [
        { target_section: 'areas', position: 'top', parsed_config: markdown('be-fore') },
      ],
    });
    const cards = sectionCards(view, 'Areas');
    expect(cards[0]?.type).toBe('heading');
    expect(cards[1]?.content).toBe('be-fore');
  });

  it('keeps the order of several top cards', async () => {
    const view = await overview({
      custom_cards: [
        { target_section: 'areas', position: 'top', parsed_config: markdown('one') },
        { target_section: 'areas', position: 'top', parsed_config: markdown('two') },
      ],
    });
    const cards = sectionCards(view, 'Areas');
    expect(cards.findIndex((c) => c.content === 'one')).toBeLessThan(
      cards.findIndex((c) => c.content === 'two')
    );
  });
});
