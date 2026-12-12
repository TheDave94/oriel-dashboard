// ====================================================================
// Tests — configurable overview clock size (upstream 520/574)
// ====================================================================
// The clock card was emitted with `clock_size: 'small'` hardcoded. On a wall
// panel that is the one element people read from across the room, and both
// upstream issues ask for the same thing: let it be bigger.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';
import { createOverviewSection } from '../../src/sections/OverviewSection';
import type { OrielConfig, OverviewSectionParams } from '../../src/types/strategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const hass = () => makeHass({ areas: [{ area_id: 'office', name: 'Office' }] });

function clockCard(config: OrielConfig): any {
  const h = hass();
  Registry.initialize(h, config);
  const section = createOverviewSection({
    hass: h,
    config,
    registry: Registry.reader(),
  } as unknown as OverviewSectionParams);
  const cards = ((section as any)?.cards ?? []) as any[];
  return cards.find((c) => c.type === 'clock');
}

describe('clock_size', () => {
  it('stays small by default', () => {
    expect(clockCard({} as OrielConfig)?.clock_size).toBe('small');
  });

  it('honours medium and large', () => {
    expect(clockCard({ clock_size: 'medium' } as OrielConfig)?.clock_size).toBe('medium');
    expect(clockCard({ clock_size: 'large' } as OrielConfig)?.clock_size).toBe('large');
  });

  it('falls back to small for a value HA would not accept', () => {
    expect(clockCard({ clock_size: 'huge' as any } as OrielConfig)?.clock_size).toBe('small');
  });

  it('is not emitted at all when the clock is switched off', () => {
    expect(clockCard({ show_clock_card: false } as OrielConfig)).toBeUndefined();
  });
});
