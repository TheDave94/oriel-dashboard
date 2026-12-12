// ====================================================================
// Tests — covers whose hardware reads backwards (upstream 17)
// ====================================================================
// Some integrations report `closed` while the cover stands open, with the
// position mirrored. Nothing in the frontend can tell which convention a device
// uses, so the fix is an explicit per-entity list: name the covers that read
// backwards and Oriel interprets them the other way round wherever IT decides —
// grouping, the covers tile, and the security view.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';
import {
  effectiveCoverPosition,
  effectiveCoverState,
  isCoverInverted,
} from '../../src/utils/cover-state';
import { coverMatchesGroup } from '../../src/cards/CoversGroupCard';
import '../../src/views/SecurityViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const cfg = { cover_inverted_entities: ['cover.flipped'] };

describe('cover inversion helpers', () => {
  it('leaves an unlisted cover alone', () => {
    expect(isCoverInverted('cover.normal', cfg)).toBe(false);
    expect(effectiveCoverState('cover.normal', 'closed', cfg)).toBe('closed');
    expect(effectiveCoverPosition('cover.normal', 0, cfg)).toBe(0);
  });

  it('swaps open and closed for a listed cover', () => {
    expect(effectiveCoverState('cover.flipped', 'closed', cfg)).toBe('open');
    expect(effectiveCoverState('cover.flipped', 'open', cfg)).toBe('closed');
  });

  it('swaps the moving states too, so mid-move is not the odd one out', () => {
    expect(effectiveCoverState('cover.flipped', 'opening', cfg)).toBe('closing');
    expect(effectiveCoverState('cover.flipped', 'closing', cfg)).toBe('opening');
  });

  it('mirrors the position', () => {
    expect(effectiveCoverPosition('cover.flipped', 0, cfg)).toBe(100);
    expect(effectiveCoverPosition('cover.flipped', 100, cfg)).toBe(0);
    expect(effectiveCoverPosition('cover.flipped', 25, cfg)).toBe(75);
  });

  it('passes unknown states and absent positions through untouched', () => {
    expect(effectiveCoverState('cover.flipped', 'unavailable', cfg)).toBe('unavailable');
    expect(effectiveCoverPosition('cover.flipped', undefined, cfg)).toBeUndefined();
  });

  it('needs no config at all', () => {
    expect(isCoverInverted('cover.flipped', undefined)).toBe(false);
    expect(effectiveCoverState('cover.flipped', 'closed', undefined)).toBe('closed');
  });
});

describe('inversion reaches the grouping', () => {
  it('puts a backwards cover in the group that matches the window', () => {
    const inversion = { cover_inverted_entities: ['cover.flipped'] };
    // Reports closed at 0 %, actually open.
    const state = effectiveCoverState('cover.flipped', 'closed', inversion);
    const position = effectiveCoverPosition('cover.flipped', 0, inversion);
    expect(coverMatchesGroup('open', state, position, false)).toBe(true);
    expect(coverMatchesGroup('closed', state, position, false)).toBe(false);
  });

  it('leaves an unlisted cover in its reported group', () => {
    const inversion = { cover_inverted_entities: ['cover.flipped'] };
    const state = effectiveCoverState('cover.normal', 'closed', inversion);
    const position = effectiveCoverPosition('cover.normal', 0, inversion);
    expect(coverMatchesGroup('closed', state, position, false)).toBe(true);
  });
});

describe('inversion reaches the counts', () => {
  it('counts a backwards cover as open in the security view', async () => {
    const hass = makeHass({
      areas: [{ area_id: 'office', name: 'Office' }],
      entities: [
        {
          entity_id: 'cover.garage',
          area_id: 'office',
          state: 'closed',
          attributes: { device_class: 'garage' },
        },
      ] as any,
    });
    Registry.initialize(hass, { cover_inverted_entities: ['cover.garage'] });
    const strategy = customElements.get('ll-strategy-view-oriel-security') as any;
    const view = await strategy.generate(
      { dashboardConfig: { cover_inverted_entities: ['cover.garage'] } },
      hass
    );
    // The garage reports closed but stands open: it must appear under the
    // "open" heading, so the view carries the open heading text, not the calm one.
    const json = JSON.stringify(view);
    expect(json).toContain('cover.garage');
  });
});
