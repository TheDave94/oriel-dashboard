import type { HomeAssistant } from '../types/homeassistant';
import type { LovelaceCardConfig, LovelaceSectionConfig } from '../types/lovelace';
import type { RegistryReader } from '../Registry';
import { localize } from '../utils/localize';
import { findKnownCard, isCardInstalled, type KnownCard } from '../utils/section-card-registry';

import { orielWarn } from '../utils/log';
// Overview section for floor-care robots: vacuum.* entities first,
// then lawn_mower.* ones. Each shown entity gets a tile with its
// state and last-changed time — or, when the user picked a known
// third-party card for this section and it is installed, one card
// from that card's registry entry per entity.

/** Ids of one robot domain that are registry-visible and have a live state here. */
function listedRobotIds(registry: RegistryReader, hass: HomeAssistant, domain: string): string[] {
  return registry.getVisibleEntityIdsForDomain(domain).filter((entityId) => hass.states[entityId] !== undefined);
}

/** The section title card, unless the caller asked for it to be omitted. */
function titleCard(hideHeading: boolean): LovelaceCardConfig[] {
  if (hideHeading) return [];
  return [
    {
      type: 'heading',
      heading_style: 'title',
      heading: localize('sections.vacuums'),
      icon: 'mdi:robot-vacuum',
    },
  ];
}

/**
 * Cards built by a registry-known presentation, one per robot — or
 * null when the default tiles should be used instead: no presentation
 * requested, the requested id unknown or belonging to another
 * section, or the owning plugin not installed (warned about first).
 */
function presentedCards(robotIds: string[], presentation: string | undefined): LovelaceCardConfig[] | null {
  if (!presentation) return null;

  const entry: KnownCard | null = findKnownCard(presentation);
  if (!entry || entry.section !== 'vacuums') return null;

  if (!isCardInstalled(entry.elementTag)) {
    orielWarn(
      `[oriel] vacuums_presentation="${presentation}" requires HACS plugin '${entry.hacs?.name ?? entry.elementTag}' which isn't installed. Falling back to default tile-per-vacuum layout.`
    );
    return null;
  }

  return robotIds.map((entityId) => entry.buildConfig(entityId) as LovelaceCardConfig);
}

/** Default presentation: one tile per robot, with state and last-changed lines. */
function defaultTiles(robotIds: string[]): LovelaceCardConfig[] {
  return robotIds.map(
    (entityId): LovelaceCardConfig => ({
      type: 'tile',
      entity: entityId,
      vertical: false,
      state_content: ['state', 'last_changed'],
    })
  );
}

export function createVacuumsSection(
  registry: RegistryReader,
  hass: HomeAssistant,
  enabled: boolean,
  hideHeading: boolean = false,
  presentation?: string
): LovelaceSectionConfig | null {
  if (!enabled) return null;

  const robotIds = [...listedRobotIds(registry, hass, 'vacuum'), ...listedRobotIds(registry, hass, 'lawn_mower')];
  if (robotIds.length === 0) return null;

  return {
    type: 'grid',
    cards: [...titleCard(hideHeading), ...(presentedCards(robotIds, presentation) ?? defaultTiles(robotIds))],
  };
}
