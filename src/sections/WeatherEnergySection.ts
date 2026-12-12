// Weather and energy section builders.

import type { LovelaceCardConfig, LovelaceSectionConfig } from '../types/lovelace';
import type { HomeAssistant } from '../types/homeassistant';
import { evaluateVisibility } from '../utils/visibility';
import type {
  PollenPresentation,
  PollenSource,
  PollenType,
  WeatherPresentation,
  WeatherSensorConfig,
} from '../types/strategy';
import { localize } from '../utils/localize';
import { findKnownCard, isCardInstalled } from '../utils/section-card-registry';
import {
  detectPollenwatchInstalled,
  isActivePollen,
  pollenIcon,
  pollenLevel,
  pollenSensorId,
  pollenSeverityColor,
  resolvePollenTypes,
} from '../utils/pollen';
import { detectAirwatchInstalled } from '../utils/airquality';

import { orielWarn } from '../utils/log';
// Entity identifiers: domain.object_id with lowercase alphanumerics/underscores.
const ENTITY_PATTERN = /^[a-z_]+\.[a-z0-9_]+$/;

// Icon identifiers: set:slug format.
const ICON_PATTERN = /^[a-z]+:[a-z0-9-]+$/;

// Escape HTML special characters for safe embedding in markdown content.
function escapeHtmlChars(input: string): string {
  return input.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case "'":
        return '&#39;';
      default:
        return ch;
    }
  });
}

// Build a markdown row displaying configured weather sensor values.
// Each sensor renders as icon + value + optional unit, separated by spacing.
// Invalid entries are dropped; missing entities are skipped when hass is available.
function makeSensorRow(
  sensors: WeatherSensorConfig[],
  hass?: HomeAssistant,
): LovelaceCardConfig | null {
  if (sensors.length === 0) return null;

  const fragments: string[] = [];

  for (const sensor of sensors) {
    if (typeof sensor.entity !== 'string' || !ENTITY_PATTERN.test(sensor.entity)) {
      continue;
    }
    // Conditional rows (upstream 394): a sensor that only matters in some
    // circumstances is hidden rather than shown with a meaningless value. No
    // hass means no evaluation possible, so the row stays — visibility is a
    // refinement, never a reason to drop data.
    if (hass && !evaluateVisibility(sensor.visibility, hass)) {
      continue;
    }
    if (hass && !hass.states[sensor.entity]) {
      continue;
    }

    const icon =
      typeof sensor.icon === 'string' && ICON_PATTERN.test(sensor.icon)
        ? sensor.icon
        : 'mdi:gauge';

    const rounding =
      typeof sensor.round === 'number' && Number.isInteger(sensor.round) && sensor.round >= 0
        ? sensor.round
        : undefined;

    const valueTemplate =
      rounding !== undefined
        ? `{{ states("${sensor.entity}") | float(0) | round(${rounding}) }}`
        : `{{ states("${sensor.entity}") }}`;

    const unitSuffix =
      typeof sensor.unit === 'string' && sensor.unit.length > 0
        ? ` ${escapeHtmlChars(sensor.unit)}`
        : '';

    fragments.push(`<ha-icon icon="${icon}"></ha-icon> ${valueTemplate}${unitSuffix}`);
  }

  if (fragments.length === 0) return null;

  return {
    type: 'markdown',
    text_only: true,
    content: fragments.join(' &nbsp;&nbsp;&nbsp; '),
  };
}

// Map presentation mode to the appropriate weather card.
// Returns null for 'none' mode. Custom registry cards are checked for
// unknown presentation values; falls back to daily forecast if plugin missing.
function makePresentationCard(
  weatherEntity: string,
  presentation: WeatherPresentation,
): LovelaceCardConfig | null {
  switch (presentation) {
    case 'forecast_daily':
      return { type: 'weather-forecast', entity: weatherEntity, forecast_type: 'daily' };
    case 'forecast_hourly':
      return { type: 'weather-forecast', entity: weatherEntity, forecast_type: 'hourly' };
    case 'forecast_twice_daily':
      return { type: 'weather-forecast', entity: weatherEntity, forecast_type: 'twice_daily' };
    case 'tile':
      return { type: 'tile', entity: weatherEntity };
    case 'none':
      return null;
    default: {
      const registryEntry = findKnownCard(presentation as unknown as string);
      if (registryEntry && registryEntry.section === 'weather') {
        if (isCardInstalled(registryEntry.elementTag)) {
          return registryEntry.buildConfig(weatherEntity) as LovelaceCardConfig;
        }
        orielWarn(
          `[oriel] weather_presentation="${presentation}" requires HACS plugin ` +
            `'${registryEntry.hacs?.name ?? registryEntry.elementTag}' which isn't installed. ` +
            `Falling back to forecast-daily.`,
        );
        return { type: 'weather-forecast', entity: weatherEntity, forecast_type: 'daily' };
      }
      return null;
    }
  }
}

export interface PollenSectionOptions {
  show: boolean;
  source: PollenSource;
  types?: PollenType[];
  presentation: PollenPresentation;
  showBadges: boolean;
  showInactive: boolean;
}

// Conditional pollen card: only when enabled, integration present, and types resolve.
function makePollenCard(
  hass: HomeAssistant | undefined,
  options: PollenSectionOptions | undefined,
): LovelaceCardConfig | null {
  if (!hass || !options || !options.show) return null;
  if (!detectPollenwatchInstalled(hass)) return null;

  const resolvedTypes = resolvePollenTypes(hass, options.source, options.types);
  if (resolvedTypes.length === 0) return null;

  return {
    type: 'custom:oriel-pollen-card',
    source: options.source,
    types: resolvedTypes,
    presentation: options.presentation,
    show_inactive: options.showInactive,
  };
}

export interface AirQualitySectionOptions {
  show: boolean;
  pollutants?: string[];
  showGood: boolean;
}

// Conditional air quality card: only when enabled and integration present.
function makeAirQualityCard(
  hass: HomeAssistant | undefined,
  options: AirQualitySectionOptions | undefined,
): LovelaceCardConfig | null {
  if (!hass || !options || !options.show) return null;
  if (!detectAirwatchInstalled(hass)) return null;

  return {
    type: 'custom:oriel-air-quality-card',
    pollutants: options.pollutants ?? [],
    show_good: options.showGood,
  };
}

// Heading badges for currently active pollen types (medium/high consensus).
// Always uses analytics consensus regardless of card source preference.
function makePollenBadges(
  hass: HomeAssistant | undefined,
  options: PollenSectionOptions | undefined,
): Array<Record<string, unknown>> {
  if (!hass || !options || !options.showBadges) return [];
  if (!detectPollenwatchInstalled(hass)) return [];

  const eligibleTypes = resolvePollenTypes(hass, 'analytics', options.types);
  const badges: Array<Record<string, unknown>> = [];

  for (const pollenType of eligibleTypes) {
    const sensorId = pollenSensorId('analytics', pollenType);
    const sensorState = hass.states[sensorId];
    const currentLevel = pollenLevel('analytics', sensorState);

    if (!isActivePollen(currentLevel)) continue;

    const displayLabel = localize(`editor.pollen_type_${pollenType}`) || pollenType;

    badges.push({
      type: 'entity',
      entity: sensorId,
      name: displayLabel,
      icon: pollenIcon(pollenType),
      color: pollenSeverityColor(currentLevel),
      show_state: true,
      tap_action: { action: 'more-info' },
    });
  }

  return badges;
}

export function createWeatherSection(
  weatherEntity: string | null,
  showWeather: boolean,
  showForecastCard: boolean = true,
  weatherSensors: WeatherSensorConfig[] = [],
  presentation?: WeatherPresentation,
  hideHeading: boolean = false,
  hass?: HomeAssistant,
  pollen?: PollenSectionOptions,
  airQuality?: AirQualitySectionOptions,
): LovelaceSectionConfig | null {
  if (!weatherEntity || !showWeather) return null;

  const effectivePresentation: WeatherPresentation =
    presentation ?? (showForecastCard ? 'forecast_daily' : 'none');

  const cards: LovelaceCardConfig[] = [];
  const headingBadges = makePollenBadges(hass, pollen);

  if (!hideHeading) {
    const headingCard: LovelaceCardConfig = {
      type: 'heading',
      heading: localize('sections.weather'),
      heading_style: 'title',
      icon: 'mdi:weather-partly-cloudy',
    };
    if (headingBadges.length > 0) {
      (headingCard as { badges?: unknown[] }).badges = headingBadges;
    }
    cards.push(headingCard);
  }

  const sensorRowCard = makeSensorRow(weatherSensors, hass);
  if (sensorRowCard) cards.push(sensorRowCard);

  const mainWeatherCard = makePresentationCard(weatherEntity, effectivePresentation);
  if (mainWeatherCard) cards.push(mainWeatherCard);

  const pollenSubCard = makePollenCard(hass, pollen);
  if (pollenSubCard) cards.push(pollenSubCard);

  const airQualitySubCard = makeAirQualityCard(hass, airQuality);
  if (airQualitySubCard) cards.push(airQualitySubCard);

  return cards.length > 0 ? { type: 'grid', cards } : null;
}

export function createEnergySection(
  showEnergy: boolean,
  linkDashboard: boolean = true,
  showDistributionCard: boolean = true,
  hideHeading: boolean = false,
  presentation?: string,
): LovelaceSectionConfig | null {
  if (!showEnergy) return null;

  const cards: LovelaceCardConfig[] = [];

  if (!hideHeading) {
    cards.push({
      type: 'heading',
      heading: localize('sections.energy'),
      heading_style: 'title',
      icon: 'mdi:lightning-bolt',
    });
  }

  // Registry custom cards take precedence over built-in distribution card.
  // Falls back to built-in with warning when plugin is not installed.
  if (presentation && presentation !== 'distribution' && presentation !== 'none') {
    const registryEntry = findKnownCard(presentation);
    if (registryEntry && registryEntry.section === 'energy') {
      if (isCardInstalled(registryEntry.elementTag)) {
        cards.push(registryEntry.buildConfig() as LovelaceCardConfig);
        return { type: 'grid', cards };
      }
      orielWarn(
        `[oriel] energy_presentation="${presentation}" requires HACS plugin ` +
          `'${registryEntry.hacs?.name ?? registryEntry.elementTag}' which isn't installed. ` +
          `Falling back to built-in energy-distribution card.`,
      );
    }
  }

  if (presentation === 'none') {
    return cards.length > 0 ? { type: 'grid', cards } : null;
  }

  if (showDistributionCard) {
    cards.push({
      type: 'energy-distribution',
      link_dashboard: linkDashboard,
    });
  }

  return cards.length > 0 ? { type: 'grid', cards } : null;
}
