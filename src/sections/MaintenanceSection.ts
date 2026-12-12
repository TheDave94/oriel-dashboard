import type { HomeAssistant } from '../types/homeassistant';
import type { LovelaceCardConfig, LovelaceSectionConfig } from '../types/lovelace';
import type { RegistryReader } from '../Registry';
import { localize } from '../utils/localize';
import type { OrielConfig } from '../types/strategy';

// Overview row for software that is waiting to be installed.
//
// The row is driven entirely by `update.*` entities in the 'on' state:
// while an update is pending an update entity sits in that state, and
// it leaves the state once nothing is waiting any more. The candidate
// ids come from the registry's update listing, which deliberately
// keeps update entities filed under the config/diagnostic categories —
// firmware waiting on a device still has to surface here even though
// the ordinary entity lists filter those categories out. When nothing
// is pending the caller gets no section at all, rather than an empty
// grid under a dangling heading.

/** Tile fields shown for every pending update: status, then the build already on the device. */
const TILE_STATE_CONTENT = ['state', 'installed_version'];

/** Whether one update entity currently reports a pending update. */
function updateIsPending(hass: HomeAssistant, entityId: string): boolean {
  return hass.states[entityId]?.state === 'on';
}

/**
 * Whether the user asked for this update to stay out of the row, by entity
 * id or by the device the entity belongs to.
 */
function isIgnored(registry: RegistryReader, entityId: string, config: OrielConfig | undefined): boolean {
  if (!config) return false;
  if (config.maintenance_ignored_entities?.includes(entityId)) return true;
  const devices = config.maintenance_ignored_devices;
  if (!devices || devices.length === 0) return false;
  const deviceId = registry.getEntity(entityId)?.device_id;
  return typeof deviceId === 'string' && devices.includes(deviceId);
}

/** All update ids, in registry order, whose update is still waiting. */
function pendingUpdateIdsInRegistryOrder(
  registry: RegistryReader,
  hass: HomeAssistant,
  config?: OrielConfig
): string[] {
  const pending: string[] = [];
  for (const entityId of registry.getUpdateEntityIds()) {
    if (!updateIsPending(hass, entityId)) continue;
    if (isIgnored(registry, entityId, config)) continue;
    pending.push(entityId);
  }
  return pending;
}

/** Heading card naming the row, shown unless the caller suppresses it. */
function maintenanceHeading(): LovelaceCardConfig {
  return {
    type: 'heading',
    heading_style: 'title',
    heading: localize('sections.maintenance'),
    icon: 'mdi:update',
  };
}

/** Orange tile for one entity that has an update waiting. */
function pendingUpdateTile(entityId: string): LovelaceCardConfig {
  return {
    type: 'tile',
    entity: entityId,
    vertical: false,
    state_content: [...TILE_STATE_CONTENT],
    color: 'orange',
  };
}

export function createMaintenanceSection(
  registry: RegistryReader,
  hass: HomeAssistant,
  enabled: boolean,
  hideHeading: boolean = false,
  config?: OrielConfig
): LovelaceSectionConfig | null {
  if (!enabled) return null;

  const pendingIds = pendingUpdateIdsInRegistryOrder(registry, hass, config);
  if (pendingIds.length === 0) return null;

  const cards = pendingIds.map(pendingUpdateTile);
  if (!hideHeading) cards.unshift(maintenanceHeading());

  return {
    type: 'grid',
    cards,
  };
}
