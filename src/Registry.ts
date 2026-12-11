// ====================================================================
// Registry — a snapshot of the four Home Assistant registries
// ====================================================================
// One class holds the strategy-wide view of entities, devices, areas
// and floors. `initialize` copies the registry records off the `hass`
// object into lookup maps and grouped lists; afterwards any part of
// the strategy can ask questions (which entities belong to an area,
// which lights are visible, whether an id was opted out) without
// re-walking the raw records.
//
// Lifecycle:
// - The first `initialize` always builds the snapshot.
// - Later calls reuse it while the four registry collections are
//   still the identical objects (Home Assistant hands the strategy a
//   fresh record for a collection whenever that registry changes)
//   and the per-area options that feed the exclusion sets are
//   unchanged. A call that reuses the snapshot still refreshes the
//   stored `hass` and, when it carries a non-empty config, the stored
//   config — callers that pass an empty config object are view
//   strategies with nothing to contribute, and must not wipe the
//   dashboard config an earlier call supplied.
// - Asking for the visible ids of a domain applies one extra check
//   at query time: the entity must have a state object right now.
//   A registry entry can exist before its first state arrives, and
//   reading the current `hass.states` lets such an entity appear
//   without waiting for a registry change.
//
// Exclusions, in the order the code below applies them:
//   1. the `no_dboard` entity label,
//   2. ids listed under any area/group `hidden` option in the
//      strategy config (`areas_options.*.groups_options.*.hidden`),
//   3. the registry `hidden` flag on the entry,
//   4. a config/diagnostic `entity_category` on the entry.
// The update-entity listing drops 1–3 but keeps category-carrying
// update entities, because firmware updates are commonly delivered
// as config or diagnostic entities. One further predicate also
// honours an `entity_category` carried in the state attributes,
// which is the only category signal an entity without a registry
// entry can offer.
//
// An entity's area is its own `area_id` when set, otherwise the
// `area_id` of its device. Entities keep registry order inside every
// grouped list.
// ====================================================================

import type { HomeAssistant } from './types/homeassistant';
import type {
  AreaRegistryEntry,
  DeviceRegistryEntry,
  EntityRegistryEntry,
  FloorRegistryEntry,
} from './types/registries';
import type { OrielConfig } from './types/strategy';
import { setupLocalize } from './utils/localize';

/** Label users attach to entities the dashboard must leave alone. */
const EXCLUDED_LABEL = 'no_dboard';

/** Label that keeps an entity out of the security view and its summary only. */
const SECURITY_EXCLUDED_LABEL = 'no_security';

/** Domain part of an entity id (`light.kitchen` -> `light`). */
function domainOf(entityId: string): string {
  const separator = entityId.indexOf('.');
  return separator === -1 ? entityId : entityId.slice(0, separator);
}

/** Whether the entry carries the config or diagnostic category. */
function hasCategory(entry: EntityRegistryEntry): boolean {
  return entry.entity_category != null;
}

/** Whether the entry carries the dashboard-exclusion label. */
function carriesExclusionLabel(entry: EntityRegistryEntry): boolean {
  return entry.labels?.includes(EXCLUDED_LABEL) === true;
}

/** Append to a grouped list, creating the bucket on first use. */
function appendGrouped<T>(groups: Map<string, T[]>, key: string, value: T): void {
  const bucket = groups.get(key);
  if (bucket) {
    bucket.push(value);
  } else {
    groups.set(key, [value]);
  }
}

/**
 * Entity ids hidden through config: every `hidden` list found under
 * `areas_options.<area>.groups_options.<group>`, gathered into one set
 * because the exclusion does not depend on which group named the id.
 */
function hiddenIdsFromConfig(config: OrielConfig): Set<string> {
  const hidden = new Set<string>();
  for (const areaOptions of Object.values(config.areas_options ?? {})) {
    for (const [group, groupOptions] of Object.entries(areaOptions?.groups_options ?? {})) {
      // 'badges' is not an entity group: it carries the room's badge
      // selection, and the room builder already honours its `hidden` list
      // (RoomViewStrategy). Folding it in here made un-badging an entity
      // hide it dashboard-wide — from room views, domain views and the
      // summaries — which is silent data loss, not a badge preference.
      if (group === 'badges') continue;
      for (const entityId of groupOptions?.hidden ?? []) {
        hidden.add(entityId);
      }
    }
  }
  return hidden;
}

/**
 * The area a device belongs to, walking up the `via_device_id` chain.
 *
 * A sub-device (a plug behind a hub, a sensor behind a bridge) frequently
 * carries no area of its own: the area lives on the device it hangs off.
 * Resolving only the direct parent left those entities with no area at all,
 * so they fell out of every room view, area card and grouped list even
 * though the user had assigned the parent (upstream 475). The walk is
 * bounded by a visited set so a malformed registry cannot loop.
 */
function areaOfDevice(
  deviceId: string | null | undefined,
  deviceById: Map<string, DeviceRegistryEntry>
): string | null {
  let current = deviceId ?? null;
  const seen = new Set<string>();
  while (current && !seen.has(current)) {
    seen.add(current);
    const device = deviceById.get(current);
    if (!device) return null;
    if (device.area_id) return device.area_id;
    current = device.via_device_id ?? null;
  }
  return null;
}

/**
 * The area an entity belongs to: its own assignment when it has one,
 * else the area of the device it hangs off (or that device's parent).
 */
function assignedAreaId(entry: EntityRegistryEntry, deviceById: Map<string, DeviceRegistryEntry>): string | null {
  if (entry.area_id) return entry.area_id;
  if (!entry.device_id) return null;
  return areaOfDevice(entry.device_id, deviceById);
}

class Registry {
  // The `hass` and dashboard config of the most recent (non-empty)
  // `initialize` call. `hass` is refreshed even on a snapshot-reuse
  // call so query-time state reads see the current states object.
  private static liveHass: HomeAssistant | undefined;
  private static liveConfig: OrielConfig | undefined;

  // Snapshot bookkeeping: whether a snapshot exists, how many builds
  // have run, the four registry objects the snapshot came from, and a
  // serialised form of the areas options (the only config part the
  // snapshot depends on, so a config-only edit can still invalidate).
  private static hasSnapshot = false;
  private static buildCount = 0;
  private static sourceEntities: unknown = null;
  private static sourceDevices: unknown = null;
  private static sourceAreas: unknown = null;
  private static sourceFloors: unknown = null;
  private static areasOptionsStamp: string | null = null;

  // Snapshot contents, replaced wholesale on every build.
  private static entitySnapshot: EntityRegistryEntry[] = [];
  private static deviceSnapshot: DeviceRegistryEntry[] = [];
  private static areaSnapshot: AreaRegistryEntry[] = [];
  private static floorSnapshot: FloorRegistryEntry[] = [];
  private static entryById = new Map<string, EntityRegistryEntry>();
  private static deviceById = new Map<string, DeviceRegistryEntry>();
  private static idsByDeviceId = new Map<string, string[]>();
  private static entriesByAreaId = new Map<string, EntityRegistryEntry[]>();
  private static visibleEntriesByAreaId = new Map<string, EntityRegistryEntry[]>();
  private static categorizedEntriesByAreaId = new Map<string, EntityRegistryEntry[]>();
  private static idsByDomain = new Map<string, string[]>();
  private static visibleIdsByDomain = new Map<string, string[]>();
  private static labelExcludedIds = new Set<string>();
  private static configHiddenIds = new Set<string>();

  /**
   * Point the snapshot at a `hass` object and a dashboard config.
   * Rebuilds only when there is no snapshot yet, when one of the four
   * registry collections is a different object than the snapshot was
   * built from, or when the areas options changed. An empty config
   * object leaves the stored config (and its stamp) untouched.
   */
  static initialize(hass: HomeAssistant, config: OrielConfig): void {
    setupLocalize(hass);

    const incomingConfig: OrielConfig = config ?? {};
    const configSupplied = Object.keys(incomingConfig).length > 0;
    const stamp = configSupplied ? JSON.stringify(incomingConfig.areas_options ?? null) : Registry.areasOptionsStamp;

    const snapshotStillCurrent =
      Registry.hasSnapshot &&
      Registry.sourceEntities === hass.entities &&
      Registry.sourceDevices === hass.devices &&
      Registry.sourceAreas === hass.areas &&
      Registry.sourceFloors === hass.floors &&
      Registry.areasOptionsStamp === stamp;

    if (snapshotStillCurrent) {
      Registry.liveHass = hass;
      if (configSupplied) Registry.liveConfig = incomingConfig;
      return;
    }

    Registry.buildCount += 1;
    Registry.liveHass = hass;
    if (configSupplied || !Registry.hasSnapshot) {
      Registry.liveConfig = incomingConfig;
    }
    Registry.sourceEntities = hass.entities;
    Registry.sourceDevices = hass.devices;
    Registry.sourceAreas = hass.areas;
    Registry.sourceFloors = hass.floors;
    Registry.areasOptionsStamp = stamp;
    Registry.buildSnapshotIndexes(hass, Registry.liveConfig ?? {});
    Registry.hasSnapshot = true;
  }

  /** How many snapshot builds have run since the last test reset. */
  static getRebuildCountForTesting(): number {
    return Registry.buildCount;
  }

  /** Return to the empty, never-initialized state (used by tests). */
  static resetForTesting(): void {
    Registry.liveHass = undefined;
    Registry.liveConfig = undefined;
    Registry.hasSnapshot = false;
    Registry.buildCount = 0;
    Registry.sourceEntities = null;
    Registry.sourceDevices = null;
    Registry.sourceAreas = null;
    Registry.sourceFloors = null;
    Registry.areasOptionsStamp = null;
    Registry.entitySnapshot = [];
    Registry.deviceSnapshot = [];
    Registry.areaSnapshot = [];
    Registry.floorSnapshot = [];
    Registry.entryById = new Map();
    Registry.deviceById = new Map();
    Registry.idsByDeviceId = new Map();
    Registry.entriesByAreaId = new Map();
    Registry.visibleEntriesByAreaId = new Map();
    Registry.categorizedEntriesByAreaId = new Map();
    Registry.idsByDomain = new Map();
    Registry.visibleIdsByDomain = new Map();
    Registry.labelExcludedIds = new Set();
    Registry.configHiddenIds = new Set();
  }

  /** The `hass` object most recently passed to `initialize`. */
  static get hass(): HomeAssistant {
    return Registry.liveHass as HomeAssistant;
  }

  /** The dashboard config most recently supplied to `initialize`. */
  static get config(): OrielConfig {
    return Registry.liveConfig as OrielConfig;
  }

  /** Whether a snapshot has been built. */
  static get initialized(): boolean {
    return Registry.hasSnapshot;
  }

  /**
   * The area an entity resolves to, using the same rule as the snapshot:
   * its own assignment, else its device's (including sub-device
   * inheritance). Public because view builders group by it.
   */
  static getAreaIdForEntity(entityId: string): string | null {
    const entry = Registry.entryById.get(entityId);
    if (!entry) return null;
    return assignedAreaId(entry, Registry.deviceById);
  }

  /** All areas, in registry order. */
  static get areas(): AreaRegistryEntry[] {
    return Registry.areaSnapshot;
  }

  /** All floors, in registry order. */
  static get floors(): FloorRegistryEntry[] {
    return Registry.floorSnapshot;
  }

  /** The registry entry for an entity id, when one is registered. */
  static getEntity(entityId: string): EntityRegistryEntry | undefined {
    return Registry.entryById.get(entityId);
  }

  /** The registry entry for a device id, when one is registered. */
  static getDevice(deviceId: string): DeviceRegistryEntry | undefined {
    return Registry.deviceById.get(deviceId);
  }

  /** Every registered entity assigned to an area, exclusions included. */
  static getEntitiesForArea(areaId: string): EntityRegistryEntry[] {
    return Registry.entriesByAreaId.get(areaId) ?? [];
  }

  /** Entities assigned to an area that pass every exclusion. */
  static getVisibleEntitiesForArea(areaId: string): EntityRegistryEntry[] {
    return Registry.visibleEntriesByAreaId.get(areaId) ?? [];
  }

  /**
   * Entities assigned to an area that carry a config/diagnostic
   * category while passing the label, config-hidden and hidden
   * exclusions — the categorised counterpart of the visible list.
   */
  static getConfigDiagEntitiesForArea(areaId: string): EntityRegistryEntry[] {
    return Registry.categorizedEntriesByAreaId.get(areaId) ?? [];
  }

  /** Ids of every registered entity on a device, exclusions included. */
  static getEntityIdsForDevice(deviceId: string): string[] {
    return Registry.idsByDeviceId.get(deviceId) ?? [];
  }

  /** Ids of every registered entity in a domain, exclusions included. */
  static getEntityIdsForDomain(domain: string): string[] {
    return Registry.idsByDomain.get(domain) ?? [];
  }

  /**
   * Ids in a domain that pass every exclusion and currently have a
   * state object. The state check runs here, at query time, against
   * the most recently supplied `hass`.
   */
  static getVisibleEntityIdsForDomain(domain: string): string[] {
    const states = Registry.liveHass?.states;
    if (!states) return [];
    const listed = Registry.visibleIdsByDomain.get(domain) ?? [];
    return listed.filter((entityId) => states[entityId] !== undefined);
  }

  /**
   * Ids of entities that live only in `hass.states` — no registry
   * entry — for one domain. Config-hidden ids and ids whose state
   * attributes carry an entity category are left out.
   */
  static getStateOnlyEntityIdsForDomain(domain: string): string[] {
    const states = Registry.liveHass?.states;
    if (!states) return [];
    const stateOnlyIds: string[] = [];
    for (const entityId of Object.keys(states)) {
      if (domainOf(entityId) !== domain) continue;
      if (Registry.entryById.has(entityId)) continue;
      if (Registry.configHiddenIds.has(entityId)) continue;
      if (states[entityId]?.attributes?.entity_category) continue;
      stateOnlyIds.push(entityId);
    }
    return stateOnlyIds;
  }

  /**
   * Ids of `update` entities, including ones carrying a config or
   * diagnostic category. The label, config-hidden and hidden-flag
   * exclusions still apply.
   */
  static getUpdateEntityIds(): string[] {
    const updateIds: string[] = [];
    for (const entityId of Registry.idsByDomain.get('update') ?? []) {
      if (Registry.labelExcludedIds.has(entityId)) continue;
      if (Registry.configHiddenIds.has(entityId)) continue;
      if (Registry.entryById.get(entityId)?.hidden === true) continue;
      updateIds.push(entityId);
    }
    return updateIds;
  }

  /** Whether an id carries the dashboard-exclusion label. */
  static isExcludedByLabel(entityId: string): boolean {
    return Registry.labelExcludedIds.has(entityId);
  }

  /**
   * Whether an id carries the security-exclusion label.
   *
   * Scoped on purpose: `no_dboard` hides an entity from the whole
   * dashboard, which is too blunt for "this contact is a test rig, keep it
   * out of the security view" (upstream 522/523). Everything else keeps it.
   */
  static isExcludedFromSecurity(entityId: string): boolean {
    return Registry.entryById.get(entityId)?.labels?.includes(SECURITY_EXCLUDED_LABEL) === true;
  }

  /** Whether an id is hidden through the strategy config. */
  static isHiddenByConfig(entityId: string): boolean {
    return Registry.configHiddenIds.has(entityId);
  }

  /**
   * Whether an id is excluded for any registry-side reason: the
   * exclusion label, a config-hidden listing, the hidden flag, or a
   * config/diagnostic category. Ids with no registry entry can only
   * match the two id-based sets.
   */
  static isEntityExcluded(entityId: string): boolean {
    if (Registry.labelExcludedIds.has(entityId)) return true;
    if (Registry.configHiddenIds.has(entityId)) return true;
    const entry = Registry.entryById.get(entityId);
    if (!entry) return false;
    return entry.hidden === true || hasCategory(entry);
  }

  /**
   * `isEntityExcluded`, plus a category carried in the state
   * attributes of the current `hass` — the only place an entity
   * without a registry entry can declare one.
   */
  static isEntityExcludedWithStateCategory(entityId: string): boolean {
    if (Registry.isEntityExcluded(entityId)) return true;
    return Boolean(Registry.liveHass?.states?.[entityId]?.attributes?.entity_category);
  }

  /**
   * Rebuild every index from the registry records on `hass`. Devices
   * are indexed first so entity-to-area assignment can fall back to
   * the device's area; the entity pass then fills the id lookup, the
   * device and domain groupings, the exclusion sets, and the three
   * area groupings (all, visible, categorized).
   */
  private static buildSnapshotIndexes(hass: HomeAssistant, config: OrielConfig): void {
    const devices = Object.values(hass.devices ?? {});
    const deviceById = new Map<string, DeviceRegistryEntry>();
    for (const device of devices) deviceById.set(device.id, device);

    const configHiddenIds = hiddenIdsFromConfig(config);
    const labelExcludedIds = new Set<string>();
    const entryById = new Map<string, EntityRegistryEntry>();
    const idsByDeviceId = new Map<string, string[]>();
    const entriesByAreaId = new Map<string, EntityRegistryEntry[]>();
    const visibleEntriesByAreaId = new Map<string, EntityRegistryEntry[]>();
    const categorizedEntriesByAreaId = new Map<string, EntityRegistryEntry[]>();
    const idsByDomain = new Map<string, string[]>();
    const visibleIdsByDomain = new Map<string, string[]>();

    const entities = Object.values(hass.entities ?? {});
    for (const entry of entities) {
      const entityId = entry.entity_id;
      entryById.set(entityId, entry);

      const labelled = carriesExclusionLabel(entry);
      if (labelled) labelExcludedIds.add(entityId);
      const configHidden = configHiddenIds.has(entityId);
      const hiddenFlagged = entry.hidden === true;
      const categorized = hasCategory(entry);
      const visible = !labelled && !configHidden && !hiddenFlagged && !categorized;

      appendGrouped(idsByDomain, domainOf(entityId), entityId);
      if (visible) appendGrouped(visibleIdsByDomain, domainOf(entityId), entityId);
      if (entry.device_id) appendGrouped(idsByDeviceId, entry.device_id, entityId);

      const areaId = assignedAreaId(entry, deviceById);
      if (areaId) {
        appendGrouped(entriesByAreaId, areaId, entry);
        if (visible) {
          appendGrouped(visibleEntriesByAreaId, areaId, entry);
        } else if (categorized && !labelled && !configHidden && !hiddenFlagged) {
          appendGrouped(categorizedEntriesByAreaId, areaId, entry);
        }
      }
    }

    Registry.entitySnapshot = entities;
    Registry.deviceSnapshot = devices;
    Registry.areaSnapshot = Object.values(hass.areas ?? {});
    Registry.floorSnapshot = Object.values(hass.floors ?? {});
    Registry.entryById = entryById;
    Registry.deviceById = deviceById;
    Registry.idsByDeviceId = idsByDeviceId;
    Registry.entriesByAreaId = entriesByAreaId;
    Registry.visibleEntriesByAreaId = visibleEntriesByAreaId;
    Registry.categorizedEntriesByAreaId = categorizedEntriesByAreaId;
    Registry.idsByDomain = idsByDomain;
    Registry.visibleIdsByDomain = visibleIdsByDomain;
    Registry.labelExcludedIds = labelExcludedIds;
    Registry.configHiddenIds = configHiddenIds;
  }
}

export { Registry };
