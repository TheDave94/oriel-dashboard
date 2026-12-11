// ====================================================================
// Tests — generated-tile overrides (#218)
// ====================================================================
// Two behaviours: the cover tile's secondary line (state + position by
// default, configurable) and tap-action overrides applied to tiles the
// strategy generated, resolved entity > area > domain > global.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';
import { applyTileActions, coverStateContent } from '../../src/utils/tile-actions';

import '../../src/views/RoomViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

describe('coverStateContent (#218)', () => {
  it('defaults to state + position', () => {
    expect(coverStateContent({})).toEqual(['state', 'current_position']);
  });

  it('honours a configured line', () => {
    expect(coverStateContent({ cover_state_content: ['current_position', 'last_changed'] })).toEqual([
      'current_position',
      'last_changed',
    ]);
  });

  it('drops unknown and duplicate entries', () => {
    expect(
      coverStateContent({
        cover_state_content: ['state', 'bogus' as any, 'state', 'current_position'],
      })
    ).toEqual(['state', 'current_position']);
  });

  it('falls back to the default when nothing valid is configured', () => {
    expect(coverStateContent({ cover_state_content: ['bogus' as any, ''] })).toEqual([
      'state',
      'current_position',
    ]);
  });
});

function sectionsWith(cards: any[]): any[] {
  return [{ type: 'grid', cards }];
}

describe('applyTileActions precedence (#218)', () => {
  const config = {
    tile_actions: {
      global: { action: 'more-info' },
      by_domain: { cover: { action: 'toggle' } },
      by_area: { living: { action: 'navigate', navigation_path: '/heating' } },
      by_entity: { 'cover.blind': { action: 'perform-action', perform_action: 'cover.stop_cover' } },
    },
  };

  it('resolves entity over area over domain over global', () => {
    const sections = sectionsWith([
      { type: 'tile', entity: 'cover.blind' },
      { type: 'tile', entity: 'cover.shade' },
      { type: 'tile', entity: 'light.desk' },
    ]);
    applyTileActions(sections as any, config as any, 'living');
    const [blind, shade, desk] = (sections[0] as any).cards;
    expect(blind.tap_action.action).toBe('perform-action');
    expect(shade.tap_action.action).toBe('navigate');
    expect(desk.tap_action.action).toBe('navigate');
  });

  it('falls back to domain then global when no area is given', () => {
    const sections = sectionsWith([
      { type: 'tile', entity: 'cover.shade' },
      { type: 'tile', entity: 'light.desk' },
    ]);
    applyTileActions(sections as any, config as any);
    const [shade, desk] = (sections[0] as any).cards;
    expect(shade.tap_action.action).toBe('toggle');
    expect(desk.tap_action.action).toBe('more-info');
  });

  it('reaches tiles nested in stacks and leaves other card types alone', () => {
    const sections = sectionsWith([
      {
        type: 'horizontal-stack',
        cards: [{ type: 'tile', entity: 'light.desk' }],
      },
      { type: 'heading', heading: 'x' },
      { type: 'custom:oriel-summary-card', summary_type: 'lights' },
    ]);
    applyTileActions(sections as any, config as any);
    const [stack, heading, summary] = (sections[0] as any).cards;
    expect(stack.cards[0].tap_action.action).toBe('more-info');
    expect(heading.tap_action).toBeUndefined();
    expect(summary.tap_action).toBeUndefined();
  });

  it('is a no-op without tile_actions', () => {
    const sections = sectionsWith([{ type: 'tile', entity: 'light.desk' }]);
    applyTileActions(sections as any, {} as any);
    expect((sections[0] as any).cards[0].tap_action).toBeUndefined();
  });
});

describe('room view integration (#218)', () => {
  async function room(config: Record<string, unknown>): Promise<any> {
    const hass = makeHass({
      areas: [{ area_id: 'living', name: 'Living' }],
      entities: [
        { entity_id: 'cover.blind', area_id: 'living', state: 'open' },
        { entity_id: 'light.desk', area_id: 'living', state: 'on' },
      ],
    });
    const strategy = customElements.get('ll-strategy-view-oriel-room') as any;
    return strategy.generate({ area: hass.areas['living'], dashboardConfig: config }, hass);
  }

  const tiles = (view: any): any[] =>
    (view.sections as any[])
      .flatMap((s) => s.cards ?? [])
      .filter((c: any) => c.type === 'tile');

  it('renders cover state + position by default', async () => {
    const cover = tiles(await room({})).find((c) => c.entity === 'cover.blind');
    expect(cover.state_content).toEqual(['state', 'current_position']);
  });

  it('honours cover_state_content', async () => {
    const cover = tiles(await room({ cover_state_content: ['current_position', 'last_changed'] })).find(
      (c) => c.entity === 'cover.blind'
    );
    expect(cover.state_content).toEqual(['current_position', 'last_changed']);
  });

  it('applies the configured tap action to generated tiles', async () => {
    // Cover entities render as tiles; lights render through the lights
    // group card, so a cover is the tile to address here.
    const view = await room({
      tile_actions: { by_entity: { 'cover.blind': { action: 'none' } } },
    });
    const cover = tiles(view).find((c) => c.entity === 'cover.blind');
    expect(cover.tap_action).toEqual({ action: 'none' });
  });

  it('applies an area-wide action to that room only', async () => {
    const view = await room({
      tile_actions: { by_area: { living: { action: 'navigate', navigation_path: '/x' } } },
    });
    const cover = tiles(view).find((c) => c.entity === 'cover.blind');
    expect(cover.tap_action).toEqual({ action: 'navigate', navigation_path: '/x' });
  });
});
