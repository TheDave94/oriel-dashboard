// Climate view: thermostats grouped by what they are doing right now.
//
// Each climate entity is bucketed by its reported HVAC action, falling back
// to its state when no action is reported: actively heating, actively
// cooling, idle, or off. A heat pump in its preheating or defrosting action
// is working, so those count as heating rather than idle. The entity set
// merges the registry-visible climates with state-only ones — thermostats
// defined in YAML (for example over MQTT) that never got a registry entry —
// so a thermostat is not missed just because it only exists in the state
// machine.

import type { HomeAssistant } from '../types/homeassistant';
import { densePlacement } from '../utils/view-builder';
import { packSections } from '../utils/section-packing';
import type { LovelaceViewConfig, LovelaceSectionConfig } from '../types/lovelace';
import type { OrielConfig } from '../types/strategy';
import { Registry } from '../Registry';
import { localize } from '../utils/localize';
import { applyAreaContextToSections, showAreaInSummaries } from '../utils/name-utils';
import {
  buildBubblePopupSection,
  isBubbleCardInstalled,
  withBubbleTapAction,
} from '../utils/bubble-integration';

interface ClimateViewStrategyParams {
  config?: OrielConfig;
}

type ClimateBucket = 'heating' | 'cooling' | 'idle' | 'off';

/** Display order, heading text key and icon for each activity bucket. */
const BUCKETS: { bucket: ClimateBucket; textKey: string; icon: string }[] = [
  { bucket: 'heating', textKey: 'climate.heating', icon: 'mdi:fire' },
  { bucket: 'cooling', textKey: 'climate.cooling', icon: 'mdi:snowflake' },
  { bucket: 'idle', textKey: 'climate.idle', icon: 'mdi:thermostat' },
  { bucket: 'off', textKey: 'climate.off', icon: 'mdi:power-off' },
];

/**
 * Which activity bucket a climate entity belongs to, from its current
 * state. A reported HVAC action wins; the coarse state (`heat`/`cool`) is
 * only consulted when no action is reported. Off, unavailable and unknown
 * always read as off, whatever action was last reported.
 */
function bucketFor(stateValue: string, hvacAction: string | undefined): ClimateBucket {
  if (stateValue === 'off' || stateValue === 'unavailable' || stateValue === 'unknown') {
    return 'off';
  }
  if (
    hvacAction === 'heating' ||
    hvacAction === 'preheating' ||
    hvacAction === 'defrosting' ||
    (!hvacAction && stateValue === 'heat')
  ) {
    return 'heating';
  }
  if (hvacAction === 'cooling' || (!hvacAction && stateValue === 'cool')) {
    return 'cooling';
  }
  return 'idle';
}

class OrielViewClimate extends HTMLElement {
  static async generate(
    config: ClimateViewStrategyParams,
    hass: HomeAssistant,
  ): Promise<LovelaceViewConfig> {
    const dashboard: OrielConfig = config.config || {};
    Registry.initialize(hass, dashboard);

    const bubbleDrawers =
      dashboard.use_bubble_drawers === true && isBubbleCardInstalled();

    const climateIds = [
      ...Registry.getVisibleEntityIdsForDomain('climate'),
      ...Registry.getStateOnlyEntityIdsForDomain('climate'),
    ].filter((id) => hass.states[id] !== undefined);

    const byBucket: Record<ClimateBucket, string[]> = {
      heating: [],
      cooling: [],
      idle: [],
      off: [],
    };
    for (const id of climateIds) {
      const state = hass.states[id];
      if (!state) continue;
      const hvacAction = state.attributes?.hvac_action as string | undefined;
      byBucket[bucketFor(state.state, hvacAction)].push(id);
    }

    const sections: LovelaceSectionConfig[] = [];
    for (const { bucket, textKey, icon } of BUCKETS) {
      const entities = byBucket[bucket];
      if (entities.length === 0) continue;
      sections.push({
        type: 'grid',
        cards: [
          {
            type: 'heading',
            heading: `${localize(textKey)} (${entities.length})`,
            heading_style: 'title',
            icon,
          },
          ...entities.map((entity) => {
            const tile = {
              type: 'tile',
              entity,
              vertical: false,
              features: [{ type: 'climate-hvac-modes' }],
              features_position: 'inline',
              state_content: ['hvac_action', 'current_temperature'],
            };
            return bubbleDrawers ? withBubbleTapAction(tile, entity) : tile;
          }),
        ],
      });
    }

    // Bubble Card pop-ups are scoped to the view they are rendered on, so
    // the pop-ups for this view's climates must be co-located here for the
    // rewired tile taps to resolve.
    if (bubbleDrawers) {
      const popups = buildBubblePopupSection(climateIds, hass);
      if (popups) sections.push(popups);
    }

    const finalSections = showAreaInSummaries(dashboard)
      ? applyAreaContextToSections(sections, hass)
      : sections;
    return {
      type: 'sections',
      ...densePlacement(dashboard),
      sections: packSections(dashboard, finalSections, 'climate'),
    };
  }
}

customElements.define('ll-strategy-view-oriel-climate', OrielViewClimate);
