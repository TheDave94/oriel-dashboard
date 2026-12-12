// Entity selection helpers shared by the view strategies and cards.
//
// Two different starting points are used on purpose:
//
// - Persons and weather come from the Registry's visible lists, which
//   have already dropped hidden, config-hidden, diagnostic and
//   unlabelled (`no_dboard`) entities at initialization time.
// - Batteries and humidity start from the raw per-domain lists and
//   re-apply only the label / config / hidden exclusions. Those scans
//   must not use the visible lists: battery and humidity sensors are
//   routinely registered as diagnostic-category entities, and the
//   visible lists exclude that category wholesale.

import { Registry } from '../Registry';
import type { HassEntity, HomeAssistant } from '../types/homeassistant';
import type { EntityRegistryEntry } from '../types/registries';
import type { OrielConfig, PersonData } from '../types/strategy';
import type { RegistryReader } from '../Registry';

/**
 * Display name for a person entity: its `friendly_name` when that
 * attribute is a string, otherwise the object-id segment between the
 * first and second dot of the entity id (`person.alice` -> `alice`),
 * or the whole id when it contains no dot at all.
 */
function personDisplayName(entityId: string, friendlyName: unknown): string {
  if (typeof friendlyName === 'string') return friendlyName;
  const firstDot = entityId.indexOf('.');
  if (firstDot === -1) return entityId;
  const remainder = entityId.slice(firstDot + 1);
  const secondDot = remainder.indexOf('.');
  return secondDot === -1 ? remainder : remainder.slice(0, secondDot);
}

/**
 * Collect the visible person entities present in `hass.states`, in
 * Registry order, each with its current state and whether that state
 * is `home`. The config argument is accepted for call-site symmetry
 * with the other collectors; filtering is the Registry's job.
 */
export function collectPersons(registry: RegistryReader, hass: HomeAssistant, _config: OrielConfig): PersonData[] {
  const persons: PersonData[] = [];
  for (const entityId of registry.getVisibleEntityIdsForDomain('person')) {
    const state = hass.states[entityId];
    if (!state) continue;
    persons.push({
      entity_id: entityId,
      name: personDisplayName(entityId, state.attributes?.friendly_name),
      state: state.state,
      isHome: state.state === 'home',
    });
  }
  return persons;
}

/**
 * First visible weather entity that has a state in the given `hass`,
 * or `undefined` when there is none.
 */
export function findWeatherEntity(registry: RegistryReader, hass: HomeAssistant): string | undefined {
  for (const entityId of registry.getVisibleEntityIdsForDomain('weather')) {
    if (hass.states[entityId]) return entityId;
  }
  return undefined;
}

/**
 * Registry platforms whose entities must never be counted as
 * security contacts. The security view and the summary card both
 * consult this set when they walk binary-sensor style entities.
 */
export const SECURITY_EXCLUDED_PLATFORMS = new Set(['tankerkoenig']);

/**
 * The exclusions the raw-list scans apply on top of the Registry:
 * `no_dboard`-labelled and config-hidden entities are out, as are
 * entities the registry marks `hidden`. Diagnostic-category
 * entities deliberately survive — see the file header.
 */
function passesRegistryExclusions(registry: RegistryReader, entityId: string, entry: EntityRegistryEntry | undefined): boolean {
  if (registry.isExcludedByLabel(entityId)) return false;
  if (registry.isHiddenByConfig(entityId)) return false;
  if (entry?.hidden) return false;
  return true;
}

/**
 * Whether a state object reports a battery level: device class
 * `battery`, plus a percent unit for ordinary sensors. Binary
 * sensors are the exception — a `binary_sensor.*` with device class
 * `battery` is the low-battery flag itself and carries no unit, so
 * the unit check would wrongly drop every one of them; by the same
 * token a binary sensor merely mentioning "battery" in its id (for
 * example a charging flag) without that device class stays out.
 */
function reportsBatteryLevel(entityId: string, state: HassEntity): boolean {
  if (state.attributes?.device_class !== 'battery') return false;
  if (entityId.startsWith('binary_sensor.')) return true;
  return state.attributes?.unit_of_measurement === '%';
}

/**
 * Platform opt-outs for the battery list. Both are affirmative
 * config flags: mobile-app phone batteries and Battery Notes
 * helper entities (per-device `*_battery_type` / `*_battery_low`
 * style auxiliaries that are not levels) are only dropped when the
 * user asked for them to be hidden.
 */
function droppedByPlatformOptOut(entry: EntityRegistryEntry | undefined, config: OrielConfig): boolean {
  if (config.hide_mobile_app_batteries && entry?.platform === 'mobile_app') return true;
  if (config.hide_battery_notes_entities && entry?.platform === 'battery_notes') return true;
  return false;
}

/**
 * Drop binary battery sensors whose device already contributes a
 * percent battery sensor: reporting both would double-count one
 * physical battery. A binary sensor with no device, or on a device
 * without a percent sensor, is kept. Non-binary ids always pass.
 * Device assignment is read from the passed `hass`, matching the
 * registry view the callers render from.
 */
function removeBinarySensorsShadowedByPercentSensors(entityIds: string[], hass: HomeAssistant): string[] {
  const devicesWithPercentSensor = new Set<string>();
  for (const entityId of entityIds) {
    if (!entityId.startsWith('sensor.')) continue;
    const deviceId = hass.entities[entityId]?.device_id;
    if (deviceId) devicesWithPercentSensor.add(deviceId);
  }
  return entityIds.filter((entityId) => {
    if (!entityId.startsWith('binary_sensor.')) return true;
    const deviceId = hass.entities[entityId]?.device_id;
    return !deviceId || !devicesWithPercentSensor.has(deviceId);
  });
}

/**
 * Battery entities across the `sensor` and `binary_sensor` domains —
 * sensors first, then binary sensors, each in Registry order —
 * after the registry exclusions, the platform opt-outs and the
 * battery-level test, with same-device binary duplicates removed.
 */
/**
 * Whether the user asked for this battery to be left out of the batteries
 * surface, by entity id or by the device it belongs to. Local to that
 * surface: the entity keeps its tiles everywhere else (upstream 492/508).
 */
function isIgnoredBattery(
  entityId: string,
  entry: EntityRegistryEntry | undefined,
  config: OrielConfig
): boolean {
  if (config.battery_ignored_entities?.includes(entityId)) return true;
  const devices = config.battery_ignored_devices;
  if (!devices || devices.length === 0) return false;
  const deviceId = entry?.device_id;
  return typeof deviceId === 'string' && devices.includes(deviceId);
}

export function getBatteryEntities(registry: RegistryReader, hass: HomeAssistant, config: OrielConfig): string[] {
  const candidates = [...registry.getEntityIdsForDomain('sensor'), ...registry.getEntityIdsForDomain('binary_sensor')];
  const batteryIds: string[] = [];
  for (const entityId of candidates) {
    const state = hass.states[entityId];
    if (!state) continue;
    const entry = registry.getEntity(entityId);
    if (!passesRegistryExclusions(registry, entityId, entry)) continue;
    if (droppedByPlatformOptOut(entry, config)) continue;
    if (isIgnoredBattery(entityId, entry, config)) continue;
    if (reportsBatteryLevel(entityId, state)) batteryIds.push(entityId);
  }
  return removeBinarySensorsShadowedByPercentSensors(batteryIds, hass);
}

/**
 * Humidity sensors: `sensor.*` entities with device class
 * `humidity` and a percent unit, after the same registry
 * exclusions as the battery scan (diagnostic sensors included).
 */
export function getHumidityEntities(registry: RegistryReader, hass: HomeAssistant): string[] {
  const humidityIds: string[] = [];
  for (const entityId of registry.getEntityIdsForDomain('sensor')) {
    const state = hass.states[entityId];
    if (!state) continue;
    if (!passesRegistryExclusions(registry, entityId, registry.getEntity(entityId))) continue;
    if (state.attributes?.device_class === 'humidity' && state.attributes?.unit_of_measurement === '%') {
      humidityIds.push(entityId);
    }
  }
  return humidityIds;
}
