// ====================================================================
// Tests — switches get their own room section (upstream 376/383/393)
// ====================================================================
// The largest theme in the community census: switches and outlets render as
// tiles inside the room's `misc` bucket, mixed with fans, valves and
// sirens. Users asked for a section of their own, as an opt-in.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';
import { setupLocalize, localize } from '../../src/utils/localize';

import '../../src/views/RoomViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const hass = () => {
  const h = makeHass({
    areas: [{ area_id: 'kitchen', name: 'Kitchen' }],
    entities: [
      { entity_id: 'switch.coffee', area_id: 'kitchen', state: 'off' },
      { entity_id: 'fan.ceiling', area_id: 'kitchen', state: 'on' },
    ],
  });
  setupLocalize(h);
  return h;
};

/** heading text -> entity ids in that section */
async function sectionsByHeading(config: Record<string, unknown>): Promise<Record<string, string[]>> {
  Registry.resetForTesting();
  const h = hass();
  const strategy = customElements.get('ll-strategy-view-oriel-room') as any;
  const view = await strategy.generate({ area: h.areas['kitchen'], dashboardConfig: config }, h);
  const out: Record<string, string[]> = {};
  for (const section of (view.sections as any[]) ?? []) {
    const cards = (section.cards ?? []) as any[];
    const heading = cards.find((c) => c.type === 'heading');
    if (!heading) continue;
    out[heading.heading] = cards.filter((c) => c.type === 'tile').map((c) => c.entity);
  }
  return out;
}

describe('switches room section', () => {
  it('is folded into misc by default', async () => {
    const byHeading = await sectionsByHeading({});
    const owners = Object.entries(byHeading).filter(([, ids]) => ids.includes('switch.coffee'));
    expect(owners).toHaveLength(1);
    expect(owners[0][0]).not.toBe(localize('room.switches'));
  });

  it('gets its own section when show_switches_in_rooms is on', async () => {
    const byHeading = await sectionsByHeading({ show_switches_in_rooms: true });
    const heading = localize('room.switches');
    expect(byHeading[heading], `sections were ${Object.keys(byHeading).join(', ')}`).toContain(
      'switch.coffee'
    );
  });

  it('moves the switch out of misc rather than duplicating it', async () => {
    const byHeading = await sectionsByHeading({ show_switches_in_rooms: true });
    const owners = Object.entries(byHeading).filter(([, ids]) => ids.includes('switch.coffee'));
    expect(owners).toHaveLength(1);
    expect(owners[0][0]).toBe(localize('room.switches'));
  });

  it('leaves everything else in misc', async () => {
    const byHeading = await sectionsByHeading({ show_switches_in_rooms: true });
    const misc = Object.entries(byHeading).find(([name]) => name === localize('room.misc'));
    expect(misc?.[1]).toContain('fan.ceiling');
  });
});
