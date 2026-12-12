// Overview view strategy: assembles the home view from the section
// builders, the configured section order, and the optional extras
// (routines, notifications, pop-ups, plugin sections, header badges).
// Registered as `ll-strategy-view-oriel-overview`; the dashboard entry
// point and the tests reach it only through that tag and `generate`.

import type { HomeAssistant } from '../types/homeassistant';
import type { OrielConfig, CustomCard, CustomSection } from '../types/strategy';
import { DEFAULT_SECTIONS_ORDER } from '../types/strategy';
import type {
  LovelaceViewConfig,
  LovelaceSectionConfig,
  LovelaceBadgeConfig,
  LovelaceCardConfig,
} from '../types/lovelace';
import { Registry } from '../Registry';
import type { RegistryReader } from '../Registry';
import { collectPersons, findWeatherEntity } from '../utils/entity-filter';
import { getVisibleAreas } from '../utils/name-utils';
import { createPersonBadges } from '../utils/badge-builder';
import {
  buildOverviewSection,
  overviewSectionContext,
  OVERVIEW_SECTION_KEYS,
  STRATEGY_SECTION_KEYS,
} from '../sections/overview-section-builders';
import { createAreasSection } from '../sections/AreasSection';
import { createWeatherSection, createEnergySection } from '../sections/WeatherEnergySection';
import { createPlantsSection } from '../sections/PlantsSection';
import { createAgendaSection } from '../sections/AgendaSection';
import { createTodosSection } from '../sections/TodosSection';
import { hideCompletedTodoItems } from '../utils/todo-card-options';
import { createPersonsSection } from '../sections/PersonsSection';
import { createVacuumsSection } from '../sections/VacuumsSection';
import { createMaintenanceSection } from '../sections/MaintenanceSection';
import { createPresenceZonesSection } from '../sections/PresenceZonesSection';
import { createOverviewView } from '../utils/view-builder';
import { collectStaleSensors, staleThresholdMs } from '../utils/staleness';
import { timeStart, timeEnd, debugLog } from '../utils/debug';
import { localize } from '../utils/localize';
import { applyTileActions } from '../utils/tile-actions';

/**
 * Keys a user may put in `sections_order` beyond the custom sections
 * they define. Seeded from the default order so the whitelist and the
 * default can never drift apart.
 */
const BUILTIN_SECTION_KEYS = new Set<string>(DEFAULT_SECTIONS_ORDER);

/** A parsed card entry only survives when it carries a string `type`. */
function carriesCardType(entry: unknown): entry is LovelaceCardConfig {
  return typeof (entry as { type?: unknown } | null)?.type === 'string';
}

/**
 * Clean a user-supplied section order: keep known keys once, in the
 * order given, then append whatever the user left out — built-ins in
 * their default order, then custom sections in declaration order.
 */
function normalizeSectionsOrder(order: string[], customSectionKeys: string[]): string[] {
  const allowed = new Set<string>([...BUILTIN_SECTION_KEYS, ...customSectionKeys]);
  const placed = new Set<string>();
  const cleaned: string[] = [];

  const appendOnce = (key: string): void => {
    if (placed.has(key)) return;
    placed.add(key);
    cleaned.push(key);
  };

  for (const key of order) {
    if (allowed.has(key)) appendOnce(key);
  }
  for (const key of DEFAULT_SECTIONS_ORDER) appendOnce(key);
  for (const key of customSectionKeys) appendOnce(key);
  return cleaned;
}

/**
 * Conditions a card already gates itself with, read back so a heading
 * generated next to it can hide together with the card. Handles the
 * conditional-card wrapper and an explicit `visibility` block; plain
 * cards yield undefined.
 */
function inheritVisibilityFromCard(parsedConfig: unknown): unknown[] | undefined {
  if (!parsedConfig || typeof parsedConfig !== 'object') return undefined;
  const parsed = parsedConfig as { type?: string; conditions?: unknown; visibility?: unknown };
  if (parsed.type === 'conditional' && Array.isArray(parsed.conditions)) return parsed.conditions;
  if (Array.isArray(parsed.visibility)) return parsed.visibility;
  return undefined;
}

/**
 * Turn one user-declared custom section into a Lovelace section, or
 * null when nothing renderable remains. Two accepted shapes: a full
 * section object (anything with a `cards` list passes its other keys
 * through untouched) and a bare card list, which gets a heading card
 * synthesised from the section's heading/icon when present.
 */
function buildCustomSection(section: CustomSection): LovelaceSectionConfig | null {
  const parsed = section.parsed_config;

  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const sectionShape = parsed as Record<string, unknown>;
    // A native section strategy builds its own cards — there is no `cards` list
    // to validate, and rewriting its keys would break it (upstream 543). It is
    // passed through exactly as written; if the frontend does not know the
    // strategy type, that is the user's configuration to see failing, not ours
    // to silently drop.
    const strategy = sectionShape.strategy;
    if (strategy && typeof strategy === 'object' && !Array.isArray(strategy)) {
      return { ...sectionShape } as unknown as LovelaceSectionConfig;
    }
    if (!Array.isArray(sectionShape.cards)) return null;
    const usableCards = (sectionShape.cards as unknown[]).filter(carriesCardType);
    if (usableCards.length === 0) return null;
    return {
      type: 'grid',
      ...sectionShape,
      cards: usableCards,
    } as LovelaceSectionConfig;
  }

  if (!Array.isArray(parsed) || parsed.length === 0) return null;
  // A single strategy object that an older editor version wrapped in a list —
  // accepted here too, so a saved config keeps working after the upgrade.
  const only = parsed.length === 1 ? (parsed[0] as Record<string, unknown> | null) : null;
  if (only && typeof only === 'object' && only.strategy && typeof only.strategy === 'object') {
    return { ...only } as unknown as LovelaceSectionConfig;
  }
  const usableCards = parsed.filter(carriesCardType);
  if (usableCards.length === 0) return null;

  const cards: LovelaceCardConfig[] = [];
  if (section.heading) {
    cards.push({
      type: 'heading',
      heading: section.heading,
      heading_style: 'title',
      ...(section.icon ? { icon: section.icon } : {}),
    });
  }
  cards.push(...usableCards);
  return { type: 'grid', cards };
}

/**
 * Render loose custom cards to bare card configs (no section wrapper)
 * for appending into a section built elsewhere. A list-shaped
 * `parsed_config` contributes its typed entries directly; a single
 * card object gets a subtitle heading from `title` when set, carrying
 * over any self-visibility conditions so the heading hides with it.
 */
function renderCustomCards(cards: CustomCard[]): LovelaceCardConfig[] {
  const rendered: LovelaceCardConfig[] = [];
  for (const card of cards) {
    if (!card.parsed_config) continue;
    if (Array.isArray(card.parsed_config)) {
      rendered.push(...card.parsed_config.filter(carriesCardType));
      continue;
    }
    if (card.title) {
      const headingCard: LovelaceCardConfig = {
        type: 'heading',
        heading: card.title,
        heading_style: 'subtitle',
      };
      const inherited = inheritVisibilityFromCard(card.parsed_config);
      if (inherited) (headingCard as { visibility?: unknown }).visibility = inherited;
      rendered.push(headingCard);
    }
    rendered.push(card.parsed_config as LovelaceCardConfig);
  }
  return rendered;
}

/**
 * Apply the dashboard-level to-do card options to a finished section. Keeping
 * this outside the section builder is deliberate: the builder emits HA's card
 * unchanged and knows nothing about which of its options the dashboard turns on
 * (upstream 443).
 */
function withTodoCardOptions(
  section: LovelaceSectionConfig | null,
  config: OrielConfig
): LovelaceSectionConfig | null {
  if (!section) return null;
  return config.todos_hide_completed === true ? hideCompletedTodoItems(section) : section;
}

/**
 * The HA-native visibility condition for one section, when the rule maps 1:1.
 *
 * `section_visibility` entries are `{entity, state}` — exactly HA's
 * `{condition: 'state', entity, state}`. Anything else (role, time window, mode,
 * `any`/`all`) has no native equivalent and stays a generate-time decision.
 */
function nativeVisibilityCondition(
  config: OrielConfig,
  key: string
): Record<string, unknown> | null {
  const rule = (config.section_visibility as Record<string, unknown> | undefined)?.[key] as
    | { entity?: unknown; state?: unknown }
    | undefined;
  if (!rule || typeof rule !== 'object') return null;
  if (Object.keys(rule).length !== 2) return null;
  if (typeof rule.entity !== 'string' || typeof rule.state !== 'string') return null;
  return { condition: 'state', entity: rule.entity, state: rule.state };
}

/** Bucket custom cards by the section key they target, preserving order. */
function groupCardsBySectionTarget(cards: CustomCard[]): Map<string, CustomCard[]> {
  const byTarget = new Map<string, CustomCard[]>();
  for (const card of cards) {
    const target = card.target_section || 'custom_cards';
    const bucket = byTarget.get(target);
    if (bucket) bucket.push(card);
    else byTarget.set(target, [card]);
  }
  return byTarget;
}

interface CustomSectionEntry {
  key: string;
  section: LovelaceSectionConfig | null;
}

/**
 * Validate declared custom sections and build each one. Keys must be
 * non-empty strings, must not shadow a built-in, and the first entry
 * wins a duplicate. Entries that build to null stay in the list so
 * their key still positions in the order (and cards aimed at them can
 * be rescued as orphans during assembly).
 */
function collectCustomSectionEntries(declared: CustomSection[]): CustomSectionEntry[] {
  const entries: CustomSectionEntry[] = [];
  const claimedKeys = new Set<string>();
  for (const candidate of declared) {
    if (!candidate.key || typeof candidate.key !== 'string') continue;
    if (BUILTIN_SECTION_KEYS.has(candidate.key)) continue;
    if (claimedKeys.has(candidate.key)) continue;
    claimedKeys.add(candidate.key);
    entries.push({ key: candidate.key, section: buildCustomSection(candidate) });
  }
  return entries;
}

/** Explicitly configured weather entity if it exists here, else discovery. */
function weatherEntityForOverview(
  registry: RegistryReader,
  dashboardConfig: OrielConfig,
  hass: HomeAssistant
): string | null | undefined {
  const configured = dashboardConfig.weather_entity;
  return configured && hass.states[configured] ? configured : findWeatherEntity(registry, hass);
}

/**
 * The `sections_order` override for the current house mode, when one
 * is configured. State and config keys compare after lower-casing and
 * folding runs of space/underscore/dash to a single underscore, so
 * "At Home" matches an `at_home` key. No match means no override.
 */
function sectionOrderForCurrentMode(dashboardConfig: OrielConfig, hass: HomeAssistant): string[] | undefined {
  const modeMap = dashboardConfig.sections_order_by_mode;
  const houseModeEntity = dashboardConfig.house_mode_entity;
  if (!modeMap || !houseModeEntity) return undefined;
  const currentState = hass.states[houseModeEntity]?.state;
  if (typeof currentState !== 'string') return undefined;

  const fold = (value: string): string => value.toLowerCase().replace(/[\s_-]+/g, '_');
  const wanted = fold(currentState);
  for (const [key, order] of Object.entries(modeMap)) {
    if (fold(key) === wanted) return order;
  }
  return undefined;
}

interface AssembledOverviewSections {
  ordered: LovelaceSectionConfig[];
  orphanedCards: LovelaceCardConfig[];
}

/**
 * Walk the cleaned order and collect the sections that built and pass
 * visibility. Cards assigned to a section are appended to the last
 * section that section contributed; cards assigned to a section that
 * did not build are returned as orphans for the caller to rescue.
 * Sections hidden by a visibility rule keep their cards hidden too.
 */
function assembleSectionsInOrder(args: {
  sectionMap: Map<string, LovelaceSectionConfig | LovelaceSectionConfig[] | null>;
  order: string[];
  isSectionVisible: (key: string) => boolean;
  cardsBySection: Map<string, CustomCard[]>;
}): AssembledOverviewSections {
  const ordered: LovelaceSectionConfig[] = [];
  const orphanedCards: LovelaceCardConfig[] = [];

  for (const key of args.order) {
    if (!args.isSectionVisible(key)) continue;
    const built = args.sectionMap.get(key);
    if (!built) {
      if (key !== 'custom_cards') {
        const assigned = args.cardsBySection.get(key);
        if (assigned && assigned.length > 0) {
          orphanedCards.push(...renderCustomCards(assigned));
        }
      }
      continue;
    }

    if (Array.isArray(built)) ordered.push(...built);
    else ordered.push(built);

    if (key === 'custom_cards') continue;
    const assigned = args.cardsBySection.get(key);
    if (!assigned || assigned.length === 0) continue;
    const bottomCards = renderCustomCards(assigned.filter((card) => card.position !== 'top'));
    const topCards = renderCustomCards(assigned.filter((card) => card.position === 'top'));
    const receivingSection = ordered[ordered.length - 1];
    if (!receivingSection?.cards) continue;
    if (bottomCards.length > 0) receivingSection.cards.push(...bottomCards);
    if (topCards.length > 0) {
      // Directly under the heading, above the generated cards. Sections that
      // start with headings keep them first: an inserted card above its own
      // section title would read as belonging to the previous section.
      const cards = receivingSection.cards;
      let index = 0;
      while (index < cards.length && cards[index]?.type === 'heading') index++;
      cards.splice(index, 0, ...topCards);
    }
  }

  return { ordered, orphanedCards };
}

/**
 * Park cards whose target section never rendered: append them to the
 * custom-cards section when that section made it into the layout,
 * otherwise give them a plain grid section at the end.
 */
function settleOrphanedCustomCards(
  ordered: LovelaceSectionConfig[],
  orphanedCards: LovelaceCardConfig[],
  customCardsSection: LovelaceSectionConfig | null
): void {
  if (orphanedCards.length === 0) return;
  const renderedCustomSection = customCardsSection && ordered.includes(customCardsSection) ? customCardsSection : null;
  if (renderedCustomSection?.cards) {
    renderedCustomSection.cards.push(...orphanedCards);
  } else {
    ordered.push({ type: 'grid', cards: orphanedCards });
  }
}

/**
 * Wrap every card past the first few sections in a lazy-mount card so
 * off-screen sections defer until scrolled near. Heading cards stay
 * eager — deferring them would leave a visible stub. Mutates the
 * sections in place; disabled by `lazy_sections: false`.
 */
function deferLateSections(ordered: LovelaceSectionConfig[], dashboardConfig: OrielConfig): void {
  if (dashboardConfig.lazy_sections === false) return;
  const eagerCount = dashboardConfig.lazy_sections_threshold ?? 3;
  if (ordered.length <= eagerCount) return;
  for (let index = eagerCount; index < ordered.length; index++) {
    const section = ordered[index];
    if (!section?.cards) continue;
    section.cards = section.cards.map((card) =>
      card.type === 'heading' ? card : ({ type: 'custom:oriel-lazy-card', card } as LovelaceCardConfig)
    );
  }
}

/** Routines section (scenes + scripts card) when opted in, else null. */
function routinesSection(dashboardConfig: OrielConfig): LovelaceSectionConfig | null {
  if (dashboardConfig.show_routines_section !== true) return null;
  return {
    type: 'grid',
    cards: [
      {
        type: 'heading',
        heading: localize('sections.routines') || 'Routines',
        heading_style: 'title',
        icon: 'mdi:script-text-play',
      },
      {
        type: 'custom:oriel-routines-card',
        max: dashboardConfig.routines_max ?? 8,
        grid_options: { columns: 'full', rows: 'auto' },
      } as LovelaceCardConfig,
    ],
  };
}

/**
 * Notification banner section for the configured trigger entities.
 * Section visibility mirrors the triggers (any one active shows the
 * banner): a lone condition goes in bare, several need an `or`
 * wrapper because visibility conditions are AND-ed.
 */
function notificationSection(dashboardConfig: OrielConfig): LovelaceSectionConfig | null {
  const triggers = dashboardConfig.notification_triggers;
  if (!Array.isArray(triggers) || triggers.length === 0) return null;
  const stateConditions = triggers.map((trigger) => ({
    condition: 'state',
    entity: trigger.entity,
    state: trigger.active_state ?? 'on',
  }));
  const visibility =
    stateConditions.length === 1 ? stateConditions : [{ condition: 'or', conditions: stateConditions }];
  return {
    type: 'grid',
    column_span: 4,
    visibility,
    cards: [
      {
        type: 'custom:oriel-notification-card',
        triggers,
        grid_options: { columns: 'full', rows: 'auto' },
      } as LovelaceCardConfig,
    ],
  };
}

/**
 * Bubble Card pop-up section for the overview when drawers are
 * enabled and the integration is loaded; null otherwise. Candidates
 * run through the registry exclusion pipeline so hidden entities get
 * no drawer.
 */
async function bubblePopupSectionForOverview(
  registry: RegistryReader,
  dashboardConfig: OrielConfig,
  hass: HomeAssistant
): Promise<LovelaceSectionConfig | null> {
  if (dashboardConfig.use_bubble_drawers !== true) return null;
  const { isBubbleCardInstalled, buildBubblePopupSection, collectBubbleCandidates } =
    await import('../utils/bubble-integration');
  if (!isBubbleCardInstalled()) return null;
  const candidates = collectBubbleCandidates(hass, (id) => registry.isEntityExcluded(id));
  return buildBubblePopupSection(candidates, hass);
}

interface PluginOverviewContributions {
  sections: LovelaceSectionConfig[];
  badges: LovelaceBadgeConfig[];
}

/**
 * Sections and badges contributed by registered plugins. A failure to
 * load the extension registry is logged and yields nothing, so a
 * broken plugin surface never takes the overview down with it.
 */
async function pluginOverviewContributions(
  dashboardConfig: OrielConfig,
  hass: HomeAssistant
): Promise<PluginOverviewContributions> {
  const contributions: PluginOverviewContributions = { sections: [], badges: [] };
  try {
    const { buildExtensionSections, buildExtensionBadges } = await import('../extension/registry');
    contributions.sections.push(...(await buildExtensionSections({ hass, dashboardConfig })));
    contributions.badges.push(...(await buildExtensionBadges({ hass, dashboardConfig })));
  } catch (err) {
    debugLog('extension registry import failed', err);
  }
  return contributions;
}

/**
 * Every opt-in header badge except person badges (computed by the
 * caller) and plugin badges (appended last by the caller), returned
 * in the order they appear in the header.
 */
function buildConfiguredHeaderBadges(
  registry: RegistryReader,
  dashboardConfig: OrielConfig,
  hass: HomeAssistant
): LovelaceBadgeConfig[] {
  const customBadges = (dashboardConfig.custom_badges || [])
    .filter((badge) => badge.parsed_config)
    .map((badge) => badge.parsed_config as LovelaceBadgeConfig);

  const powerBadges: LovelaceBadgeConfig[] = [];
  const powerEntity = dashboardConfig.power_badge_entity;
  if (powerEntity && hass.states[powerEntity]) {
    powerBadges.push({
      type: 'entity',
      entity: powerEntity,
      show_name: false,
      color: 'orange',
    });
  }

  const alertBadges: LovelaceBadgeConfig[] = [];
  if (dashboardConfig.show_unavailable_alert_badge === true) {
    let unavailableCount = 0;
    let firstUnavailableId: string | undefined;
    for (const [entityId, state] of Object.entries(hass.states)) {
      if (state.state !== 'unavailable') continue;
      if (registry.isExcludedByLabel(entityId)) continue;
      if (registry.isHiddenByConfig(entityId)) continue;
      if (registry.getEntity(entityId)?.hidden) continue;
      if (!firstUnavailableId) firstUnavailableId = entityId;
      unavailableCount++;
    }
    if (unavailableCount > 0 && firstUnavailableId) {
      alertBadges.push({
        type: 'entity',
        entity: firstUnavailableId,
        name: String(unavailableCount),
        icon: 'mdi:alert-circle-outline',
        color: 'red',
        show_state: false,
      });
    }
  }

  if (dashboardConfig.show_staleness_alert_badge === true) {
    const { count, sampleId } = collectStaleSensors(registry, hass, staleThresholdMs(dashboardConfig));
    if (count > 0 && sampleId) {
      alertBadges.push({
        type: 'entity',
        entity: sampleId,
        name: String(count),
        icon: 'mdi:clock-alert-outline',
        color: 'orange',
        show_state: false,
      });
    }
  }

  const nowPlayingBadges: LovelaceBadgeConfig[] = [];
  if (dashboardConfig.show_now_playing_badge === true) {
    const playingId = registry.getVisibleEntityIdsForDomain('media_player').find((id) => {
      const state = Reflect.get(hass.states as Record<string, unknown>, id) as { state?: string } | undefined;
      return state?.state === 'playing';
    });
    if (playingId) {
      nowPlayingBadges.push({
        type: 'entity',
        entity: playingId,
        icon: 'mdi:play-circle',
        color: 'green',
        show_state: false,
        tap_action: { action: 'more-info' },
      });
    }
  }

  const updateBadges: LovelaceBadgeConfig[] = [];
  if (dashboardConfig.show_updates_badge === true) {
    let pendingCount = 0;
    let firstPendingId: string | undefined;
    for (const id of registry.getUpdateEntityIds()) {
      const state = Reflect.get(hass.states as Record<string, unknown>, id) as { state?: string } | undefined;
      if (state?.state === 'on') {
        pendingCount++;
        if (!firstPendingId) firstPendingId = id;
      }
    }
    if (pendingCount > 0 && firstPendingId) {
      updateBadges.push({
        type: 'entity',
        entity: firstPendingId,
        name: String(pendingCount),
        icon: 'mdi:update',
        color: 'orange',
        show_state: false,
        tap_action: { action: 'navigate', navigation_path: '/config/updates' },
      });
    }
  }

  const houseModeBadges: LovelaceBadgeConfig[] = [];
  const houseModeEntity = dashboardConfig.house_mode_entity;
  if (houseModeEntity && Reflect.get(hass.states as Record<string, unknown>, houseModeEntity)) {
    houseModeBadges.push({
      type: 'entity',
      entity: houseModeEntity,
      show_name: false,
      show_state: true,
      icon: dashboardConfig.house_mode_icon || 'mdi:home-account',
      color: 'accent',
      tap_action: { action: 'more-info' },
    });
  }

  const sunBadges: LovelaceBadgeConfig[] = [];
  const sunState = Reflect.get(hass.states as Record<string, unknown>, 'sun.sun') as { state?: string } | undefined;
  if (dashboardConfig.show_sun_badge === true && sunState) {
    const sunUp = sunState.state === 'above_horizon';
    sunBadges.push({
      type: 'entity',
      entity: 'sun.sun',
      name: '',
      icon: sunUp ? 'mdi:weather-sunset-down' : 'mdi:weather-sunset-up',
      color: sunUp ? 'amber' : 'indigo',
      tap_action: { action: 'more-info' },
    });
  }

  return [
    ...houseModeBadges,
    ...powerBadges,
    ...alertBadges,
    ...nowPlayingBadges,
    ...updateBadges,
    ...sunBadges,
    ...customBadges,
  ];
}

interface OverviewViewStrategyParams {
  dashboardConfig?: OrielConfig;
}

class OrielViewOverview extends HTMLElement {
  static async generate(config: OverviewViewStrategyParams, hass: HomeAssistant): Promise<LovelaceViewConfig> {
    timeStart('overview-generate');
    const dashboardConfig: OrielConfig = config.dashboardConfig || {};

    Registry.initialize(hass, dashboardConfig);
    const registry = Registry.reader();

    // Areas the user may navigate to: visible, sorted, and not hidden
    // by a room-visibility rule (a card into a hidden view is a dead end).
    const { getRoomVisibilityChecker } = await import('../utils/visibility');
    const roomVisible = getRoomVisibilityChecker(dashboardConfig, hass);
    const visibleAreas = getVisibleAreas(
      registry.areas,
      dashboardConfig.areas_display,
      dashboardConfig.use_default_area_sort
    ).filter((area) => roomVisible(area.area_id));

    const persons = collectPersons(registry, hass, dashboardConfig);
    const weatherEntity = weatherEntityForOverview(registry, dashboardConfig, hass);

    const showPersonBadges = dashboardConfig.show_person_badges !== false;
    const personBadgeLayout = dashboardConfig.person_badge_layout || 'with_state';
    const personBadges = showPersonBadges ? createPersonBadges(persons, hass, personBadgeLayout) : [];

    const showWeather = dashboardConfig.show_weather !== false;
    const showEnergy = dashboardConfig.show_energy !== false;
    const showSearchCard = dashboardConfig.show_search_card === true;
    const groupByFloors = dashboardConfig.group_by_floors === true;

    const customCardsBySection = groupCardsBySectionTarget(dashboardConfig.custom_cards || []);
    const hiddenHeadings = new Set(dashboardConfig.hidden_section_headings || []);

    const customSections = collectCustomSectionEntries(dashboardConfig.custom_sections || []);
    const customSectionKeys = customSections.map((entry) => entry.key);

    // One builder, two callers: this view and the section strategy element
    // (audit P2.9). Nothing about the sections themselves lives here any more.
    const sectionCtx = overviewSectionContext(hass, dashboardConfig, {
      visibleAreas,
      topCards: renderCustomCards(customCardsBySection.get('overview_top') || []),
      summariesCards: renderCustomCards(customCardsBySection.get('summaries') || []),
      customCardsForSection: customCardsBySection.get('custom_cards') || [],
    });
    const sectionMap = new Map<string, LovelaceSectionConfig | LovelaceSectionConfig[] | null>();
    // Rules that map 1:1 onto HA's own visibility condition are handed to HA
    // instead of being resolved here (audit P1.7): the section then appears and
    // disappears live, on the entity's state, without a regenerate.
    const nativeVisibility = new Map<string, Array<Record<string, unknown>>>();
    for (const key of OVERVIEW_SECTION_KEYS) {
      const built = buildOverviewSection(key, sectionCtx);
      const condition = nativeVisibilityCondition(dashboardConfig, key);
      if (condition && built) {
        nativeVisibility.set(key, [condition]);
      }
      // Section-level theme/background (audit P1.5): HA owns both, so the value
      // is passed through untouched rather than interpreted here.
      const theme = dashboardConfig.section_theme?.[key];
      const background = dashboardConfig.section_background?.[key];
      if (built) {
        for (const section of Array.isArray(built) ? built : [built]) {
          if (condition) (section as { visibility?: unknown[] }).visibility = [condition];
          if (theme) (section as { theme?: string }).theme = theme;
          if (background) (section as { background?: unknown }).background = background;
        }
      }
      sectionMap.set(key, built);
    }

    // Opt-in: hand the single-section blocks to HA as section strategies
    // (audit P2.9). The section is built first and only replaced when it would
    // render, so "switched off" and "no entities" still drop out here rather
    // than becoming an empty slot HA keeps forever.
    if (dashboardConfig.overview_section_strategies === true) {
      for (const key of STRATEGY_SECTION_KEYS) {
        const built = sectionMap.get(key);
        if (!built || Array.isArray(built)) continue;
        sectionMap.set(key, {
          strategy: { type: 'custom:oriel-overview', section: key, dashboardConfig },
        } as unknown as LovelaceSectionConfig);
      }
    }

    const customCardsSection =
      (sectionMap.get('custom_cards') as LovelaceSectionConfig | null) ?? null;

    for (const { key, section } of customSections) {
      sectionMap.set(key, section);
    }

    const modeOrder = sectionOrderForCurrentMode(dashboardConfig, hass);
    const sectionsOrder = normalizeSectionsOrder(
      modeOrder ?? dashboardConfig.sections_order ?? DEFAULT_SECTIONS_ORDER,
      customSectionKeys
    );

    const { getSectionVisibilityChecker } = await import('../utils/visibility');
    const generateTimeVisible = getSectionVisibilityChecker(dashboardConfig, hass);
    // A section whose rule HA can evaluate itself is never dropped here: dropping
    // it would mean it could only come back on a regenerate (audit P1.7).
    const sectionVisible = (key: string): boolean =>
      nativeVisibility.has(key) ? true : generateTimeVisible(key);

    const { ordered: overviewSections, orphanedCards } = assembleSectionsInOrder({
      sectionMap,
      order: sectionsOrder,
      isSectionVisible: sectionVisible,
      cardsBySection: customCardsBySection,
    });
    settleOrphanedCustomCards(overviewSections, orphanedCards, customCardsSection);

    // Order matters below: late sections are wrapped first, then the
    // append-only extras land after them unwrapped, and the
    // notification banner goes to the very front.
    deferLateSections(overviewSections, dashboardConfig);

    const routines = routinesSection(dashboardConfig);
    if (routines) overviewSections.push(routines);

    const notification = notificationSection(dashboardConfig);
    if (notification) overviewSections.unshift(notification);

    const bubblePopups = await bubblePopupSectionForOverview(registry, dashboardConfig, hass);
    if (bubblePopups) overviewSections.push(bubblePopups);

    const pluginContributions = await pluginOverviewContributions(dashboardConfig, hass);
    for (const pluginSection of pluginContributions.sections) {
      overviewSections.push(pluginSection);
    }

    // The voice FAB lives in the view's native footer, not in a section: the
    // footer is what HA keeps pinned above the scrolling content, which is what
    // the card was faking with a full-width grid row (audit P1.6).
    const voiceFabFooter =
      dashboardConfig.show_voice_fab === true
        ? { card: { type: 'custom:oriel-voice-fab' } as LovelaceCardConfig }
        : undefined;

    if (dashboardConfig.panel_mode === 'wall') {
      overviewSections.push({
        type: 'grid',
        cards: [
          {
            type: 'custom:oriel-screensaver-card',
            idle_minutes: dashboardConfig.panel_screensaver_after_minutes ?? 5,
            ...(dashboardConfig.panel_screensaver_entity && hass.states[dashboardConfig.panel_screensaver_entity]
              ? { entity: dashboardConfig.panel_screensaver_entity }
              : {}),
            grid_options: { columns: 'full', rows: 0 },
          } as LovelaceCardConfig,
        ],
      });
    }

    const totalCards = overviewSections.reduce((sum, section) => sum + (section.cards?.length || 0), 0);
    timeEnd('overview-generate');
    debugLog(`Overview: ${overviewSections.length} sections, ${totalCards} cards, ${personBadges.length} badges`);

    const configuredBadges = buildConfiguredHeaderBadges(registry, dashboardConfig, hass);

    applyTileActions(overviewSections, dashboardConfig);

    return createOverviewView(
      overviewSections,
      [...personBadges, ...configuredBadges, ...pluginContributions.badges],
      dashboardConfig,
      voiceFabFooter
    );
  }
}

customElements.define('ll-strategy-view-oriel-overview', OrielViewOverview);
