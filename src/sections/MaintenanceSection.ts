import type { HomeAssistant } from '../types/homeassistant';
import type { LovelaceCardConfig, LovelaceSectionConfig } from '../types/lovelace';
import { Registry } from '../Registry';
import { localize } from '../utils/localize';

// Overview section for pending updates: one orange tile per update.*
// entity whose state says an update is waiting ('on'). The update
// ids come from the registry's category-inclusive update listing, so
// firmware updates filed as config/diagnostic entities still appear.
// Nothing pending means no section.

/**
 * Ids of update entities with an update waiting. An update entity is
 * in state 'on' exactly while an update is available for it; that is
 * the only state this section tiles.
 */
function pendingUpdateIds(hass: HomeAssistant): string[] {
  return Registry.getUpdateEntityIds().filter((entityId) => hass.states[entityId]?.state === 'on');
}

/** The section title card, unless the caller asked for it to be omitted. */
function titleCard(hideHeading: boolean): LovelaceCardConfig[] {
  if (hideHeading) return [];
  return [
    {
      type: 'heading',
      heading_style: 'title',
      heading: localize('sections.maintenance'),
      icon: 'mdi:update',
    },
  ];
}

export function createMaintenanceSection(
  hass: HomeAssistant,
  enabled: boolean,
  hideHeading: boolean = false
): LovelaceSectionConfig | null {
  if (!enabled) return null;

  const pending = pendingUpdateIds(hass);
  if (pending.length === 0) return null;

  return {
    type: 'grid',
    cards: [
      ...titleCard(hideHeading),
      ...pending.map(
        (entityId): LovelaceCardConfig => ({
          type: 'tile',
          entity: entityId,
          vertical: false,
          state_content: ['state', 'installed_version'],
          color: 'orange',
        })
      ),
    ],
  };
}
