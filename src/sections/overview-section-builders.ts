// ====================================================================
// Overview section builders, callable one at a time
// ====================================================================
// Every overview section is already a pure function of (config, hass). This
// module names them by key so two callers can share them:
//
//   - the overview view, which assembles them in configured order, and
//   - the `ll-strategy-section-oriel-overview` element, which HA can rebuild on
//     its own (audit P2.9 — sections, not whole views, are the rebuild unit).
//
// The split exists so those two cannot drift: there is one implementation of
// "what the weather section is", and the strategy element is a thin wrapper.

import type { HomeAssistant } from '../types/homeassistant';
import type { CustomCard, OrielConfig } from '../types/strategy';
import type { AreaRegistryEntry } from '../types/registries';
import type { LovelaceCardConfig, LovelaceSectionConfig } from '../types/lovelace';

import { findWeatherEntity } from '../utils/entity-filter';
import { getVisibleAreas } from '../utils/name-utils';
import { hideCompletedTodoItems } from '../utils/todo-card-options';
import { Registry } from '../Registry';
import type { RegistryReader } from '../Registry';

import { createOverviewSection, createCustomCardsSection } from '../sections/OverviewSection';
import { createAreasSection } from '../sections/AreasSection';
import { createWeatherSection, createEnergySection } from '../sections/WeatherEnergySection';
import { createPlantsSection } from '../sections/PlantsSection';
import { createAgendaSection } from '../sections/AgendaSection';
import { createTodosSection } from '../sections/TodosSection';
import { createPersonsSection } from '../sections/PersonsSection';
import { createVacuumsSection } from '../sections/VacuumsSection';
import { createMaintenanceSection } from '../sections/MaintenanceSection';
import { createPresenceZonesSection } from '../sections/PresenceZonesSection';

/** Keys the overview view knows how to build. */
export const OVERVIEW_SECTION_KEYS = [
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
] as const;

export type OverviewSectionKey = (typeof OVERVIEW_SECTION_KEYS)[number];

/**
 * Keys a section strategy can build on its own.
 *
 * Excluded on purpose: `overview` (the header block — a section strategy cannot
 * own the view's identity), `custom_cards` (its emptiness decides whether other
 * cards get a home, which the assembler settles) and `areas` (it emits one
 * section per floor, so it is not one section).
 */
export const STRATEGY_SECTION_KEYS: readonly OverviewSectionKey[] = [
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

export interface OverviewSectionContext {
  hass: HomeAssistant;
  /** What the section builders may ask the registry (audit P2.12). */
  registry: RegistryReader;
  dashboardConfig: OrielConfig;
  hiddenHeadings: Set<string>;
  visibleAreas: AreaRegistryEntry[];
  weatherEntity: string | null | undefined;
  topCards: LovelaceCardConfig[];
  summariesCards: LovelaceCardConfig[];
  customCardsForSection: CustomCard[];
}

/** Everything a section builder needs, derived once from the config. */
export function overviewSectionContext(
  hass: HomeAssistant,
  dashboardConfig: OrielConfig,
  extra: {
    visibleAreas?: AreaRegistryEntry[];
    topCards?: LovelaceCardConfig[];
    summariesCards?: LovelaceCardConfig[];
    customCardsForSection?: CustomCard[];
  } = {}
): OverviewSectionContext {
  const registry = Registry.registryReaderFor(hass, dashboardConfig);
  const visibleAreas =
    extra.visibleAreas ??
    getVisibleAreas(Registry.areas, dashboardConfig.areas_display, dashboardConfig.use_default_area_sort);
  const configured = dashboardConfig.weather_entity;
  const weatherEntity =
    configured && hass.states[configured] ? configured : findWeatherEntity(registry, hass);
  return {
    hass,
    registry,
    dashboardConfig,
    hiddenHeadings: new Set(dashboardConfig.hidden_section_headings || []),
    visibleAreas,
    weatherEntity,
    topCards: extra.topCards ?? [],
    summariesCards: extra.summariesCards ?? [],
    customCardsForSection: extra.customCardsForSection ?? [],
  };
}

/** Build one overview section by key, exactly as the view would. */
export function buildOverviewSection(
  key: OverviewSectionKey,
  ctx: OverviewSectionContext
): LovelaceSectionConfig | LovelaceSectionConfig[] | null {
  const { hass, dashboardConfig, hiddenHeadings, registry } = ctx;

  switch (key) {
    case 'overview':
      return createOverviewSection({
        someSensorId: null,
        showSearchCard: dashboardConfig.show_search_card === true,
        config: dashboardConfig,
        hass,
        registry,
        topCards: ctx.topCards,
        summariesCards: ctx.summariesCards,
      });

    case 'custom_cards':
      return createCustomCardsSection(
        ctx.customCardsForSection,
        dashboardConfig.custom_cards_heading,
        dashboardConfig.custom_cards_icon,
        hiddenHeadings.has('custom_cards')
      );

    case 'areas':
      return createAreasSection(
        registry,
        dashboardConfig,
        ctx.visibleAreas,
        dashboardConfig.group_by_floors === true,
        hass,
        hiddenHeadings.has('areas'),
        hiddenHeadings.has('areas_other'),
        dashboardConfig.floors_display
      );

    case 'weather':
      return createWeatherSection(
        ctx.weatherEntity ?? null,
        dashboardConfig.show_weather !== false,
        dashboardConfig.show_weather_forecast_card !== false,
        dashboardConfig.weather_sensors || [],
        dashboardConfig.weather_presentation,
        hiddenHeadings.has('weather'),
        hass,
        {
          show: dashboardConfig.show_pollen === true,
          source: dashboardConfig.pollen_source ?? 'analytics',
          types: dashboardConfig.pollen_types,
          presentation: dashboardConfig.pollen_presentation ?? 'consensus_tiles',
          showBadges: dashboardConfig.show_pollen_badges === true,
          showInactive: dashboardConfig.pollen_show_inactive === true,
        },
        {
          show: dashboardConfig.show_air_quality === true,
          pollutants: dashboardConfig.air_quality_pollutants,
          showGood: dashboardConfig.air_quality_show_good === true,
        }
      );

    case 'energy':
      return createEnergySection(
        dashboardConfig.show_energy !== false,
        dashboardConfig.energy_link_dashboard !== false,
        dashboardConfig.show_energy_distribution_card !== false,
        hiddenHeadings.has('energy'),
        dashboardConfig.energy_presentation
      );

    case 'plants':
      return createPlantsSection(
        registry,
        hass,
        dashboardConfig.show_plants_section === true,
        hiddenHeadings.has('plants'),
        dashboardConfig.plants_presentation
      );

    case 'agenda':
      return createAgendaSection(
        registry,
        hass,
        dashboardConfig.show_agenda_section === true,
        dashboardConfig.agenda_calendar_entities,
        hiddenHeadings.has('agenda')
      );

    case 'todos': {
      const section = createTodosSection(
        registry,
        hass,
        dashboardConfig.show_todos_section === true,
        dashboardConfig.todos_entities,
        hiddenHeadings.has('todos')
      );
      if (!section) return null;
      return dashboardConfig.todos_hide_completed === true
        ? hideCompletedTodoItems(section)
        : section;
    }

    case 'persons':
      return createPersonsSection(
        registry,
        hass,
        dashboardConfig.show_persons_section === true,
        hiddenHeadings.has('persons')
      );

    case 'vacuums':
      return createVacuumsSection(
        registry,
        hass,
        dashboardConfig.show_vacuums_section === true,
        hiddenHeadings.has('vacuums'),
        dashboardConfig.vacuums_presentation
      );

    case 'maintenance':
      return createMaintenanceSection(
        registry,
        hass,
        dashboardConfig.show_maintenance_section === true,
        hiddenHeadings.has('maintenance'),
        dashboardConfig
      );

    case 'presence':
      return createPresenceZonesSection(
        dashboardConfig.presence_zones,
        dashboardConfig.presence_zones_name,
        dashboardConfig.presence_zones_icon
      );

    default:
      return null;
  }
}
