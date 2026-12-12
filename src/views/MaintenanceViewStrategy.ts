// Maintenance view: the admin-flavoured checklist of things that need
// attention, gated by `show_maintenance_view`. In order:
//
//   1. HA's own repairs / updates / discovered-devices cards — only on
//      frontends new enough to know them (2026.3+); older ones would
//      render an unknown card type as a red error.
//   2. Pending updates as tiles, including firmware updates that
//      arrive as config-category entities (Shelly does this).
//   3. Batteries below the critical limit, using the same rule as the
//      Batteries view so the two never disagree about "critical".
//   4. Devices that are wholly unreachable — rolled up to one tile per
//      device, and only when every visible entity of the device is
//      unavailable. Deliberately last: usually the longest list.
//   5. A 24-hour logbook over exactly the entities listed above.

import type { HomeAssistant } from '../types/homeassistant';
import { densePlacement } from '../utils/view-builder';
import { packSections } from '../utils/section-packing';
import type { LovelaceViewConfig, LovelaceCardConfig, LovelaceSectionConfig } from '../types/lovelace';
import type { OrielConfig } from '../types/strategy';
import { Registry } from '../Registry';
import type { RegistryReader } from '../Registry';
import { localize } from '../utils/localize';
import { getBatteryEntities } from '../utils/entity-filter';
import { applyAreaContextToSections, showAreaInSummaries } from '../utils/name-utils';
import { phoneFullWidth } from '../utils/viewport';

interface MaintenanceViewStrategyParams {
  config?: OrielConfig;
}

/**
 * Whether the running HA version is at least `major.minor`. The two
 * leading numeric components are compared as numbers — a string
 * compare would judge '2026.10' older than '2026.3'. An absent or
 * unparsable version counts as too old: better to omit the built-in
 * cards than to emit cards the frontend cannot render. Exported for
 * tests.
 */
export function haVersionAtLeast(hass: HomeAssistant, major: number, minor: number): boolean {
  const version = hass.config?.version;
  if (typeof version !== 'string') return false;
  const parsed = version.match(/^(\d+)\.(\d+)/);
  if (!parsed?.[1] || !parsed?.[2]) return false;
  const foundMajor = Number(parsed[1]);
  const foundMinor = Number(parsed[2]);
  return foundMajor > major || (foundMajor === major && foundMinor >= minor);
}

// -- Shared tile/section construction -----------------------------------

interface TileOptions {
  contents: string | string[];
  colour?: string;
  label?: string;
}

function maintenanceTile(entityId: string, options: TileOptions): LovelaceCardConfig {
  return {
    type: 'tile',
    entity: entityId,
    ...(options.label !== undefined ? { name: options.label } : {}),
    vertical: false,
    state_content: options.contents,
    ...(options.colour ? { color: options.colour } : {}),
    ...phoneFullWidth(),
  };
}

/** A titled heading whose text carries the number of things listed. */
function countedHeading(textKey: string, icon: string, count: number, navigatePath?: string): LovelaceCardConfig {
  const heading: LovelaceCardConfig = {
    type: 'heading',
    heading: `${localize(textKey)} (${count})`,
    heading_style: 'title',
    icon,
  };
  if (navigatePath) {
    heading.tap_action = { action: 'navigate', navigation_path: navigatePath };
  }
  return heading;
}

function titledSection(heading: LovelaceCardConfig, tiles: LovelaceCardConfig[]): LovelaceSectionConfig | null {
  if (tiles.length === 0) return null;
  return { type: 'grid', cards: [heading, ...tiles] };
}

// -- Section builders (exported for unit tests) --------------------------

/** Pending updates as orange tiles. */
export function buildUpdatesSection(pendingIds: string[]): LovelaceSectionConfig | null {
  const tiles = pendingIds.map((entityId) =>
    maintenanceTile(entityId, { contents: ['state', 'installed_version'], colour: 'orange' })
  );
  return titledSection(countedHeading('maintenance.updates', 'mdi:update', tiles.length), tiles);
}

/** Critical batteries as red tiles; heading links to the Batteries view. */
export function buildCriticalBatteriesSection(
  criticalIds: string[],
  config: OrielConfig
): LovelaceSectionConfig | null {
  const tiles = criticalIds.map((entityId) =>
    maintenanceTile(entityId, { contents: ['state', 'last_changed'], colour: 'red' })
  );
  const linksToBatteries = config.show_battery_summary !== false ? 'batteries' : undefined;
  return titledSection(
    countedHeading('maintenance.critical_batteries', 'mdi:battery-alert', tiles.length, linksToBatteries),
    tiles
  );
}

interface UnavailableDevice {
  /** First visible entity of the device — the tile rides on it. */
  representativeId: string;
  /** Device display name (a user-given name beats the integration's). */
  name: string;
}

/** One plain tile per wholly-unavailable device, named after the device. */
export function buildUnavailableDevicesSection(devices: UnavailableDevice[]): LovelaceSectionConfig | null {
  const tiles = devices.map((device) =>
    maintenanceTile(device.representativeId, { contents: 'last_changed', label: device.name })
  );
  return titledSection(countedHeading('maintenance.unavailable_devices', 'mdi:lan-disconnect', tiles.length), tiles);
}

/**
 * HA's built-in repairs, updates and discovered-devices cards. These
 * card types exist only since 2026.3, hence the version gate; the
 * cards hide themselves when empty and stay admin-only. Exported for
 * tests.
 */
export function buildNativeMaintenanceSection(hass: HomeAssistant): LovelaceSectionConfig | null {
  if (!haVersionAtLeast(hass, 2026, 3)) return null;
  const kinds = ['repairs', 'updates', 'discovered-devices'];
  const cards: LovelaceCardConfig[] = kinds.map((kind) => ({
    type: kind,
    hide_empty: true,
    grid_options: { columns: 'full' },
  }));
  return { type: 'grid', cards };
}

/** Logbook queries get heavy with long lists — cap the target size. */
const ACTIVITY_TARGET_LIMIT = 50;

/**
 * The 24-hour logbook over exactly what this view reported. Off when
 * `show_maintenance_activity` is false, when the logbook integration
 * is absent, or when nothing was reported. Exported for tests.
 */
export function buildMaintenanceActivitySection(
  hass: HomeAssistant,
  config: OrielConfig,
  reportedEntityIds: string[]
): LovelaceSectionConfig | null {
  if (config.show_maintenance_activity === false) return null;
  if (hass.config?.components?.includes('logbook') !== true) return null;
  if (reportedEntityIds.length === 0) return null;

  return {
    type: 'grid',
    cards: [
      {
        type: 'heading',
        heading: localize('maintenance.activity'),
        heading_style: 'title',
        icon: 'mdi:history',
      },
      {
        type: 'logbook',
        target: { entity_id: reportedEntityIds.slice(0, ACTIVITY_TARGET_LIMIT) },
        hours_to_show: 24,
        grid_options: { columns: 12 },
      },
    ],
  };
}

// -- Collecting what belongs on the view ---------------------------------

/** Update entities currently offering an update (state `on`). */
function pendingUpdateIds(registry: RegistryReader, hass: HomeAssistant): string[] {
  return registry.getUpdateEntityIds().filter((id) => hass.states[id]?.state === 'on');
}

const UNREADABLE_BATTERY_STATES = new Set(['unavailable', 'unknown', 'none', 'restarting']);

/**
 * Is this battery past the critical limit? Binary battery sensors
 * signal low with `on`; percentage sensors compare numerically
 * against `floor`. Voltage-reporting sensors never qualify (their
 * numbers are not percentages). Readings that cannot be evaluated
 * count only when the user assigns them to the critical tier.
 */
function pastCritical(
  entityId: string,
  reading: string,
  unit: string | undefined,
  floor: number,
  unreadableCounts: boolean
): boolean {
  if (entityId.startsWith('binary_sensor.')) {
    if (UNREADABLE_BATTERY_STATES.has(reading)) return unreadableCounts;
    return reading === 'on';
  }
  if (unit && unit !== '%') return false;
  const level = parseFloat(reading);
  if (Number.isNaN(level)) return unreadableCounts;
  return level < floor;
}

/** Batteries below the critical limit, emptiest first. */
function criticalBatteryIds(registry: RegistryReader, hass: HomeAssistant, config: OrielConfig): string[] {
  const floor = config.battery_critical_threshold ?? 20;
  const unreadableCounts = config.unavailable_batteries_bucket === 'critical';

  const found = getBatteryEntities(registry, hass, config).filter((entityId) => {
    const state = hass.states[entityId];
    if (!state) return false;
    return pastCritical(entityId, state.state, state.attributes?.unit_of_measurement, floor, unreadableCounts);
  });

  const charge = (entityId: string): number => parseFloat(hass.states[entityId]?.state ?? '');
  found.sort((a, b) => {
    const chargeA = charge(a);
    const chargeB = charge(b);
    if (Number.isNaN(chargeA)) return -1;
    if (Number.isNaN(chargeB)) return 1;
    return chargeA - chargeB;
  });
  return found;
}

/**
 * Devices whose visible entities are unavailable without exception.
 * One broken entity on an otherwise reachable device is an entity
 * problem, not a device outage, so partial failures do not qualify;
 * devices with no visible entities cannot be represented at all.
 */
function fullyUnavailableDevices(registry: RegistryReader, hass: HomeAssistant): UnavailableDevice[] {
  const rollups: UnavailableDevice[] = [];

  for (const deviceId of Object.keys(hass.devices ?? {})) {
    const visibleIds = registry.getEntityIdsForDevice(deviceId).filter(
      (entityId) => !registry.isEntityExcluded(entityId) && hass.states[entityId] !== undefined
    );
    if (visibleIds.length === 0) continue;
    if (!visibleIds.every((entityId) => hass.states[entityId]?.state === 'unavailable')) {
      continue;
    }

    const representativeId = visibleIds[0];
    if (!representativeId) continue;
    const device = registry.getDevice(deviceId);
    rollups.push({
      representativeId,
      name: device?.name_by_user || device?.name || representativeId,
    });
  }

  return rollups.sort((a, b) => a.name.localeCompare(b.name));
}

class OrielViewMaintenance extends HTMLElement {
  static async generate(config: MaintenanceViewStrategyParams, hass: HomeAssistant): Promise<LovelaceViewConfig> {
    const dashboard = config.config || {};
    Registry.initialize(hass, dashboard);
    const registry = Registry.reader();

    const pending = pendingUpdateIds(registry, hass);
    const critical = criticalBatteryIds(registry, hass, dashboard);
    const unavailable = fullyUnavailableDevices(registry, hass);

    const candidates: (LovelaceSectionConfig | null)[] = [
      buildNativeMaintenanceSection(hass),
      buildUpdatesSection(pending),
      buildCriticalBatteriesSection(critical, dashboard),
      buildUnavailableDevicesSection(unavailable),
      buildMaintenanceActivitySection(hass, dashboard, [
        ...pending,
        ...critical,
        ...unavailable.map((device) => device.representativeId),
      ]),
    ];
    const sections = candidates.filter((section): section is LovelaceSectionConfig => section !== null);

    const placed = showAreaInSummaries(dashboard) ? applyAreaContextToSections(Registry.reader(), sections, hass) : sections;
    return {
      type: 'sections',
      ...densePlacement(dashboard),
      sections: packSections(dashboard, placed, 'maintenance'),
    };
  }
}

customElements.define('ll-strategy-view-oriel-maintenance', OrielViewMaintenance);
