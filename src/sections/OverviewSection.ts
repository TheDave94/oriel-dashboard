// ====================================================================
// Overview Section Builder
// ====================================================================
// Builds the fixed core of the overview view: caller-supplied top
// cards, the Overview heading with the clock card and the optional
// alarm tile, the search affordance, the summary tiles (lights /
// covers / security / batteries / climate, laid out in rows of
// `summaries_columns`), any cards targeted at the summaries slot,
// the light-shortcuts glance row, and the favorites block (favorite
// tiles, per-area room-mode / zone-presence pins, and opaque
// `favorites_cards`).
//
// Returns null when nothing at all belongs in the section — every
// sub-block auto-hides independently, and a lone heading is never
// emitted. Headings listed in `hidden_section_headings` are skipped
// while their content still renders.
// ====================================================================

import type { HomeAssistant } from '../types/homeassistant';
import type {
  LovelaceCardConfig,
  LovelaceCondition,
  LovelaceSectionConfig,
} from '../types/lovelace';
import type {
  AreaOptions,
  CustomCard,
  FavoriteEntityEntry,
  OrielConfig,
  PresenceZoneEntry,
  SummaryType,
} from '../types/strategy';
import type { RegistryReader } from '../Registry';
import { localize } from '../utils/localize';
import {
  isBubbleActionable,
  isBubbleCardInstalled,
  withBubbleTapAction,
} from '../utils/bubble-integration';

export interface OverviewSectionParams {
  someSensorId: string | null;
  showSearchCard: boolean;
  config: OrielConfig;
  hass: HomeAssistant;
  /** What this builder may ask the registry (audit P2.12). */
  registry: RegistryReader;
  topCards?: LovelaceCardConfig[];
  summariesCards?: LovelaceCardConfig[];
}

/** The five summary tile kinds, in their default emit order. */
const DEFAULT_SUMMARY_ORDER: SummaryType[] = [
  'lights',
  'covers',
  'security',
  'batteries',
  'climate',
  'switches',
];

/** Binary-sensor device classes that feed the zone-presence card. */
const ZONE_PRESENCE_CLASSES = new Set(['occupancy', 'motion', 'presence']);

/**
 * Effective summary-tile order: kinds listed in `summaries_order`
 * first (unknown and duplicate entries ignored), then whatever is
 * left in default order. The order is a preference, never a
 * whitelist — unlisted enabled kinds always render.
 */
function effectiveSummaryOrder(config: OrielConfig): SummaryType[] {
  const enabled = new Set<SummaryType>(
    DEFAULT_SUMMARY_ORDER.filter((kind) => isSummaryEnabled(kind, config)),
  );
  const seen = new Set<SummaryType>();
  const ordered: SummaryType[] = [];
  for (const kind of config.summaries_order ?? []) {
    if (enabled.has(kind) && !seen.has(kind)) {
      seen.add(kind);
      ordered.push(kind);
    }
  }
  for (const kind of DEFAULT_SUMMARY_ORDER) {
    if (enabled.has(kind) && !seen.has(kind)) {
      seen.add(kind);
      ordered.push(kind);
    }
  }
  return ordered;
}

function isSummaryEnabled(kind: SummaryType, config: OrielConfig): boolean {
  switch (kind) {
    case 'lights':
      return config.show_light_summary !== false;
    case 'covers':
      return config.show_covers_summary !== false;
    case 'security':
      return config.show_security_summary !== false;
    case 'batteries':
      return config.show_battery_summary !== false;
    case 'climate':
      return config.show_climate_summary === true;
    case 'switches':
      return config.show_switches_summary === true;
  }
}

/**
 * One summary tile. Every tile carries the shared keys
 * (`areas_options`, `density`); security and batteries additionally
 * forward their own config keys. Keys stay present (undefined) when
 * the config does not set them — HA and the summary card read them
 * the same either way, and keeping the shape uniform matters to
 * callers that probe the emitted config.
 */
function buildSummaryTile(kind: SummaryType, config: OrielConfig): LovelaceCardConfig {
  const areasOptions = config.areas_options ?? {};
  const density = config.dashboard_density;
  switch (kind) {
    case 'lights':
    case 'covers':
    case 'climate':
    case 'switches':
      return {
        type: 'custom:oriel-summary-card',
        summary_type: kind,
        areas_options: areasOptions,
        density,
        // The covers tile must count what the covers view groups (upstream 17).
        ...(kind === 'covers' && config.cover_inverted_entities?.length
          ? { cover_inverted_entities: config.cover_inverted_entities }
          : {}),
      };
    case 'security':
      return {
        type: 'custom:oriel-summary-card',
        summary_type: kind,
        areas_options: areasOptions,
        security_extra_entities: config.security_extra_entities,
        density,
      };
    case 'batteries':
      return {
        type: 'custom:oriel-summary-card',
        summary_type: kind,
        areas_options: areasOptions,
        hide_mobile_app_batteries: config.hide_mobile_app_batteries,
        hide_battery_notes_entities: config.hide_battery_notes_entities,
        battery_critical_threshold: config.battery_critical_threshold,
        unavailable_batteries_bucket: config.unavailable_batteries_bucket,
        density,
      };
  }
}

/** True when the HACS search-card element is registered on the page. */
function isSearchCardInstalled(): boolean {
  try {
    return typeof customElements !== 'undefined' && !!customElements.get('search-card');
  } catch {
    return false;
  }
}

/**
 * The search affordance: the real `custom:search-card` when the
 * variant is the default custom one and the plugin is installed,
 * otherwise a native markdown tip pointing at HA's built-in quick
 * bar (so a missing plugin never leaves a dead card behind).
 */
function buildSearchCard(config: OrielConfig): LovelaceCardConfig {
  if (config.search_card_variant !== 'tip' && isSearchCardInstalled()) {
    return {
      type: 'custom:search-card',
      grid_options: { columns: 'full' },
    };
  }
  const title = localize('editor.search_card_tip_title') || 'Search everything';
  const body =
    localize('editor.search_card_tip_body') ||
    'Hit **Cmd+E** (Mac) or **Ctrl+E** (Win/Linux) anywhere in Home Assistant to open the quick bar — jump to entities, call services, reach settings. The fastest way around HA.';
  return {
    type: 'markdown',
    content: `### 🔍 ${title}\n\n${body}`,
    grid_options: { columns: 'full' },
  };
}

/**
 * Viewport bucket for the viewport-keyed `favorite_entities` map.
 * Phone below 640px, tablet below 1280px, wall from there up. With
 * no window to measure (non-browser embed), the widest bucket wins.
 */
function favoritesViewportBucket(): 'phone' | 'tablet' | 'wall' {
  const width = typeof window !== 'undefined' ? window.innerWidth : Number.POSITIVE_INFINITY;
  if (width < 640) return 'phone';
  if (width < 1280) return 'tablet';
  return 'wall';
}

/** The favorites list for this viewport: bucket list, else `default`. */
function resolveFavoriteEntries(config: OrielConfig): FavoriteEntityEntry[] {
  const fav = config.favorite_entities;
  if (Array.isArray(fav)) return fav;
  if (fav && typeof fav === 'object') {
    const bucket = fav[favoritesViewportBucket()];
    if (Array.isArray(bucket)) return bucket;
    if (Array.isArray(fav.default)) return fav.default;
  }
  return [];
}

/**
 * One favorite tile. Existence is judged on `hass.states` alone, so
 * an explicitly configured favorite still renders when the entity is
 * hidden from the registry views; the Bubble rewiring below is the
 * only step gated on the registry exclusion check (an excluded
 * entity has no pop-up, so rewiring it would leave a dead tap).
 */
function buildFavoriteTile(
  registry: RegistryReader,
  entry: FavoriteEntityEntry,
  config: OrielConfig,
  hass: HomeAssistant,
  bubbleEnabled: boolean,
): LovelaceCardConfig | null {
  const entityId = typeof entry === 'string' ? entry : entry?.entity;
  if (!entityId || hass.states[entityId] === undefined) return null;

  const tile: LovelaceCardConfig = {
    type: 'tile',
    entity: entityId,
    show_entity_picture: true,
    vertical: false,
  };

  const stateContent: string[] = [];
  if (config.favorites_show_state === true) stateContent.push('state');
  if (config.favorites_hide_last_changed !== true) stateContent.push('last_changed');
  if (stateContent.length > 0) tile.state_content = stateContent;

  if (typeof entry !== 'string' && entry) {
    if (entry.visibility !== undefined) {
      // Raw visibility conditions, forwarded verbatim. Takes
      // precedence over `show_when` when both are set.
      tile.visibility = entry.visibility as unknown as LovelaceCondition[];
    } else if (entry.show_when !== undefined) {
      tile.visibility = [
        { condition: 'state', entity: entityId, state: entry.show_when },
      ] as LovelaceCondition[];
    }
  }

  if (
    bubbleEnabled &&
    isBubbleActionable(entityId) &&
    !registry.isEntityExcluded(entityId)
  ) {
    return withBubbleTapAction(tile, entityId);
  }
  return tile;
}

/**
 * The per-area room-mode tile, identical to the one at the top of the
 * room view: the explicit `areas_options.<area>.room_mode_entity`
 * wins, otherwise a lone area-assigned `input_select.*` whose
 * object_id contains "mode" is used (zero or several candidates
 * render nothing). A present sticky-lock companion joins the tile's
 * feature row.
 */
function buildRoomModePinCard(
  registry: RegistryReader,
  areaId: string,
  areaOpts: AreaOptions,
  config: OrielConfig,
  hass: HomeAssistant,
): LovelaceCardConfig | null {
  let roomModeEntity = areaOpts.room_mode_entity;
  if (!roomModeEntity) {
    const candidates = registry.getVisibleEntitiesForArea(areaId)
      .map((e) => e.entity_id)
      .filter((id) => {
        const objectId = id.split('.')[1];
        return id.startsWith('input_select.') && objectId !== undefined && /mode/i.test(objectId);
      });
    if (candidates.length === 1) roomModeEntity = candidates[0];
  }
  if (!roomModeEntity || hass.states[roomModeEntity] === undefined) return null;

  const features: Array<Record<string, unknown>> = [{ type: 'select-options' }];
  const stickyEntity = areaOpts.room_mode_sticky_entity;
  if (stickyEntity && hass.states[stickyEntity] !== undefined) {
    features.push({
      type: 'custom:oriel-sticky-lock-feature',
      sticky_entity: stickyEntity,
    });
  }

  return {
    type: 'tile',
    entity: roomModeEntity,
    name: localize('room.room_mode'),
    icon: config.room_mode_icon || 'mdi:home-account',
    color: 'accent',
    features,
    features_position: 'bottom',
    grid_options: { columns: 6, rows: 'auto' },
  };
}

/**
 * The per-area zone-presence card for the favorites block. A curated
 * `presence_entities` list is forwarded minus entries whose entity
 * no longer exists and renders from a single survivor; otherwise the
 * area's occupancy/motion/presence binary sensors auto-detect, and
 * the card needs at least two to add value over plain tiles.
 */
function buildZonePresencePinCard(
  registry: RegistryReader,
  areaId: string,
  areaOpts: AreaOptions,
  hass: HomeAssistant,
): LovelaceCardConfig | null {
  const curated = areaOpts.presence_entities;
  let zoneEntities: Array<string | PresenceZoneEntry>;
  let minimum: number;
  if (Array.isArray(curated) && curated.length > 0) {
    zoneEntities = curated.filter((e) => {
      const id = typeof e === 'string' ? e : (e as { entity?: unknown }).entity;
      return typeof id === 'string' && id.length > 0 && hass.states[id] !== undefined;
    });
    minimum = 1;
  } else {
    zoneEntities = registry.getVisibleEntitiesForArea(areaId)
      .map((e) => e.entity_id)
      .filter((id) => {
        if (!id.startsWith('binary_sensor.')) return false;
        const deviceClass = hass.states[id]?.attributes?.device_class;
        return typeof deviceClass === 'string' && ZONE_PRESENCE_CLASSES.has(deviceClass);
      });
    minimum = 2;
  }
  if (zoneEntities.length < minimum) return null;
  return {
    type: 'custom:oriel-zone-presence-card',
    entities: zoneEntities,
    grid_options: { columns: 6, rows: 'auto' },
  };
}

/**
 * Visibility conditions a per-card title heading should inherit from
 * its card, so a hidden conditional card does not leave an orphaned
 * title behind. A `conditional` card contributes its conditions; any
 * other card contributes its own `visibility` when that is an array.
 */
function inheritVisibilityFromCard(parsed: unknown): unknown[] | undefined {
  if (!parsed || typeof parsed !== 'object') return undefined;
  const pc = parsed as { type?: string; conditions?: unknown; visibility?: unknown };
  if (pc.type === 'conditional' && Array.isArray(pc.conditions)) return pc.conditions;
  if (Array.isArray(pc.visibility)) return pc.visibility;
  return undefined;
}

/**
 * The configured clock size, falling back to `small`.
 *
 * HA's clock card accepts small/medium/large; anything else in the config is
 * a typo, and a typo must not blank the card, so it falls back rather than
 * passing the value through.
 */
function clockSizeOf(config: OrielConfig): 'small' | 'medium' | 'large' {
  const size = config.clock_size;
  return size === 'medium' || size === 'large' ? size : 'small';
}

export function createOverviewSection(data: OverviewSectionParams): LovelaceSectionConfig | null {
  const { showSearchCard, config, hass, registry, topCards, summariesCards } = data;
  const hidden = new Set(config.hidden_section_headings || []);
  const cards: LovelaceCardConfig[] = [];

  if (topCards && topCards.length > 0) {
    cards.push(...topCards);
  }

  const showClock = config.show_clock_card !== false;
  const alarmEntity = config.alarm_entity;
  const alarmTile: LovelaceCardConfig | null =
    alarmEntity && hass.states[alarmEntity] !== undefined
      ? {
          type: 'tile',
          entity: alarmEntity,
          vertical: false,
          // Full-width only when it stands alone under the heading;
          // next to the clock the two share the row at half width.
          ...(showClock ? {} : { grid_options: { columns: 'full' as const } }),
        }
      : null;

  if ((showClock || alarmTile) && !hidden.has('overview')) {
    cards.push({
      type: 'heading',
      heading: localize('sections.overview'),
      heading_style: 'title',
      icon: 'mdi:overscan',
    });
  }

  if (showClock) {
    cards.push({
      type: 'clock',
      clock_size: clockSizeOf(config),
      show_seconds: false,
      ...(alarmTile ? {} : { grid_options: { columns: 'full' as const } }),
    });
  }

  // The house-mode dropdown (upstream 414). A header badge shows the current
  // mode but cannot change it; this is the control. HA's tile card does the
  // rendering, including the dropdown, so the mode list stays the helper's own.
  const houseModeEntity = config.house_mode_entity;
  if (
    config.show_house_mode_card === true &&
    typeof houseModeEntity === 'string' &&
    hass.states[houseModeEntity]
  ) {
    cards.push({
      type: 'tile',
      entity: houseModeEntity,
      features: [{ type: 'select-options', style: 'dropdown' }],
      features_position: 'inline',
      vertical: false,
    });
  }

  if (alarmTile) {
    cards.push(alarmTile);
  }

  if (showSearchCard) {
    cards.push(buildSearchCard(config));
  }

  // Summary tiles, chunked into horizontal-stack rows.
  const summaryTiles = effectiveSummaryOrder(config).map((kind) => buildSummaryTile(kind, config));
  if (summaryTiles.length > 0) {
    if (!hidden.has('summaries')) {
      cards.push({
        type: 'heading',
        heading: localize('sections.summaries'),
      });
    }
    const requestedColumns = config.summaries_columns;
    const columns = requestedColumns === 3 || requestedColumns === 4 ? requestedColumns : 2;
    for (let i = 0; i < summaryTiles.length; i += columns) {
      cards.push({
        type: 'horizontal-stack',
        cards: summaryTiles.slice(i, i + columns),
      });
    }
  }

  if (summariesCards && summariesCards.length > 0) {
    cards.push(...summariesCards);
  }

  // Light shortcuts: a compact glance row above the favorites. Only
  // existing light.* entities render; tap toggles, hold opens
  // more-info.
  const lightFavorites = (config.light_favorite_entities ?? []).filter(
    (id) => id.startsWith('light.') && hass.states[id] !== undefined,
  );
  if (lightFavorites.length > 0) {
    cards.push({
      type: 'heading',
      heading: localize('sections.light_favorites'),
      icon: 'mdi:lightbulb-group',
    });
    cards.push({
      type: 'glance',
      show_name: true,
      show_icon: true,
      show_state: false,
      columns: lightFavorites.length,
      entities: lightFavorites.map((entity) => ({
        entity,
        tap_action: { action: 'toggle' },
        hold_action: { action: 'more-info' },
      })),
      grid_options: { columns: 'full' },
    });
  }

  // Favorites block: favorite tiles first, then per-area pins
  // (room-mode tile, then zone-presence card, per area in
  // areas_options order), then the opaque favorites_cards escape
  // hatch. The block auto-hides when all three are empty.
  const bubbleEnabled = config.use_bubble_drawers === true && isBubbleCardInstalled();
  const favoriteCards: LovelaceCardConfig[] = [];
  for (const entry of resolveFavoriteEntries(config)) {
    const tile = buildFavoriteTile(registry, entry, config, hass, bubbleEnabled);
    if (tile) favoriteCards.push(tile);
  }

  for (const [areaId, rawOpts] of Object.entries(config.areas_options ?? {})) {
    const areaOpts = (rawOpts ?? {}) as AreaOptions;
    if (areaOpts.pin_room_mode_to_favorites) {
      const pin = buildRoomModePinCard(registry, areaId, areaOpts, config, hass);
      if (pin) favoriteCards.push(pin);
    }
    if (areaOpts.pin_zone_presence_to_favorites) {
      const pin = buildZonePresencePinCard(registry, areaId, areaOpts, hass);
      if (pin) favoriteCards.push(pin);
    }
  }

  for (const card of config.favorites_cards ?? []) {
    if (typeof (card as { type?: unknown } | null)?.type === 'string') {
      favoriteCards.push(card);
    }
  }

  if (favoriteCards.length > 0) {
    if (!hidden.has('favorites')) {
      cards.push({
        type: 'heading',
        heading: localize('sections.favorites'),
      });
    }
    cards.push(...favoriteCards);
  }

  if (cards.length === 0) return null;
  return { type: 'grid', cards };
}

export function createCustomCardsSection(
  customCards: CustomCard[],
  heading?: string,
  icon?: string,
  hideHeading?: boolean,
): LovelaceSectionConfig | null {
  const validCards = customCards.filter((c) => c.parsed_config);
  if (validCards.length === 0) return null;

  const contentCards: LovelaceCardConfig[] = [];
  for (const card of validCards) {
    const parsed = card.parsed_config;
    if (Array.isArray(parsed)) {
      contentCards.push(...(parsed as LovelaceCardConfig[]));
      continue;
    }
    if (card.title) {
      const headingCard: LovelaceCardConfig = {
        type: 'heading',
        heading: card.title,
      };
      const inherited = inheritVisibilityFromCard(parsed);
      if (inherited) headingCard.visibility = inherited as LovelaceCondition[];
      contentCards.push(headingCard);
    }
    contentCards.push(parsed as LovelaceCardConfig);
  }

  // An all-empty card list (e.g. only `parsed_config: []` entries)
  // leaves nothing under the heading — auto-hide instead of emitting
  // a lone title.
  if (contentCards.length === 0) return null;

  const cards: LovelaceCardConfig[] = [];
  if (!hideHeading) {
    cards.push({
      type: 'heading',
      heading: heading || localize('sections.custom_cards'),
      icon: icon || 'mdi:cards',
    });
  }
  cards.push(...contentCards);
  return { type: 'grid', cards };
}
