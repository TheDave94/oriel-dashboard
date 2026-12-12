// ====================================================================
// Oriel types
// ====================================================================
// Two families of types live here:
//
//  1. `OrielConfig` — the strategy's YAML/option schema. Every key the
//     strategy reads, grouped by feature so the file reads section by
//     section. Defaults are noted per key; "auto-hide" means the
//     feature renders nothing (and takes no space) when its entities
//     are absent.
//  2. Render-side data structures — what the strategy derives from
//     registries at generate() time (`ResolvedArea`, `FloorGroup`,
//     `RoomEntities`, …) and the dashboard shapes it emits.
//
// ====================================================================

import type {
  LovelaceBadgeConfig,
  LovelaceCardConfig,
  LovelaceSectionConfig,
  LovelaceStrategyConfig,
  LovelaceViewHeaderConfig,
} from './lovelace';

// ====================================================================
// Section ordering
// ====================================================================
// Three independent ordering vocabularies:
// - SectionKey      — the sections of the OVERVIEW view.
// - RoomSectionKey  — the entity-group sections INSIDE a room view.
// - HeadingKey      — the heading cards that can be hidden.
// Each ships a DEFAULT_* list that mirrors the emit order of the
// corresponding view strategy, so an unconfigured dashboard renders
// exactly the historical layout.
// ====================================================================

/**
 * The sections of the overview view, plus two special card targets.
 * The four orderable groups:
 * - fixed core: `overview` (clock/search/summaries block)
 * - `custom_cards` — user cards in their own section
 * - feature sections: `areas` … `presence`
 * The non-orderable targets `overview_top` (prepend a card above the
 * overview core) and `summaries` (insert right after the summary
 * tiles) exist only as custom_cards targets, never as sections_order
 * entries.
 */
export type SectionKey =
  | 'overview'
  | 'overview_top'
  | 'summaries'
  | 'custom_cards'
  | 'areas'
  | 'weather'
  | 'energy'
  | 'plants'
  | 'agenda'
  | 'todos'
  | 'persons'
  | 'vacuums'
  | 'maintenance'
  | 'presence';

/**
 * Every orderable overview section, in default order — the single
 * source of truth for the overview's order normalisation: keys absent
 * from this list can never render, and listed keys the user omitted
 * are appended at the end. `overview_top` and `summaries` are
 * custom-card targets inside the overview section, not orderable
 * sections, so they are deliberately absent.
 */
export const DEFAULT_SECTIONS_ORDER: SectionKey[] = [
  'overview',
  'custom_cards',
  'areas',
  'weather',
  'energy',
  'plants',
  'agenda',
  'todos',
  'persons',
  'vacuums',
  'maintenance',
  'presence',
];

/**
 * The reorderable entity-group sections within a room view. The
 * "specials" of a room view (camera hero, camera section, room-mode
 * tile, pins, zone presence) keep their fixed positions and are not
 * part of this vocabulary — except `pins`, which IS orderable when the
 * user lists it explicitly (see VALID_ROOM_SECTION_KEYS).
 */
export type RoomSectionKey =
  | 'lights'
  | 'switches'
  | 'locks'
  | 'climate'
  | 'covers'
  | 'curtains'
  | 'windows'
  | 'media'
  | 'scenes'
  | 'vacuums'
  | 'misc'
  | 'automations'
  | 'scripts'
  | 'pins';

/** Default room-section order — mirrors the room view's canonical emit order. */
export const DEFAULT_ROOM_SECTION_ORDER: RoomSectionKey[] = [
  'lights',
  'switches',
  'locks',
  'climate',
  'covers',
  'curtains',
  'windows',
  'media',
  'scenes',
  'vacuums',
  'misc',
  'automations',
  'scripts',
];

/**
 * Keys accepted in room_section_order: the default order plus `pins`.
 * `pins` is orderable when the user places it explicitly, but absent
 * from the default so unconfigured dashboards keep the legacy
 * room_pins_position placement (top, or bottom via that toggle).
 */
export const VALID_ROOM_SECTION_KEYS: RoomSectionKey[] = [
  ...DEFAULT_ROOM_SECTION_ORDER,
  'pins',
];

/**
 * Heading cards that can be hidden via hidden_section_headings. The
 * union is a superset of ALL_HEADING_KEYS: `presence` is accepted in
 * YAML but controls nothing — the presence section renders a single
 * card with its own internal title, so there is no heading to hide.
 */
export type HeadingKey =
  | 'overview'
  | 'summaries'
  | 'favorites'
  | 'custom_cards'
  | 'areas'
  | 'areas_other'
  | 'weather'
  | 'energy'
  | 'plants'
  | 'agenda'
  | 'todos'
  | 'persons'
  | 'vacuums'
  | 'maintenance'
  | 'presence';

/**
 * Heading keys that actually control a rendered heading card. See
 * HeadingKey for why `presence` is absent here.
 */
export const ALL_HEADING_KEYS: HeadingKey[] = [
  'overview',
  'summaries',
  'favorites',
  'custom_cards',
  'areas',
  'areas_other',
  'weather',
  'energy',
  'plants',
  'agenda',
  'todos',
  'persons',
  'vacuums',
  'maintenance',
];

// ====================================================================
// Dashboard background
// ====================================================================
// Structured background for generated views, mirroring HA's native
// view-background config so it round-trips with HA's own editor. The
// one addition is `color`: HA's native object has no colour field, so
// solid colours / gradients go through the string form of the view's
// `background` instead.
// ====================================================================

/** The nine CSS background positions HA's editor offers. */
export type BackgroundAlignment =
  | 'top left' | 'top center' | 'top right'
  | 'center left' | 'center' | 'center right'
  | 'bottom left' | 'bottom center' | 'bottom right';

export interface OrielBackgroundConfig {
  /** Image URL, `/local/...` path, or HA MediaSelectorValue object. */
  image?: string | Record<string, unknown>;
  /** CSS colour or gradient — used (string form) when no image is set. */
  color?: string;
  /** Image-layer opacity, 0–100 percent. */
  opacity?: number;
  size?: 'auto' | 'cover' | 'contain';
  alignment?: BackgroundAlignment;
  repeat?: 'repeat' | 'no-repeat';
  attachment?: 'scroll' | 'fixed';
}

// ====================================================================
// Favorites
// ====================================================================
// A favorites-list entry is either a bare entity id (always shown) or
// a config object that can make the tile state-conditional. Both forms
// compile down to the tile's native HA `visibility` conditions, so HA
// shows/hides the tile reactively — the strategy keeps no logic of its
// own for this.
// ====================================================================

export interface FavoriteEntityConfig {
  entity: string;
  /**
   * Show only when the entity's OWN state matches: a single state
   * string, or an any-of array of states.
   */
  show_when?: string | string[];
  /**
   * Raw HA card visibility conditions (advanced; allows cross-entity
   * rules). Takes precedence over show_when when both are set.
   */
  visibility?: Array<Record<string, unknown>>;
}

/** A favorites list entry: a bare entity id, or a conditional config. */
export type FavoriteEntityEntry = string | FavoriteEntityConfig;

// ====================================================================
// Main strategy config
// ====================================================================
// `OrielConfig` — the full option schema, grouped by feature. Groups
// are comment banners; within a group, keys are alphabetical only
// where it does not hurt readability.
// ====================================================================

export interface OrielConfig {
  // ------------------------------------------------------------------
  // Sections, views & layout
  // ------------------------------------------------------------------

  /** Which overview sections render, in order. Default: DEFAULT_SECTIONS_ORDER. */
  /**
   * Tab order of the **generated views** (upstream 545), by `path`.
   * Listed paths come first in the given order; every view not named keeps
   * its generated position after them, so a stale or partial list can never
   * drop a view. Matches how `sections_order` behaves for sections.
   */
  views_order?: string[];
  sections_order?: SectionKey[];
  /**
   * Per-mode section-order overrides. Read at generate() time against
   * the current value of the house-mode entity; keys match the
   * lowercase option name (spaces and underscores both work, e.g.
   * 'at home' / 'at_home'). Falls back to sections_order when no mode
   * matches.
   */
  sections_order_by_mode?: Record<string, string[]>;
  /** Heading cards to hide (HeadingKey). Default: none hidden. */
  hidden_section_headings?: HeadingKey[];
  /**
   * Per-overview-section visibility gate, keyed by SectionKey: the
   * section renders only while `hass.states[entity].state === state`.
   */
  section_visibility?: Record<string, { entity: string; state: string }>;
  /**
   * Per-section theme, keyed by SectionKey (audit P1.5). HA applies the theme to
   * that section only, so a room view can be themed by area type without
   * themes-within-themes. Value is a theme name, exactly as HA takes it.
   */
  section_theme?: Record<string, string>;
  /**
   * Per-section background, keyed by SectionKey (audit P1.5). Value is whatever
   * HA accepts for `background` — a colour/gradient string or an image object.
   * Used to make an alert or security block stand out without a custom card.
   */
  section_background?: Record<string, string | Record<string, unknown>>;
  /**
   * Per-room visibility gate, keyed by area_id: the room view and its
   * nav tab render only while the entity is in the given state. The
   * overview's area cards are NOT affected.
   */
  room_visibility?: Record<string, { entity?: string; state?: string }>;
  /** Column count of the summaries section. Default: 2. */
  summaries_columns?: 2 | 3 | 4;
  /**
   * Order of the summary tiles inside the summaries section. Listed
   * kinds come first in the given order; the rest keep their default
   * order after them; unknown/duplicate entries are ignored. Default:
   * ['lights', 'covers', 'security', 'batteries', 'climate'].
   */
  summaries_order?: SummaryType[];
  /** Show the per-floor summary views (lights/covers/… tabs). Default: false. */
  show_summary_views?: boolean;
  /** Show auto-generated per-room views + nav tabs. Default: false. */
  show_room_views?: boolean;
  /** Group summary views (and the areas grid) by floor. Default: false. */
  group_by_floors?: boolean;
  /**
   * Opt-in dense masonry placement on every generated sections view.
   * HA otherwise aligns each grid row to its tallest section, leaving
   * vertical gaps when sections differ in height; dense packing fills
   * those gaps. Default false — existing dashboards keep their layout
   * unless they opt in.
   */
  dense_section_placement?: boolean;
  /**
   * Grid sizing preset the strategy emits for sections views:
   * 'compact' (4 columns, tight gaps), 'cozy' (3, medium) or
   * 'comfortable' (HA defaults). Default: 'comfortable'.
   */
  density?: 'compact' | 'cozy' | 'comfortable';
  /**
   * Manual card-density override for custom cards. Custom cards
   * otherwise scale to their rendered width via CSS container
   * queries; set this to force 'compact' or 'comfortable'. HA
   * built-in cards are unaffected.
   */
  dashboard_density?: 'compact' | 'comfortable';
  /** HA theme name applied to every generated view. Unset: inherit the user's theme. */
  theme?: string;
  /**
   * Dashboard-wide background, stamped onto every view's native
   * `background` field: object form for images (round-trips with HA's
   * background editor), string form for colour/gradient. A per-view
   * background still overrides this.
   */
  background?: OrielBackgroundConfig;
  /**
   * Defer mounting of sections beyond the initial viewport via
   * IntersectionObserver ('oriel-lazy-card' wrapper). Default true.
   * Tuned by lazy_sections_threshold.
   */
  lazy_sections?: boolean;
  /** Sections at index >= threshold are deferred; earlier ones stay eager. */
  lazy_sections_threshold?: number;

  // ------------------------------------------------------------------
  // Overview header & badges
  // ------------------------------------------------------------------

  /** Clock card at the top of the overview. Default: true. */
  /**
   * Covers whose hardware reports the opposite of what it means (upstream 17):
   * a cover listed here is grouped, counted and judged by the inverted reading
   * of its state and position. It cannot rewrite HA's own tile text, which shows
   * the raw state.
   */
  cover_inverted_entities?: string[];
  show_clock_card?: boolean;
  /**
   * Put the house-mode `input_select` on the overview as a dropdown tile
   * (upstream 414) instead of only as a header badge. Off by default; renders
   * only when `house_mode_entity` names an entity that exists.
   */
  show_house_mode_card?: boolean;
  /**
   * Emit each overview block as a *section strategy* instead of an inline
   * section (audit P2.9). HA then owns that section: it builds it when needed
   * and re-runs it on its own registry dependencies, instead of the whole view
   * being rebuilt. Off by default — it changes the generated shape, so it is a
   * deliberate opt-in rather than a silent swap.
   */
  overview_section_strategies?: boolean;
  /**
   * Size of the overview clock (upstream 520/574). `small` is what every
   * dashboard had before this option existed; `medium` and `large` are for
   * wall panels where the clock is the thing you read from across a room.
   */
  clock_size?: 'small' | 'medium' | 'large';
  /** Search affordance on the overview. Default: false. */
  show_search_card?: boolean;
  /**
   * Which search affordance renders when show_search_card is true:
   * 'custom' (default) — the HACS custom:search-card, a real inline
   * search but needs the plugin installed; 'tip' — a small native
   * markdown card hinting the global search shortcut, no dependency.
   */
  search_card_variant?: 'custom' | 'tip';
  /**
   * Auto-generated person chip badges in the header. Default: true.
   * Set false when supplying replacements via custom_badges.
   */
  show_person_badges?: boolean;
  /** Person chip layout. Default: 'with_state'. */
  person_badge_layout?: 'minimal' | 'with_state' | 'with_state_and_time';
  /** Sun-state badge in the header (needs the sun integration). Default: false. */
  show_sun_badge?: boolean;
  /** Media "now playing" badge; auto-hides when nothing plays. Default: false. */
  show_now_playing_badge?: boolean;
  /** Header badge counting unavailable entities; auto-hides at zero. Default: false. */
  show_unavailable_alert_badge?: boolean;
  /** Header badge counting pending updates; auto-hides at zero. Default: false. */
  show_updates_badge?: boolean;
  /** Entity shown as a power badge (e.g. a main-grid W sensor). Unset: no badge. */
  power_badge_entity?: string;
  /**
   * House-mode badge in the overview header — typically an
   * input_select.house_mode. Auto-hides while the entity does not
   * exist. Icon override: house_mode_icon (default mdi:home-account).
   */
  house_mode_entity?: string;
  house_mode_icon?: string;

  // ------------------------------------------------------------------
  // Summary tiles
  // ------------------------------------------------------------------
  // The five summary tiles of the overview core. Each defaults to
  // true; the tiles deep-link to their summary views.

  /** Lights summary tile. Default: true. */
  /**
   * Switch/plug summary tile (upstream 459): counts switches and outlets that
   * are on. Off by default — most homes have indistinguishable switch entities
   * (dehumidifier, pumps, guest-room plugs) that would make the count noise
   * rather than signal.
   */
  show_switches_summary?: boolean;
  show_light_summary?: boolean;
  /**
   * The lights VIEW, decoupled from its summary tile (upstream 391, 417).
   * Default follows `show_light_summary`. `true` keeps the view when the tile
   * is off; setting it `false` while the tile is on is ignored, because the
   * tile's tap target would otherwise be a dead link.
   */
  show_light_view?: boolean;
  /** The covers view; same rules as `show_light_view`. */
  show_covers_view?: boolean;
  /** The security view; same rules as `show_light_view`. */
  show_security_view?: boolean;
  /** The climate view; same rules as `show_light_view`. */
  show_climate_view?: boolean;
  /** Covers summary tile. Default: true. */
  show_covers_summary?: boolean;
  /** Security summary tile. Default: true. */
  show_security_summary?: boolean;
  /** Batteries summary tile. Default: true. */
  show_battery_summary?: boolean;
  /** Climate summary tile. Default: false. */
  show_climate_summary?: boolean;
  /**
   * Group the climate view by area instead of by activity (upstream 467/528).
   * Off by default: the activity buckets answer "what is running now", which
   * is what the view was built for. On, each area gets its own section, so a
   * house with several identically named thermostats stays readable.
   */
  climate_group_by_area?: boolean;
  /**
   * Climate view: re-bucket thermostats on every state change instead of
   * only at generate() time (upstream 546). HA never re-runs a strategy's
   * generate() when a state changes, so without this a thermostat that
   * starts heating stays filed under "idle" until a reload.
   *
   * On by default since D17: the static buckets were factually wrong over
   * time, and being correct out of the box matters more than keeping the
   * section structure byte-identical. Set `false` for the old static layout.
   */
  climate_reactive_grouping?: boolean;
  /** Humidity summary tile. Default: false. Thresholds below. */
  show_humidity_summary?: boolean;
  /** Below this humidity percent the tile reads "Dry". Default: 30. */
  humidity_low_threshold?: number;
  /** Above this humidity percent the tile reads "Humid". Default: 60. */
  humidity_high_threshold?: number;
  /**
   * Show area context across the battery/security/climate summary
   * tiles. Default: false.
   */
  show_area_in_summaries?: boolean;
  /**
   * Legacy alias of show_area_in_summaries, scoped to the battery
   * tile. Still honoured; prefer show_area_in_summaries.
   */
  show_area_in_battery_view?: boolean;

  // ------------------------------------------------------------------
  // Weather, pollen & air quality
  // ------------------------------------------------------------------

  /** Weather section on the overview. Default: true. */
  show_weather?: boolean;
  /**
   * Legacy toggle (default true): set false to keep the weather
   * section + heading but omit the built-in card. Equivalent to
   * weather_presentation: 'none'; superseded by it but still honoured
   * when no explicit weather_presentation is set.
   */
  show_weather_forecast_card?: boolean;
  /**
   * Which built-in weather card the weather section renders
   * (WeatherPresentation for the variants). 'none' omits the built-in
   * card so a custom_cards entry with target_section: 'weather' can
   * stand alone. Default: 'forecast_daily'.
   */
  weather_presentation?: WeatherPresentation;
  /** Explicit weather entity; default: first visible weather.* entity, with auto-discovery as fallback. */
  weather_entity?: string;
  /**
   * Inline icon+value sensor row at the top of the weather section —
   * for local outdoor sensors shown alongside (or instead of) the
   * built-in forecast card.
   */
  weather_sensors?: WeatherSensorConfig[];

  /** Pollen sub-card from the PollenWatch integration; auto-hides without its sensors. Default: false. */
  show_pollen?: boolean;
  /** Which PollenWatch sub-source feeds the card. Default: 'analytics' (the cross-source consensus). */
  pollen_source?: PollenSource;
  /** Which species to render; default: whatever the chosen source exposes (auto-detected). Unknown values are dropped. */
  pollen_types?: PollenType[];
  /** Visual layout of the pollen sub-card. */
  pollen_presentation?: PollenPresentation;
  /**
   * false (default) hides species whose current level is 'none';
   * true renders every configured species regardless, for a
   * fixed-shape card across days.
   */
  pollen_show_inactive?: boolean;
  /**
   * Compact pollen badges in the weather heading for species whose
   * consensus is medium or high; auto-hides when nothing is active.
   * Always uses the analytics consensus regardless of pollen_source —
   * it is the "is it actually bad?" signal. Default: false.
   */
  show_pollen_badges?: boolean;

  /** Air-quality card from the AirWatch integration. Default: false. */
  show_air_quality?: boolean;
  /** Restrict the card to these pollutant keys; empty/omitted: all present. */
  air_quality_pollutants?: string[];
  /** Also show pollutants at level 'good'. Default: false. */
  air_quality_show_good?: boolean;

  // ------------------------------------------------------------------
  // Energy
  // ------------------------------------------------------------------

  /** Energy section on the overview. Default: true. */
  show_energy?: boolean;
  /**
   * Legacy toggle (default true): set false to keep the section (and
   * its custom_cards slot) without the built-in energy-distribution
   * card. Superseded by energy_presentation but still honoured when no
   * explicit energy_presentation is set.
   */
  show_energy_distribution_card?: boolean;
  /**
   * Which energy card the section renders: 'distribution' (default) —
   * HA's built-in energy-distribution card; 'none' — omit the card,
   * keep heading + slot for custom_cards targeting 'energy'; or any
   * card registered in the section-card registry for 'energy'.
   */
  energy_presentation?: EnergyPresentation;
  /** Link tiles to HA's energy dashboard. Default: true. */
  energy_link_dashboard?: boolean;

  // ------------------------------------------------------------------
  // Room views
  // ------------------------------------------------------------------

  /**
   * Order of the reorderable entity-group sections within room views
   * (RoomSectionKey). Default: DEFAULT_ROOM_SECTION_ORDER. Per-area
   * override: areas_options.<area_id>.room_section_order.
   */
  room_section_order?: RoomSectionKey[];
  /**
   * Emit name: {type: entity} on room tiles so they show the entity's
   * own name, suppressing HA's "Device › Entity" naming scheme.
   * Default: false.
   */
  use_entity_name?: boolean;
  /** Skip unavailable entities in room views. Default: true. */
  hide_unavailable_in_rooms?: boolean;
  /** Locks section in room views. Default: false. */
  show_locks_in_rooms?: boolean;
  /**
   * Give switches and outlets their own room section instead of folding
   * them into `misc`. Off by default so existing dashboards keep their
   * layout; upstream asked for this as an opt-in twice (376/383).
   */
  show_switches_in_rooms?: boolean;
  /**
   * Vacuums & mowers get their own room section instead of riding in
   * 'misc'. Default: false — matching HA's own areas strategy, which
   * groups them under "others".
   */
  show_vacuums_section_in_rooms?: boolean;
  /** Automations section in room views. Default: false. */
  show_automations_in_rooms?: boolean;
  /** Scripts section in room views. Default: false. */
  show_scripts_in_rooms?: boolean;
  /** Camera section in room views. Default: true. */
  show_cameras_in_rooms?: boolean;
  /**
   * Device-class companion entities surfaced alongside a camera in its
   * room view (as a picture-glance card), discovered on the camera's
   * HA device. Default: all five. Set [] to never emit picture-glance
   * (falls back to plain picture-entity).
   */
  room_camera_companions?: Array<'light' | 'motion' | 'siren' | 'battery' | 'doorbell'>;
  /** Window-contact badges in room views. Default: true (opt-out). */
  show_window_contacts_in_rooms?: boolean;
  /** Door-contact badges in room views. Default: true (opt-out). */
  show_door_contacts_in_rooms?: boolean;
  /**
   * Auto-rendered zone-presence card in room views: each room collects
   * its binary_sensors with device_class ∈ {occupancy, motion,
   * presence} and renders them as one compact card when it has ≥2 of
   * them (a single sensor reads fine as a normal tile). Global
   * switch; per-area opt-out via areas_options. Default: true.
   */
  show_zone_presence_in_rooms?: boolean;
  /**
   * Long-press an area card opens a scene menu — the native area card
   * wrapped in oriel-area-card. Default: false.
   */
  area_hold_shows_scenes?: boolean;
  /**
   * Icon on the room-mode tile when it renders. The tile itself is
   * opted in per area (areas_options.<area_id>.room_mode_entity) or
   * auto-detected when an area has exactly one input_select.* entity
   * whose object_id contains "mode" — there is intentionally no
   * dashboard-wide fallback, so a global input_select never appears on
   * every room view.
   */
  room_mode_icon?: string;
  /** Switches section on area cards. Default: false. */
  show_switches_on_areas?: boolean;
  /**
   * How area cards render on the overview (upstream 380/386). `compact` is
   * Home Assistant's default and Oriel's previous behaviour; `picture` uses
   * the picture already assigned to the area in HA. Areas without a picture
   * fall back to compact, so a picture setting never blanks a card.
   */
  area_card_display?: 'compact' | 'picture';
  /** Alert badges on area cards. Default: false. */
  show_alerts_on_areas?: boolean;
  /** Window-contact alert badges on area cards. Default: false. */
  show_window_alerts_on_areas?: boolean;

  // ------------------------------------------------------------------
  // Lights & covers detail
  // ------------------------------------------------------------------

  /** Group the lights view by floor. Default: false. */
  group_lights_by_floors?: boolean;
  /** Light-group tiles nest their group members. Default: false. */
  nested_light_groups?: boolean;
  /**
   * With nested_light_groups on: whether group tiles start expanded
   * (members visible) or collapsed (chevron-to-reveal). Applies to the
   * lights view and to room views, which read the same key. Default true.
   */
  light_groups_default_expanded?: boolean;
  /** Sort order of the lights view. Default: 'last_changed'. */
  lights_sort_by?: 'last_changed' | 'name';
  /** Show partially open covers alongside fully open ones. Default: false. */
  show_partially_open_covers?: boolean;
  /**
   * Covers view: keep a cover group's members directly after their parent
   * instead of listing them wherever the sort puts them (upstream 536).
   * Only members the group already selected are nested, so it never
   * resurrects an excluded cover. Off by default.
   */
  nested_cover_groups?: boolean;
  /**
   * Position (percent) at or below which a cover counts as **closed**, whatever
   * its state says. Shutters that stop a few percent short of 0 — venetian
   * blinds, a slat left at 4 % — otherwise read as open forever. Default 0,
   * which preserves the previous behaviour exactly (#549 upstream).
   */
  cover_closed_threshold?: number;
  /** Group the covers view by floor. Default: false. */
  group_covers_by_floors?: boolean;
  /** Icons for awning/curtain tiles by state. Unset: card defaults. */
  awning_icon_open?: string;
  awning_icon_closed?: string;
  awning_icon_partial?: string;
  /**
   * Secondary line of generated cover tiles. Default
   * ['state', 'current_position'] — "Closed · 0%". Use
   * ['current_position', 'last_changed'] for the older line.
   */
  cover_state_content?: CoverTileStateContent[];
  /**
   * Tap-action overrides for generated tiles; the discovery stays, the
   * destination becomes yours. Most specific wins: entity > area >
   * domain > global. See TileActionsConfig.
   */
  tile_actions?: TileActionsConfig;

  // ------------------------------------------------------------------
  // Batteries & staleness
  // ------------------------------------------------------------------

  /** Hide mobile_app companion battery sensors. Default: false. */
  hide_mobile_app_batteries?: boolean;
  /** Hide battery_notes helper entities. Default: false. */
  hide_battery_notes_entities?: boolean;
  /**
   * Battery entities to leave out of the batteries view and its summary,
   * by entity id. A phone whose battery is always low, a sensor whose level
   * is meaningless, a spare device in a drawer - excluding it from *this*
   * surface is not the same as hiding the entity everywhere (upstream 492/508).
   */
  battery_ignored_entities?: string[];
  /** Same, by device id: every battery entity on that device is left out. */
  battery_ignored_devices?: string[];
  /** Below this percent a battery counts as critical. Default: 20. */
  battery_critical_threshold?: number;
  /** Below this percent a battery counts as low. Default: 50. */
  battery_low_threshold?: number;
  /** Where unavailable batteries land in the battery view. Default: 'good'. */
  unavailable_batteries_bucket?: 'critical' | 'good';
  /**
   * Batteries VIEW toggle, decoupled from the summary tile: explicit
   * false hides the tab while the tile exists; default follows
   * show_battery_summary.
   */
  show_battery_view?: boolean;
  /**
   * Freshness window in minutes, shared by the staleness badge and
   * mark_stale_in_rooms: a sensor whose last_updated is older is
   * stale. Default: 60.
   */
  stale_after?: number;
  /**
   * Header badge counting sensor-domain entities that are "available
   * but stale" — still reporting, last_updated older than stale_after,
   * never going unavailable. Auto-hides at zero. Respects the no_dboard
   * label and per-entity hidden flags. Default: false.
   */
  show_staleness_alert_badge?: boolean;
  /**
   * Visibly degrade stale sensor badges in room views (muted colour +
   * clock-alert icon) instead of showing a frozen reading as fresh.
   * Never blanks the value. Default: false.
   */
  mark_stale_in_rooms?: boolean;

  // ------------------------------------------------------------------
  // Cameras, security & alarm
  // ------------------------------------------------------------------

  /** Dedicated camera view. Default: false. */
  show_camera_view?: boolean;

  /** Alarm entity surfaced by the security summary. */
  alarm_entity?: string;
  /** Extra entities pinned into the security summary. */
  security_extra_entities?: string[];
  /**
   * 24h activity log (native logbook card) in the security view, over
   * the view's own entities + persons; auto-omitted without the
   * logbook integration. Entities labeled no_seclog stay in the view
   * but are excluded from the log. Default: true.
   */
  show_security_activity?: boolean;
  /** Where the activity log sits in the security view. Default: 'start'. */
  security_activity_position?: 'start' | 'end';
  /**
   * Lean still-image camera cards inside the security view (HA
   * security-panel style), from the same visible-camera set as the
   * camera view; the section heading deep-links to the camera view
   * when that is enabled. Default: false.
   */
  show_cameras_in_security?: boolean;

  // ------------------------------------------------------------------
  // Maintenance
  // ------------------------------------------------------------------

  /**
   * Maintenance view: pending updates, critical batteries, devices
   * whose visible entities are all unavailable, plus HA's built-in
   * repairs/updates/discovered-devices cards on recent HA. Opt-in,
   * like the climate/camera/humidity views. Default: false.
   */
  show_maintenance_view?: boolean;
  /**
   * 24h activity logbook at the end of the maintenance view, scoped to
   * exactly the entities the view reported. Default: true; auto-hides
   * without the logbook integration or when nothing is reported.
   */
  show_maintenance_activity?: boolean;
  /** Maintenance section on the overview; auto-hides when nothing is pending. Default: false. */
  show_maintenance_section?: boolean;
  /**
   * Update entities to keep **out** of the maintenance row, by entity id.
   * A device that is deliberately powered off (a camera on a switch, a
   * seasonal device) otherwise raises an update that can never be taken,
   * and the row becomes a permanent false alarm (upstream 395/431/485).
   */
  maintenance_ignored_entities?: string[];
  /** Same, by device id: every update entity on that device is ignored. */
  maintenance_ignored_devices?: string[];

  // ------------------------------------------------------------------
  // Plants, agenda, todos & persons
  // ------------------------------------------------------------------

  /** Plants section; auto-hides without plant entities. Default: false. */
  show_plants_section?: boolean;
  /**
   * Replace per-plant tiles with one registry-known HACS card per
   * plant entity (section-card registry, currently flower-card).
   * Unset: default tile-per-plant layout.
   */
  plants_presentation?: string;
  /** Agenda section; auto-hides without calendars. Default: false. */
  show_agenda_section?: boolean;
  /** Calendars for the agenda; empty/omitted: all visible calendars. */
  agenda_calendar_entities?: string[];
  /** Todos section; auto-hides without todo entities. Default: false. */
  show_todos_section?: boolean;
  /** Todo lists for the section; empty/omitted: all visible todo.* entities. */
  todos_entities?: string[];
  /**
   * Hide completed items in the to-do cards (upstream 443). Passed straight to
   * HA's own `todo-list` card as `hide_completed`; default keeps every item
   * visible, which is what the section did before this option existed.
   */
  todos_hide_completed?: boolean;
  /** Persons section; auto-hides without person entities. Default: false. */
  show_persons_section?: boolean;

  // ------------------------------------------------------------------
  // Vacuums
  // ------------------------------------------------------------------

  /** Vacuums section on the overview; auto-hides without vacuum/mower entities. Default: false. */
  show_vacuums_section?: boolean;
  /**
   * Replace per-vacuum tiles with one registry-known HACS card per
   * vacuum entity (section-card registry, currently
   * xiaomi-vacuum-map-card / vacuum-card). Unset: default
   * tile-per-vacuum layout.
   */
  vacuums_presentation?: string;

  // ------------------------------------------------------------------
  // Presence zones
  // ------------------------------------------------------------------

  /**
   * Curated zone-presence card for the overview, rendered in its own
   * 'presence' section. Entries are forwarded to
   * oriel-zone-presence-card verbatim (all per-entry overrides work).
   * Auto-hides when empty or omitted.
   */
  presence_zones?: Array<string | PresenceZoneEntry>;
  /** Heading / icon of the curated presence section. */
  presence_zones_name?: string;
  presence_zones_icon?: string;

  // ------------------------------------------------------------------
  // Favorites & pins
  // ------------------------------------------------------------------

  /**
   * Favorite entities of the overview's favorites grid. Either a flat
   * list, or a viewport-keyed map ('default' is the fallback for
   * phone/tablet/wall). Entries may be state-conditional — a bare id,
   * or { entity, show_when?, visibility? }; see FavoriteEntityEntry.
   */
  favorite_entities?:
    | FavoriteEntityEntry[]
    | {
        default?: FavoriteEntityEntry[];
        phone?: FavoriteEntityEntry[];
        tablet?: FavoriteEntityEntry[];
        wall?: FavoriteEntityEntry[];
      };
  /** Show the entity state on favorite tiles. Default: false. */
  favorites_show_state?: boolean;
  /** Hide the last-changed line on favorite tiles. Default: false. */
  favorites_hide_last_changed?: boolean;
  /** Glance row of light.* favorites on the overview. */
  light_favorite_entities?: string[];
  /** Entities pinned as room-favorite tiles in room views. */
  room_pin_entities?: string[];
  /** Show the state on room pin tiles. Default: false. */
  room_pins_show_state?: boolean;
  /** Hide the last-changed line on room pin tiles. Default: false. */
  room_pins_hide_last_changed?: boolean;
  /** Where room pin tiles sit in the room view. Default: 'top'. */
  room_pins_position?: 'top' | 'bottom';
  /**
   * Opaque card list rendered inside the favorites subsection,
   * immediately after the favorite tiles and the pinned room-mode /
   * zone-presence tiles. The escape hatch for "I want this card inside
   * favorites"; cards are forwarded verbatim.
   */
  favorites_cards?: LovelaceCardConfig[];

  // ------------------------------------------------------------------
  // Areas & floors
  // ------------------------------------------------------------------

  /** Sort areas by HA's default order instead of the registry order. Default: false. */
  use_default_area_sort?: boolean;
  /** Hide/reorder areas. */
  areas_display?: AreasDisplay;
  /** Order floors in floor-grouped views; unlisted floors keep registry order after the listed ones. */
  floors_display?: FloorsDisplay;
  /** Per-area options, keyed by area_id. */
  areas_options?: Record<string, AreaOptions>;

  // ------------------------------------------------------------------
  // Per-user & per-role overrides
  // ------------------------------------------------------------------

  /**
   * Per-HA-user config overrides, keyed by user UUID (HA settings →
   * People, or the People API). Each entry's `override` is deep-merged
   * onto the base config for that user; arrays REPLACE rather than
   * concatenate, so overrides can specify fresh lists.
   */
  users?: Record<
    string,
    {
      name?: string;
      override?: OrielConfig;
    }
  >;
  /**
   * Per-role overrides: 'admin' matches hass.user.is_admin, other keys
   * match HA user labels. Multiple matching roles merge in label
   * order; on key collisions the `users` entry wins.
   */
  users_by_role?: Record<
    string,
    {
      override?: OrielConfig;
    }
  >;

  // ------------------------------------------------------------------
  // Wall panel, navigation & integrations
  // ------------------------------------------------------------------

  /**
   * Wall-panel / kiosk mode: 'wall' emits a full-screen screensaver
   * overlay after an idle period and loosens spacing for thumb reach.
   * Default: 'normal'.
   */
  panel_mode?: 'normal' | 'wall';
  /** Idle minutes before the screensaver activates. Default: 5. */
  panel_screensaver_after_minutes?: number;
  /** Optional entity shown on the screensaver below the clock (typically a weather/temperature sensor). */
  panel_screensaver_entity?: string;
  /**
   * Navigate back to the home view after N idle minutes — actively
   * navigates (unlike the screensaver overlay), skipping if already
   * there. Watches document-level pointer/key/wheel/touch events.
   */
  idle_return_to_home_after_minutes?: number;
  /**
   * Horizontal swipe navigation between views; skips swipes starting
   * on interactive controls (sliders, inputs). Most useful with
   * panel_mode: 'wall'.
   */
  swipe_nav?: boolean;
  /**
   * Floating voice-command button on every view, wired to HA's Assist
   * pipeline. Default: false.
   */
  show_voice_fab?: boolean;
  /**
   * With Bubble Card (HACS) installed, emit bubble-card pop-ups for
   * tile expansions instead of HA's more-info dialog; auto-falls back
   * to more-info when the plugin is not loaded. Default: false.
   */
  use_bubble_drawers?: boolean;
  /**
   * F7: when bubble-card finishes loading after the dashboard was generated,
   * reload the page once so the drawers appear without the user doing it.
   * Off by default — a surprise reload is a worse default than a missing drawer
   * on a first visit, and it would also interrupt anyone mid-interaction.
   */
  bubble_reload_on_late_load?: boolean;
  /**
   * Dashboard-level decluttering-card templates, forwarded verbatim to
   * HA so custom:decluttering-card instances in custom_cards /
   * custom_views can reference them by name. The strategy does not
   * interpret the template bodies. Needs the decluttering-card plugin.
   */
  decluttering_templates?: Record<string, unknown>;
  /**
   * Emit a dedicated "Floorplan" view holding one custom:floorplan-card
   * whose `config` is forwarded verbatim to the plugin (entity rules,
   * action rules, image url, …). Needs the floorplan plugin.
   */
  floorplan_view?: {
    title?: string;
    path?: string;
    icon?: string;
    config: Record<string, unknown>;
  };
  /**
   * Routines section on the overview: collected scenes + scripts,
   * ranked by last-used. Default: false.
   */
  show_routines_section?: boolean;
  /** Max routines displayed. Default: 8. */
  routines_max?: number;
  /**
   * Ephemeral safety-alert banners. Each trigger watches an entity;
   * while it reports active_state (default 'on') a sticky banner shows
   * at the top of the overview. Tapping dismisses it for the session;
   * it re-fires on the next inactive→active transition. Typical
   * triggers: smoke/gas/water-leak sensors, doorbells, alarms, motion
   * in monitored zones.
   */
  /**
   * A text bar at the top of every generated view (upstream 463). Unlike
   * `notification_triggers` it is not entity-driven: it shows whenever its
   * `text` is set and its optional visibility rule holds.
   */
  header_banner?: {
    text?: string;
    icon?: string;
    visibility?: import('../utils/visibility').VisibilityRule;
  };
  notification_triggers?: Array<{
    entity: string;
    active_state?: string;
    title?: string;
    message?: string;
    severity?: 'info' | 'warning' | 'critical';
    icon?: string;
  }>;

  // ------------------------------------------------------------------
  // Custom content
  // ------------------------------------------------------------------

  /** User-declared full views (YAML or hand-authored configs). */
  custom_views?: CustomView[];
  /** User cards, placed per target_section / target_area. */
  custom_cards?: CustomCard[];
  /** Heading of the custom_cards section. */
  custom_cards_heading?: string;
  custom_cards_icon?: string;
  /**
   * User-declared section blocks with their own heading and card list:
   * each entry's `key` becomes a valid sections_order entry and a
   * valid custom_cards target_section. Auto-hides when empty.
   */
  custom_sections?: CustomSection[];
  /** User badges in the header next to the person chips. */
  custom_badges?: CustomBadge[];

  // ------------------------------------------------------------------
  // Internal editor state
  // ------------------------------------------------------------------
  // Written by the GUI editor, not by users. Keys are prefixed with an
  // underscore to keep them out of the documented YAML surface.

  /** Setup wizard has been opened / dismissed at least once (it auto-collapses but stays reachable via the header). */
  _onboarding_seen?: boolean;
  /** Last persona applied via the setup wizard — an editor hint only; no effect on emitted views. */
  _persona_applied?: string;
  /** Hint ids dismissed in the setup tab, filtered out of hint detection. */
  _dismissed_hints?: string[];
}

// ====================================================================
// Area & floor management
// ====================================================================

/** Hide/reorder areas of the overview grid. */
export interface AreasDisplay {
  hidden?: string[];
  /** area_ids, first = top. */
  order?: string[];
}

/**
 * Floor ordering for floor-grouped views (overview areas, lights,
 * covers): `order` lists floor_ids, first = top; floors absent from
 * the list keep HA's registry order after the ordered ones. Unset:
 * HA registry order, unchanged.
 */
export interface FloorsDisplay {
  order?: string[];
}

/**
 * Per-area options, keyed by area_id. Everything here only affects
 * that one area's room view (and its favorites pins).
 */
export interface AreaOptions {
  /** Per-entity-group options within this room. */
  groups_options?: Record<string, GroupOptions>;
  /**
   * Per-area override of the global room_section_order — reorders this
   * room's entity-group sections without touching other rooms. Same
   * partial-reorder semantics as the global key: listed keys first,
   * then the remaining defaults; unknown keys never drop a section.
   * Unset: inherit the global order.
   */
  room_section_order?: RoomSectionKey[];
  /**
   * Opt this area into the room-mode tile by naming the entity. Unset:
   * auto-detect (exactly one input_select.* whose object_id contains
   * "mode"). The tile renders only when one of the two paths resolves.
   */
  room_mode_entity?: string;
  /**
   * Sticky-lock companion next to the room-mode tile — typically
   * input_boolean.<area>_sticky; while it is on, the room's
   * automations suppress auto mode changes. Renders only when the
   * room-mode tile itself renders.
   */
  room_mode_sticky_entity?: string;
  /**
   * Per-area opt-out of the auto-rendered zone-presence card.
   * Default: true.
   */
  show_zone_presence?: boolean;
  /**
   * Pin this area's room-mode tile into the overview favorites —
   * identical to the tile at the top of the room view (mode picker +
   * sticky-lock companion when configured). Default: false.
   */
  pin_room_mode_to_favorites?: boolean;
  /**
   * Pin this area's zone-presence card into the overview favorites,
   * with the same ≥2-sensor auto-detection as the room view.
   * Default: false.
   */
  pin_zone_presence_to_favorites?: boolean;
  /**
   * Single source of truth for this area's zone-presence card: when
   * set, BOTH the room view's auto-rendered card and the favorites pin
   * use this list verbatim instead of the device-class auto-detect.
   * Entries are strings or the same objects the zone-presence card
   * accepts — useful to surface a few sensors of a sensor-heavy area
   * with consistent icons/colours across every surface.
   */
  presence_entities?: Array<string | PresenceZoneEntry>;
  /**
   * Render this area's first camera as a full-width hero card at the
   * top of the room view (no heading, live view) instead of the camera
   * section. For areas where the camera IS the headline (front door,
   * baby monitor, garage); works best with a single camera per area.
   * Default: false.
   */
  camera_hero?: boolean;
  /**
   * Per-area room-view layout override: provided `sections` replace
   * (append_default: false) or extend (default) the auto-generated
   * layout. Forwarded verbatim — any Lovelace section config is valid.
   * For the one room the automatic layout doesn't fit; other rooms
   * stay auto-generated.
   */
  room_view_overrides?: {
    sections?: unknown[];
    append_default?: boolean;
  };
}

/**
 * Options for one entity group within a room. Hidden/order act on the
 * group's auto-discovered members; `additional` appends extra
 * entities; the names_* lists override the group's show_name per
 * member. Index signature left open for group-specific options.
 */
export interface GroupOptions {
  hidden?: string[];
  order?: string[];
  /** Extra entities to include (used by the badges group). */
  additional?: string[];
  /** Force show_name: true for these members (used by the badges group). */
  names_visible?: string[];
  /** Force show_name: false for these members (used by the badges group). */
  names_hidden?: string[];
  [key: string]: unknown;
}

// ====================================================================
// Tile actions & cover tiles
// ====================================================================

/**
 * A Home Assistant action config ('more-info', 'toggle', 'navigate',
 * 'perform-action', 'url', 'none', …). Kept loose on purpose: the
 * action vocabulary is HA's, and new actions must not require a
 * strategy change.
 */
export type TileActionConfig = Record<string, unknown>;

/**
 * Tap-action overrides for generated tiles. Oriel builds tiles from
 * area/registry discovery; this keeps that discovery while letting the
 * user decide where a tap leads. Most specific wins:
 * entity > area > domain > global. Keys match registry ids
 * (entity_id, area_id, domain) case-sensitively.
 */
export interface TileActionsConfig {
  global?: TileActionConfig;
  by_domain?: Record<string, TileActionConfig>;
  by_area?: Record<string, TileActionConfig>;
  by_entity?: Record<string, TileActionConfig>;
}

/** Secondary line of a generated cover tile. */
export type CoverTileStateContent = 'state' | 'current_position' | 'last_changed';

// ====================================================================
// Presence zones
// ====================================================================

/**
 * One entry in presence_zones[] / presence_entities[]. Mirrors what
 * oriel-zone-presence-card accepts, so the strategy can forward values
 * verbatim; only `entity` is required.
 */
export interface PresenceZoneEntry {
  entity: string;
  name?: string;
  icon?: string;
  color?: string;
  tap_action?: Record<string, unknown>;
  hold_action?: Record<string, unknown>;
  double_tap_action?: Record<string, unknown>;
}

// ====================================================================
// Section-card presentation unions
// ====================================================================
// Both unions are open-ended on purpose: the section-card registry
// (utils/section-card-registry) can register additional HACS cards for
// the weather/energy sections, and new registry entries must not
// require a type update here.

/**
 * Which built-in weather card the weather section renders:
 * - 'forecast_daily' | 'forecast_hourly' | 'forecast_twice_daily' —
 *   HA's weather-forecast card at that granularity
 * - 'tile' — HA's tile card bound to the weather entity
 * - 'none' — omit the built-in card; the section keeps heading + slot
 *   for custom_cards via target_section: 'weather'
 * Plus any card registered for the weather section in the section-card
 * registry (e.g. clock-weather-card, meteoalarm-card).
 */
export type WeatherPresentation =
  | 'forecast_daily'
  | 'forecast_hourly'
  | 'forecast_twice_daily'
  | 'tile'
  | 'none'
  | (string & {});

/**
 * Which energy card the energy section renders:
 * - 'distribution' (default) — HA's built-in energy-distribution card
 * - 'none' — omit the built-in card; section keeps heading + slot
 * Plus any card registered for the energy section in the section-card
 * registry (e.g. power-flow-card-plus, sankey-chart-card).
 */
export type EnergyPresentation = 'distribution' | 'none' | (string & {});

// ====================================================================
// Pollen (PollenWatch integration)
// ====================================================================

/**
 * The species PollenWatch v2 tracks across its data sources — the
 * sensor object_id suffixes (sensor.pollenwatch_open_meteo_grass →
 * 'grass'). The original six-species set is preserved so existing
 * configs keep working unchanged.
 */
export type PollenType =
  | 'alder'
  | 'birch'
  | 'grass'
  | 'mugwort'
  | 'olive'
  | 'ragweed'
  | 'hazel'
  | 'rye'
  | 'plantago'
  | 'urtica'
  | 'nettle_family'
  | 'alternaria'
  | 'ash'
  | 'oak'
  | 'cypress_family'
  | 'plane_tree'
  | 'beech'
  | 'elm'
  | 'carpinus'
  | 'holm_oak'
  | 'chenopodium'
  | 'rumex'
  | 'juglans'
  | 'asteraceae';

/** Every known PollenType, in canonical order. */
export const ALL_POLLEN_TYPES: PollenType[] = [
  'alder',
  'birch',
  'grass',
  'mugwort',
  'olive',
  'ragweed',
  'hazel',
  'rye',
  'plantago',
  'urtica',
  'nettle_family',
  'alternaria',
  'ash',
  'oak',
  'cypress_family',
  'plane_tree',
  'beech',
  'elm',
  'carpinus',
  'holm_oak',
  'chenopodium',
  'rumex',
  'juglans',
  'asteraceae',
];

/**
 * PollenWatch sub-source. 'analytics' (default) is the cross-source
 * consensus enum — clean severity colouring without per-source scale
 * gymnastics. The raw sources surface each provider's own measurement
 * scale instead.
 */
export type PollenSource =
  | 'analytics'
  | 'open_meteo'
  | 'polleninformation'
  | 'dwd'
  | 'meteoswiss'
  | 'epin'
  | 'google';

/** Every known PollenSource, in canonical order. */
export const ALL_POLLEN_SOURCES: PollenSource[] = [
  'analytics',
  'open_meteo',
  'polleninformation',
  'dwd',
  'meteoswiss',
  'epin',
  'google',
];

/** Visual layout of the pollen sub-card. */
export type PollenPresentation =
  | 'consensus_tiles'
  | 'severity_chips'
  | 'raw_grid';

// ====================================================================
// Weather sensors
// ====================================================================

/**
 * One inline sensor of the weather section's header row, rendered as
 * icon + value (+ optional unit) via a text-only markdown card. The
 * value is read through a template, so the entity's live state is used.
 */
export interface WeatherSensorConfig {
  /** Entity id, e.g. sensor.outdoor_temperature. Required. */
  entity: string;
  /** MDI icon shown before the value. Default: mdi:gauge. */
  icon?: string;
  /** Unit appended to the value, e.g. "°C" or "km/h". */
  unit?: string;
  /** Round the numeric value to N decimals; omit to show the raw state. */
  round?: number;
  /**
   * Show this row only while the rule holds (upstream 394) — the same
   * vocabulary sections use: entity/state, role, time window, mode, any/all.
   * Unset: always shown.
   */
  visibility?: import('../utils/visibility').VisibilityRule;
}

// ====================================================================
// Custom content
// ====================================================================
// Four user-authored config carriers: views, badges, cards, sections.
// They share one convention:
//
// - `yaml`       — the raw YAML string as entered in the editor.
// - `parsed_config` — the parsed/hand-authored config the render path
//   consumes.
// - `card` / `config` — render-time aliases of parsed_config,
//   backfilled into it at strategy entry (parsed_config wins when
//   several are set). A hand-authoring convenience; the GUI editor
//   canonicalizes to parsed_config on save.
// - `_yaml_error` — the YAML parse error message, if any. A yaml
//   STRING is editor-only and is NOT parsed at render.
//
// The parsed shapes are kept as opaque records on purpose: they are
// verbatim pass-throughs of arbitrary user YAML, not schemas the
// strategy interprets.
// ====================================================================

export interface CustomView {
  /** View title shown in the navigation. */
  title?: string;
  /** URL path of the view. */
  path?: string;
  /** MDI icon for the view tab. */
  icon?: string;
  /**
   * Path of a generated view to place this one directly after (upstream 377).
   * Unset, or naming a view that does not exist, appends it at the end — which
   * is where every custom view went before this option existed.
   */
  after_view?: string;
  yaml?: string;
  /** Parsed Lovelace view config (generated from yaml). */
  parsed_config?: Record<string, any> | null;
  card?: Record<string, any> | null;
  config?: Record<string, any> | null;
  _yaml_error?: string;
  /**
   * Reference mode: url_path of another Lovelace dashboard. With
   * ref_view set, the view resolves live via the lovelace/config WS
   * command instead of parsed_config, so edits to the source
   * dashboard propagate without re-pasting YAML.
   */
  ref_dashboard?: string;
  /** Reference mode: path (or numeric index) of the view within ref_dashboard. */
  ref_view?: string;
}

export interface CustomBadge {
  /**
   * Render inside that area's room view header instead of the dashboard
   * header (upstream 538). Unset: the dashboard header, as before.
   */
  target_area?: string;
  yaml?: string;
  /** Parsed Lovelace badge config (generated from yaml). */
  parsed_config?: Record<string, any> | null;
  card?: Record<string, any> | null;
  config?: Record<string, any> | null;
  _yaml_error?: string;
}

export interface CustomCard {
  /** Optional title shown as heading above the card. */
  title?: string;
  /**
   * Where the card appears. Accepts built-in SectionKeys OR a
   * custom_sections[].key. Default: 'custom_cards'.
   */
  target_section?: SectionKey | string;
  /**
   * Render inside that area's room view instead of an overview
   * section; overrides target_section when set.
   */
  target_area?: string;
  /**
   * Where inside the target section the card lands (upstream 514).
   * `bottom` (default) appends after the section's generated cards;
   * `top` places it directly under the section's heading, above them.
   */
  position?: 'top' | 'bottom';
  yaml?: string;
  /** Parsed Lovelace card config (generated from yaml). */
  parsed_config?: Record<string, any> | null;
  card?: Record<string, any> | null;
  config?: Record<string, any> | null;
  _yaml_error?: string;
}

/**
 * A user-declared section rendered alongside the built-ins: its `key`
 * is a valid sections_order entry and a valid custom_cards
 * target_section; the section auto-hides when its card list is empty.
 *
 * The yaml may be EITHER a plain card list or a COMPLETE section
 * config (type: grid + cards: … — what HA's raw section editor shows),
 * including section-level fields like column_span and visibility.
 */
export interface CustomSection {
  /** Required unique key; must not collide with a built-in SectionKey. */
  key: string;
  /** Heading text at the top of the section. */
  heading?: string;
  /** Optional MDI icon for the heading. */
  icon?: string;
  yaml?: string;
  /**
   * Parsed config: a card array (legacy shape) or a full section
   * object (when the yaml carried cards:).
   */
  parsed_config?: Record<string, any>[] | Record<string, any> | null;
  card?: Record<string, any> | Record<string, any>[] | null;
  config?: Record<string, any> | Record<string, any>[] | null;
  _yaml_error?: string;
}

// ====================================================================
// Per-area entity collections
// ====================================================================

/**
 * The entity ids discovered for one area, grouped by domain/role.
 * The named collections are the room view's fixed vocabulary; the open
 * index signature admits further domain buckets without a type change
 * (values are always entity-id lists).
 */
export interface RoomEntities {
  lights: string[];
  covers: string[];
  /** Curtain-style covers (position/tilt modelled as cover classes). */
  covers_curtain: string[];
  /** Window-style covers (open/close blinds). */
  covers_window: string[];
  scenes: string[];
  climate: string[];
  media_player: string[];
  vacuum: string[];
  fan: string[];
  /** Humidifier + dehumidifier devices. */
  humidifier: string[];
  /** Valve domain — irrigation, gas, water shutoff. */
  valve: string[];
  /** Water heater domain — boilers, heat pumps. */
  water_heater: string[];
  /** Siren domain — actionable alarm/output devices. */
  siren: string[];
  /**
   * `button` and `input_button` entities (upstream 535). A button has no
   * state to tile as a control, but it is still something you press — a
   * scene-like action living in the room it belongs to.
   */
  buttons: string[];
  switches: string[];
  locks: string[];
  automations: string[];
  scripts: string[];
  cameras: string[];
  [key: string]: string[];
}

/**
 * Sensor entity ids discovered for one area, keyed by device_class /
 * measurement role (air quality, contacts, environment, battery).
 */
export interface SensorEntities {
  temperature: string[];
  humidity: string[];
  pm1: string[];
  pm25: string[];
  pm10: string[];
  radon: string[];
  co2: string[];
  voc: string[];
  motion: string[];
  occupancy: string[];
  illuminance: string[];
  absolute_humidity: string[];
  soil_moisture: string[];
  battery: string[];
  window: string[];
  door: string[];
  smoke: string[];
  leak: string[];
  gas: string[];
}

// ====================================================================
// People & summaries
// ====================================================================

/** One person as shown in the overview's person badges. */
export interface PersonData {
  entity_id: string;
  name: string;
  state: string;
  /** True when the person's state counts as "home". */
  isHome: boolean;
}

/** The five summary tile kinds (and summary views). */
export type SummaryType = 'lights' | 'covers' | 'security' | 'batteries' | 'climate' | 'switches';

// ====================================================================
// Resolved render structures
// ====================================================================
// What the strategies derive from the registries at generate() time:
// an area enriched with floor facts and its discovered entity
// collections, and floors as grouping headers over those areas.

/** One area, enriched for rendering: registry entry + floor facts + discoveries. */
export interface ResolvedArea {
  area_id: string;
  name: string;
  icon: string | null;
  floor_id: string | null;
  /** Name of the floor, resolved from the floor registry; null when arealess. */
  floor_name: string | null;
  floor_level: number | null;
  /** Entity ids by domain/role (see RoomEntities). */
  entities: RoomEntities;
  /** Sensor ids by device_class (see SensorEntities). */
  sensors: SensorEntities;
  /** Area's climate control entities, when configured. */
  temperature_entity_id: string | null;
  humidity_entity_id: string | null;
}

/** A floor header with its areas, for floor-grouped views. */
export interface FloorGroup {
  /** null groups the floor-less areas. */
  floor_id: string | null;
  floor_name: string;
  floor_level: number | null;
  floor_icon: string | null;
  areas: ResolvedArea[];
}

// ====================================================================
// Emitted dashboard shapes
// ====================================================================
// A structural mirror of what the strategy emits per view, stated with
// the strategy's own vocabulary. The runtime emit type is LovelaceConfig
// (types/lovelace); these describe the same payload at the strategy
// API level.

export interface StrategyViewConfig {
  title?: string;
  path?: string;
  icon?: string;
  /** View layout kind — 'sections' for every generated view. */
  type?: string;
  subview?: boolean;
  max_columns?: number;
  dense_section_placement?: boolean;
  badges?: LovelaceBadgeConfig[];
  header?: LovelaceViewHeaderConfig;
  sections?: LovelaceSectionConfig[];
  cards?: LovelaceCardConfig[];
  strategy?: LovelaceStrategyConfig;
}
