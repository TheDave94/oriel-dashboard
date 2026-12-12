// ====================================================================
// A text bar at the top of every generated view (upstream 463)
// ====================================================================
// Separate from `notification_triggers`, which watches entities and raises a
// banner on the overview. This is the flat case: one line the user wants to see
// on every page — "Guests this weekend", "Heating off for the summer" — with an
// optional visibility rule so it can be seasonal.

import type { HomeAssistant } from '../types/homeassistant';
import type { LovelaceCardConfig, LovelaceViewConfig } from '../types/lovelace';
import type { OrielConfig } from '../types/strategy';
import { evaluateVisibility } from './visibility';

/** The banner card, or null when the bar is off, empty, or hidden right now. */
export function headerBannerCard(
  config: OrielConfig,
  hass: HomeAssistant
): LovelaceCardConfig | null {
  const banner = config.header_banner;
  const text = typeof banner?.text === 'string' ? banner.text.trim() : '';
  if (!text) return null;
  if (!evaluateVisibility(banner?.visibility, hass)) return null;
  return { type: 'markdown', content: text } as LovelaceCardConfig;
}

/**
 * Put the banner card at the top of every view.
 *
 * Views are sections-based in the generated set, but a custom or referenced
 * view may carry `cards` instead — both get the banner, because "every view"
 * is the point. A view with neither is left alone rather than given a shape.
 */
export function withHeaderBanner(
  views: LovelaceViewConfig[],
  config: OrielConfig,
  hass: HomeAssistant
): LovelaceViewConfig[] {
  const banner = headerBannerCard(config, hass);
  if (!banner) return views;
  return views.map((view) => {
    const out = { ...view } as LovelaceViewConfig & {
      sections?: Array<{ type: string; cards?: LovelaceCardConfig[] }>;
      cards?: LovelaceCardConfig[];
    };
    if (Array.isArray(out.sections)) {
      out.sections = [{ type: 'grid', cards: [banner] }, ...out.sections];
      return out;
    }
    if (Array.isArray(out.cards)) {
      out.cards = [banner, ...out.cards];
      return out;
    }
    return view;
  });
}
