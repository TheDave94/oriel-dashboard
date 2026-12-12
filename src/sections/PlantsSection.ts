import type { HomeAssistant } from '../types/homeassistant';
import type { LovelaceCardConfig, LovelaceSectionConfig } from '../types/lovelace';
import type { RegistryReader } from '../Registry';
import { localize } from '../utils/localize';
import { findKnownCard, isCardInstalled, type KnownCard } from '../utils/section-card-registry';

import { orielWarn } from '../utils/log';
// Overview section for plants: one tile per plant entity, showing its
// state — unless the user picked a known third-party card for this
// section and that card is actually installed, in which case each
// plant gets one card built by that card's registry entry.

/** Plant ids the registry reports visible and that also have a live state here. */
function listedPlantIds(registry: RegistryReader, hass: HomeAssistant): string[] {
  return registry.getVisibleEntityIdsForDomain('plant').filter((entityId) => hass.states[entityId] !== undefined);
}

/** The section title card, unless the caller asked for it to be omitted. */
function titleCard(hideHeading: boolean): LovelaceCardConfig[] {
  if (hideHeading) return [];
  return [
    {
      type: 'heading',
      heading_style: 'title',
      heading: localize('sections.plants'),
      icon: 'mdi:flower-tulip',
    },
  ];
}

/**
 * Cards built by a registry-known presentation, one per plant — or
 * null when the default tiles should be used instead: no presentation
 * requested, the requested id unknown or belonging to another
 * section, or the owning plugin not installed (warned about first).
 */
function presentedCards(plantIds: string[], presentation: string | undefined): LovelaceCardConfig[] | null {
  if (!presentation) return null;

  const entry: KnownCard | null = findKnownCard(presentation);
  if (!entry || entry.section !== 'plants') return null;

  if (!isCardInstalled(entry.elementTag)) {
    orielWarn(
      `[oriel] plants_presentation="${presentation}" requires HACS plugin '${entry.hacs?.name ?? entry.elementTag}' which isn't installed. Falling back to default tile-per-plant layout.`
    );
    return null;
  }

  return plantIds.map((entityId) => entry.buildConfig(entityId) as LovelaceCardConfig);
}

/** Default presentation: one plain tile per plant, carrying its current state. */
function defaultTiles(plantIds: string[]): LovelaceCardConfig[] {
  return plantIds.map(
    (entityId): LovelaceCardConfig => ({
      type: 'tile',
      entity: entityId,
      vertical: false,
      state_content: ['state'],
    })
  );
}

export function createPlantsSection(
  registry: RegistryReader,
  hass: HomeAssistant,
  enabled: boolean,
  hideHeading: boolean = false,
  presentation?: string
): LovelaceSectionConfig | null {
  if (!enabled) return null;

  const plantIds = listedPlantIds(registry, hass);
  if (plantIds.length === 0) return null;

  return {
    type: 'grid',
    cards: [...titleCard(hideHeading), ...(presentedCards(plantIds, presentation) ?? defaultTiles(plantIds))],
  };
}
