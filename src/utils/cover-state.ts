// ====================================================================
// Covers whose hardware reports the opposite of what it means
// ====================================================================
// Upstream 17: some covers report `closed` while standing open (and the
// position mirrored with it). Home Assistant passes the integration's word
// through, so nothing in the frontend can tell which convention a device uses —
// only the person looking at the window can.
//
// The fix is therefore an explicit, per-entity opt-in: name the covers that read
// backwards, and Oriel interprets their state and position the other way round
// wherever IT is the one deciding (grouping, counts, security). It does not and
// cannot rewrite HA's own tile text, which renders the raw state.

import type { OrielConfig } from '../types/strategy';

/** The config slice this module needs — kept narrow so callers can pass a card config too. */
export interface CoverInversionConfig {
  cover_inverted_entities?: string[];
}

/** Whether this cover is one of the configured inversions. */
export function isCoverInverted(entityId: string, config: CoverInversionConfig | undefined): boolean {
  const list = config?.cover_inverted_entities;
  return Array.isArray(list) && list.includes(entityId);
}

/**
 * The cover's state as the user sees it. `open`/`closed` swap, and so do
 * `opening`/`closing` — a cover that reports "closing" while opening is the same
 * defect seen mid-move.
 */
export function effectiveCoverState(
  entityId: string,
  state: string | undefined,
  config: CoverInversionConfig | undefined
): string | undefined {
  if (!state || !isCoverInverted(entityId, config)) return state;
  switch (state) {
    case 'open':
      return 'closed';
    case 'closed':
      return 'open';
    case 'opening':
      return 'closing';
    case 'closing':
      return 'opening';
    default:
      return state;
  }
}

/** The cover's position as the user sees it: 100 − p, so 0 means closed. */
export function effectiveCoverPosition(
  entityId: string,
  position: number | undefined,
  config: CoverInversionConfig | undefined
): number | undefined {
  if (typeof position !== 'number' || !isCoverInverted(entityId, config)) return position;
  return 100 - position;
}

/** The strategy config as this module's narrow shape. */
export const coverInversionOf = (config: OrielConfig | undefined): CoverInversionConfig => ({
  cover_inverted_entities: config?.cover_inverted_entities,
});
