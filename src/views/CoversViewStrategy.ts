// Covers view: one reactive group card per cover state, with awnings and
// windows split into their own groups.
//
// Awnings and windows are covers whose open/closed state means something
// different from shading — a window opens to vent a room, not to let light
// in — so they carry their own headings and whole-group batch actions
// instead of sharing the blind/shade/curtain cards. Each state (open,
// partly open when the dashboard asks to show it, closed) is rendered as a
// `custom:oriel-covers-group-card` in its own full-width section.

import type { HomeAssistant } from '../types/homeassistant';
import { densePlacement } from '../utils/view-builder';
import { packSections } from '../utils/section-packing';
import type { LovelaceViewConfig, LovelaceSectionConfig, LovelaceCardConfig } from '../types/lovelace';
import type { OrielConfig } from '../types/strategy';
import { Registry } from '../Registry';
import { localize } from '../utils/localize';
import { resolveDensity } from '../utils/density';
import { buildBubblePopupSection, isBubbleCardInstalled } from '../utils/bubble-integration';

interface CoversViewStrategyParams {
  entities?: string[];
  device_classes?: string[];
  config?: OrielConfig;
}

/** Every cover device class the dashboard groups when none are specified. */
const DEFAULT_DEVICE_CLASSES = ['awning', 'blind', 'curtain', 'shade', 'shutter', 'window'];

class OrielViewCovers extends HTMLElement {
  static async generate(
    config: CoversViewStrategyParams,
    hass: HomeAssistant,
  ): Promise<LovelaceViewConfig> {
    const dashboard: OrielConfig = config.config || {};
    // The dashboard strategy already initialized the snapshot; this binds a
    // reader to it rather than reaching for the class at each call site.
    const registry = Registry.reader();
    const showPartially = dashboard.show_partially_open_covers === true;
    const groupByFloors = dashboard.group_covers_by_floors === true;

    const classes = config.device_classes || DEFAULT_DEVICE_CLASSES;
    const mainClasses = classes.filter((dc) => dc !== 'awning' && dc !== 'window');
    const hasAwnings = classes.includes('awning');
    const hasWindows = classes.includes('window');

    const density = resolveDensity(dashboard);
    const bubbleDrawers =
      dashboard.use_bubble_drawers === true && isBubbleCardInstalled();

    // Fields every group card on this view shares.
    const shared = {
      entities: config.entities,
      config: config.config,
      ...(density ? { density } : {}),
      ...(bubbleDrawers ? { bubble_drawers: true } : {}),
      ...(config.config?.nested_cover_groups === true ? { nested_groups: true } : {}),
    };

    // The states each group renders, in display order. The partly-open card
    // exists only when the dashboard opts into showing that state.
    const states = showPartially ? ['open', 'partially_open', 'closed'] : ['open', 'closed'];

    const cards: LovelaceCardConfig[] = [];
    const pushGroup = (base: Record<string, unknown>, floors: boolean): void => {
      for (const groupType of states) {
        cards.push({
          type: 'custom:oriel-covers-group-card',
          ...base,
          group_type: groupType,
          // The partly-open card always reports the flag on; the open and
          // closed cards echo the dashboard setting.
          show_partially_open: groupType === 'partially_open' ? true : showPartially,
          ...(floors ? { group_by_floors: groupByFloors } : {}),
          // Passed to every group card, so grouping and the batch targets agree
          // with what the user sees on the window (upstream 17).
          ...(dashboard.cover_inverted_entities?.length
            ? { inverted_entities: dashboard.cover_inverted_entities }
            : {}),
        });
      }
    };

    // Blinds, curtains, shades and shutters — the shading covers.
    pushGroup({ ...shared, device_classes: mainClasses }, true);

    if (hasAwnings) {
      pushGroup(
        {
          ...shared,
          device_classes: ['awning'],
          heading_open: localize('covers.awnings_open'),
          heading_closed: localize('covers.awnings_closed'),
          heading_partial: localize('covers.awnings_partial'),
          batch_open_text: localize('covers.awnings_open_all'),
          batch_close_text: localize('covers.awnings_close_all'),
          icon_open: dashboard.awning_icon_open || 'mdi:storefront-outline',
          icon_closed: dashboard.awning_icon_closed || 'mdi:storefront',
          icon_partial: dashboard.awning_icon_partial || 'mdi:storefront-outline',
        },
        false,
      );
    }

    if (hasWindows) {
      pushGroup(
        {
          ...shared,
          device_classes: ['window'],
          heading_open: localize('covers.windows_open'),
          heading_closed: localize('covers.windows_closed'),
          heading_partial: localize('covers.windows_partial'),
          batch_open_text: localize('covers.windows_open_all'),
          batch_close_text: localize('covers.windows_close_all'),
        },
        false,
      );
    }

    // One group card per section, so each state gets a full-width column
    // rather than sharing a width-capped section with its neighbours.
    const sections: LovelaceSectionConfig[] = cards.map((card) => ({ type: 'grid', cards: [card] }));

    // Bubble Card pop-ups are scoped to the view they are rendered on, so
    // the pop-ups for this view's covers must be co-located here for the
    // cards' rewired taps to resolve.
    if (bubbleDrawers) {
      const popups = buildBubblePopupSection(
        registry.getVisibleEntityIdsForDomain('cover'),
        hass,
      );
      if (popups) sections.push(popups);
    }

    return {
      type: 'sections',
      ...densePlacement(dashboard),
      sections: packSections(dashboard, sections, 'covers'),
    };
  }
}

customElements.define('ll-strategy-view-oriel-covers', OrielViewCovers);
