// Lights view: one reactive group card for the lights that are on and one
// for the lights that are off.
//
// Home Assistant's sections layout renders each section as a full-width
// column, so giving the two states their own sections puts them side by
// side when there is room and wraps them one below the other on narrow
// screens. Two cards sharing a single section would instead squeeze the
// wide group tiles into a width-capped column.
//
// The grouping itself happens inside `custom:oriel-lights-group-card`; this
// strategy forwards the dashboard options that shape it (floor grouping,
// nested groups, sort order, density) and, when Bubble Card drawers are in
// use, the pop-ups those drawers navigate to.

import type { HomeAssistant } from '../types/homeassistant';
import { densePlacement } from '../utils/view-builder';
import { packSections } from '../utils/section-packing';
import type { LovelaceViewConfig, LovelaceSectionConfig } from '../types/lovelace';
import type { OrielConfig } from '../types/strategy';
import { Registry } from '../Registry';
import { resolveDensity } from '../utils/density';
import { buildBubblePopupSection, isBubbleCardInstalled } from '../utils/bubble-integration';

interface LightsViewStrategyParams {
  entities?: string[];
  /** Dashboard options. The dashboard entrypoint passes them as `config`. */
  config?: OrielConfig;
  /** Same options, under the name the overview-style strategies use. */
  dashboardConfig?: OrielConfig;
}

class OrielViewLights extends HTMLElement {
  static async generate(
    config: LightsViewStrategyParams,
    hass: HomeAssistant,
  ): Promise<LovelaceViewConfig> {
    const dashboard: OrielConfig = config.dashboardConfig || config.config || {};
    // The dashboard strategy already initialized the snapshot; this binds a
    // reader to it rather than reaching for the class at each call site.
    const registry = Registry.reader();
    const density = resolveDensity(dashboard);
    const bubbleDrawers =
      dashboard.use_bubble_drawers === true && isBubbleCardInstalled();

    const groupCard = (groupType: 'on' | 'off') => ({
      type: 'custom:oriel-lights-group-card',
      entities: config.entities,
      config: config.config,
      group_type: groupType,
      group_by_floors: dashboard.group_lights_by_floors === true,
      nested_groups: dashboard.nested_light_groups === true,
      // Nested groups start expanded so their members are visible straight
      // away; tapping the group tile opens more-info, so an expand-only
      // affordance would not be discoverable. Opt out with `false`.
      default_expanded: dashboard.light_groups_default_expanded !== false,
      sort_by: dashboard.lights_sort_by === 'name' ? 'name' : 'last_changed',
      ...(density ? { density } : {}),
      ...(bubbleDrawers ? { bubble_drawers: true } : {}),
    });

    const sections: LovelaceSectionConfig[] = [
      { type: 'grid', cards: [groupCard('on')] },
      { type: 'grid', cards: [groupCard('off')] },
    ];

    // Bubble Card pop-ups are scoped to the view they are rendered on, so
    // the pop-ups for this view's lights must be co-located here for the
    // card's rewired taps to resolve.
    if (bubbleDrawers) {
      const popups = buildBubblePopupSection(
        registry.getVisibleEntityIdsForDomain('light'),
        hass,
      );
      if (popups) sections.push(popups);
    }

    return {
      type: 'sections',
      ...densePlacement(dashboard),
      sections: packSections(dashboard, sections, 'lights'),
    };
  }
}

customElements.define('ll-strategy-view-oriel-lights', OrielViewLights);
