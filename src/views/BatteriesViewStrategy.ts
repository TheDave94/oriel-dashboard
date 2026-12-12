// Batteries view: every battery-reporting entity sorted into three
// urgency tiers and shown worst-first.
//
// A sensor lands in a tier by its reported percentage: below the
// critical limit, between the two limits, or above the low limit.
// Binary `battery` sensors have no percentage, so `on` (meaning "low")
// counts as critical and anything else as healthy. Sensors in volts
// are left out altogether — a 3 V cell is not a 3 % cell, and comparing
// raw voltage against percentage limits would condemn every healthy
// button cell.
//
// Entities that cannot be read right now (unavailable, unknown,
// restarting, or a non-numeric state) go wherever the
// `unavailable_batteries_bucket` option says. The default sends them
// to the healthy tier: on a typical install the critical tier would
// otherwise fill up with offline devices that need a different kind of
// attention, drowning out the batteries that are actually running out.

import type { HomeAssistant } from '../types/homeassistant';
import { densePlacement } from '../utils/view-builder';
import { packSections } from '../utils/section-packing';
import type { LovelaceViewConfig, LovelaceSectionConfig } from '../types/lovelace';
import type { OrielConfig } from '../types/strategy';
import { Registry } from '../Registry';
import { localize } from '../utils/localize';
import { getBatteryEntities } from '../utils/entity-filter';
import { applyAreaContextToSections, showAreaInSummaries } from '../utils/name-utils';
import { phoneFullWidth } from '../utils/viewport';

interface BatteriesViewStrategyParams {
  config?: OrielConfig;
}

type TierName = 'critical' | 'low' | 'good';

interface TierLimits {
  critical: number;
  low: number;
}

/** States that say nothing about charge either way. */
const NO_SIGNAL = new Set(['unavailable', 'unknown', 'none', 'restarting']);

/**
 * Static dressing for each tier, in display order. The range label is
 * derived from the configured limits when a section is built, because
 * the limits are dashboard options rather than constants.
 */
const TIERS: {
  name: TierName;
  marker: string;
  colour: string;
  rangeLabel: (limits: TierLimits) => string;
}[] = [
  {
    name: 'critical',
    marker: '🔴',
    colour: 'red',
    rangeLabel: ({ critical }) => `< ${critical}%`,
  },
  {
    name: 'low',
    marker: '🟡',
    colour: 'yellow',
    rangeLabel: ({ critical, low }) => `${critical}% - ${low}%`,
  },
  {
    name: 'good',
    marker: '🟢',
    colour: 'green',
    rangeLabel: ({ low }) => `> ${low}%`,
  },
];

/**
 * Tier for one battery entity, or null when the entity is skipped
 * entirely (non-percentage sensors). `fallback` is the tier chosen
 * for entities whose reading cannot be evaluated.
 */
function tierFor(
  entityId: string,
  reading: string,
  unit: string | undefined,
  limits: TierLimits,
  fallback: 'critical' | 'good'
): TierName | null {
  if (entityId.startsWith('binary_sensor.')) {
    if (NO_SIGNAL.has(reading)) return fallback;
    return reading === 'on' ? 'critical' : 'good';
  }
  if (unit && unit !== '%') return null;
  const level = parseFloat(reading);
  if (Number.isNaN(level)) return fallback;
  if (level < limits.critical) return 'critical';
  return level <= limits.low ? 'low' : 'good';
}

/** Numeric charge of an entity, NaN when it has no numeric state. */
function chargeOf(hass: HomeAssistant, entityId: string): number {
  return parseFloat(hass.states[entityId]?.state ?? '');
}

/**
 * Ordering within a tier: emptiest first. Entities without a numeric
 * reading sort ahead of numbered ones, and two unreadable entities
 * compare equal so their relative order stays where it was.
 */
function emptiestFirst(hass: HomeAssistant): (a: string, b: string) => number {
  return (a, b) => {
    const chargeA = chargeOf(hass, a);
    const chargeB = chargeOf(hass, b);
    const aUnreadable = Number.isNaN(chargeA);
    const bUnreadable = Number.isNaN(chargeB);
    if (aUnreadable && bUnreadable) return 0;
    if (aUnreadable) return -1;
    if (bUnreadable) return 1;
    return chargeA - chargeB;
  };
}

function sectionForTier(
  tier: (typeof TIERS)[number],
  entityIds: string[],
  limits: TierLimits
): LovelaceSectionConfig | null {
  if (entityIds.length === 0) return null;

  const nounKey = entityIds.length === 1 ? 'batteries.battery_one' : 'batteries.battery_many';
  const label =
    `${tier.marker} ${localize(`batteries.${tier.name}`)} ` +
    `(${tier.rangeLabel(limits)}) - ${entityIds.length} ${localize(nounKey)}`;

  const tiles = entityIds.map((entity) => ({
    type: 'tile',
    entity,
    vertical: false,
    state_content: ['state', 'last_changed'],
    color: tier.colour,
    ...phoneFullWidth(),
  }));

  return {
    type: 'grid',
    cards: [{ type: 'heading', heading: label, heading_style: 'title' }, ...tiles],
  };
}

class OrielViewBatteries extends HTMLElement {
  static async generate(config: BatteriesViewStrategyParams, hass: HomeAssistant): Promise<LovelaceViewConfig> {
    const dashboard = config.config || {};
    Registry.initialize(hass, dashboard);
    const registry = Registry.reader();

    const limits: TierLimits = {
      critical: dashboard.battery_critical_threshold ?? 20,
      low: dashboard.battery_low_threshold ?? 50,
    };
    const fallback: 'critical' | 'good' = dashboard.unavailable_batteries_bucket === 'critical' ? 'critical' : 'good';

    const grouped: Record<TierName, string[]> = { critical: [], low: [], good: [] };
    for (const entityId of getBatteryEntities(registry, hass, dashboard)) {
      const state = hass.states[entityId];
      if (!state) continue;
      const tier = tierFor(entityId, state.state, state.attributes?.unit_of_measurement, limits, fallback);
      if (tier) grouped[tier].push(entityId);
    }

    const ordering = emptiestFirst(hass);
    const sections: LovelaceSectionConfig[] = [];
    for (const tier of TIERS) {
      const ids = grouped[tier.name];
      ids.sort(ordering);
      const section = sectionForTier(tier, ids, limits);
      if (section) sections.push(section);
    }

    const placed = showAreaInSummaries(dashboard) ? applyAreaContextToSections(Registry.reader(), sections, hass) : sections;
    return {
      type: 'sections',
      ...densePlacement(dashboard),
      sections: packSections(dashboard, placed, 'batteries'),
    };
  }
}

customElements.define('ll-strategy-view-oriel-batteries', OrielViewBatteries);
