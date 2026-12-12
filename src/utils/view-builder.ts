// Assembly of the home overview view, plus the opt-in flag that lets
// a sections view pack tightly.
//
// Dense packing needs two halves working together: the view-level
// flag below (HA then backfills holes in the grid out of order) and
// per-section row spans, which packSections() stamps when the flag
// is on so short sections have somewhere to slot in. With the flag
// off this module contributes nothing and the layout stays classic.

import type { LovelaceViewConfig, LovelaceBadgeConfig, LovelaceSectionConfig, LovelaceCardConfig } from '../types/lovelace';
import { localize } from './localize';
import { packSections } from './section-packing';

/** The slice of dashboard config that governs dense placement. */
type DenseChoice = { dense_section_placement?: boolean };

const HOME_SLUG = 'home';
const HOME_ICON = 'mdi:home';
const HOME_COLUMN_CAP = 3;

/**
 * A spreadable fragment carrying the dense flag — present as
 * `{ dense_section_placement: true }` only on an explicit opt-in,
 * empty otherwise, so the key never appears in emitted JSON unless
 * the user asked for packed placement.
 */
export function densePlacement(choice?: DenseChoice): { dense_section_placement: true } | Record<string, never> {
  const optedIn = choice?.dense_section_placement === true;
  return optedIn ? { dense_section_placement: true as const } : {};
}

/** Badges slot of the overview header, filled only when badges exist. */
function badgeSlotFor(badges: LovelaceBadgeConfig[]): Pick<LovelaceViewConfig, 'badges' | 'header'> {
  const haveBadges = badges.length > 0;
  return {
    badges: haveBadges ? badges : undefined,
    header: haveBadges ? { layout: 'center', badges_position: 'bottom', badges_wrap: 'wrap' } : undefined,
  };
}

/** The home view: capped sections grid, optional person badges on top. */
export function createOverviewView(
  sections: LovelaceSectionConfig[],
  personBadges: LovelaceBadgeConfig[],
  config?: DenseChoice,
  footer?: { card: LovelaceCardConfig }
): LovelaceViewConfig {
  const slot = badgeSlotFor(personBadges);
  return {
    title: localize('views.overview'),
    path: HOME_SLUG,
    icon: HOME_ICON,
    type: 'sections',
    max_columns: HOME_COLUMN_CAP,
    ...densePlacement(config),
    badges: slot.badges,
    header: slot.header,
    sections: packSections(config, sections, 'overview'),
    ...(footer ? { footer } : {}),
  };
}
