// ============================================================================
// Tests — batch open/stop/close on room cover section headings
// ============================================================================
// Upstream 413 and 420: the covers *view* has batch buttons on its group
// headings, but a room that shows its blinds as plain tiles had no way to move
// them together. The room view now puts open / stop / close on the covers,
// curtains and windows headings.
//
// Stop is the action the upstream PR added and the existing covers view never
// had; and a single cover gets no batch buttons at all, because acting on one
// blind is what the tile already does.
// ============================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

import '../../src/views/RoomViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

function cover(entity_id: string, device_class: string) {
  return {
    entity_id,
    area_id: 'area_test',
    state: 'closed',
    attributes: { device_class },
  };
}

async function roomView(entities: Array<Record<string, unknown>>): Promise<any> {
  const hass = makeHass({
    areas: [{ area_id: 'area_test', name: 'Test Area' }],
    entities: entities as any,
  });
  const area = (hass.areas as Record<string, any>)['area_test'];
  const strategy = customElements.get('ll-strategy-view-oriel-room') as any;
  return strategy.generate({ area, groups_options: {}, dashboardConfig: {} }, hass);
}

/** The heading card of the section holding `entityId`. */
function headingFor(view: any, entityId: string): any {
  for (const section of view?.sections ?? []) {
    const cards = section?.cards ?? [];
    const holds = (list: any[]): boolean =>
      list.some((c: any) => c?.entity === entityId || holds(c?.cards ?? []));
    if (holds(cards)) return cards.find((c: any) => c?.type === 'heading');
  }
  return undefined;
}

const actions = (heading: any): string[] =>
  (heading?.badges ?? []).map((b: any) => b?.tap_action?.perform_action);

describe('room cover batch buttons', () => {
  it('offers open, stop and close on a shutter heading', async () => {
    const view = await roomView([
      cover('cover.left', 'shutter'),
      cover('cover.right', 'shutter'),
    ]);
    const heading = headingFor(view, 'cover.left');
    expect(actions(heading)).toEqual([
      'cover.open_cover',
      'cover.stop_cover',
      'cover.close_cover',
    ]);
  });

  it('targets every cover in that section, not the whole house', async () => {
    const view = await roomView([
      cover('cover.left', 'shutter'),
      cover('cover.right', 'shutter'),
    ]);
    const heading = headingFor(view, 'cover.left');
    expect(heading.badges[0].tap_action.target.entity_id).toEqual([
      'cover.left',
      'cover.right',
    ]);
  });

  it('adds them to curtains and windows too', async () => {
    const view = await roomView([
      cover('cover.drape', 'curtain'),
      cover('cover.drape2', 'curtain'),
      cover('cover.pane', 'window'),
      cover('cover.pane2', 'window'),
    ]);
    expect(actions(headingFor(view, 'cover.drape'))).toContain('cover.stop_cover');
    expect(actions(headingFor(view, 'cover.pane'))).toContain('cover.stop_cover');
  });

  it('leaves a single cover without batch buttons', async () => {
    const view = await roomView([cover('cover.only', 'shutter')]);
    const heading = headingFor(view, 'cover.only');
    expect(heading).toBeDefined();
    expect(heading.badges).toBeUndefined();
  });
});
