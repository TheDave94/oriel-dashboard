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

/** One immutable view of the registries, built in a single pass. */
interface RegistrySnapshot {
  /**
   * The `hass` this snapshot was built for. A reader filters by *this* object's
   * states, not by whatever the process most recently saw — which is what makes
   * a held reader a self-contained view (audit P2.12).
   */
  hass: HomeAssistant;
  entitySnapshot: EntityRegistryEntry[];
  deviceSnapshot: DeviceRegistryEntry[];
  areaSnapshot: AreaRegistryEntry[];
  floorSnapshot: FloorRegistryEntry[];
  entryById: Map<string, EntityRegistryEntry>;
  deviceById: Map<string, DeviceRegistryEntry>;
  idsByDeviceId: Map<string, string[]>;
  entriesByAreaId: Map<string, EntityRegistryEntry[]>;
  visibleEntriesByAreaId: Map<string, EntityRegistryEntry[]>;
  categorizedEntriesByAreaId: Map<string, EntityRegistryEntry[]>;
  idsByDomain: Map<string, string[]>;
  visibleIdsByDomain: Map<string, string[]>;
  labelExcludedIds: Set<string>;
  configHiddenIds: Set<string>;
}

/**
 * What a builder may ask the registry. Small on purpose: a builder that needs
 * more should be given more here, deliberately, rather than reaching for the
 * class.
 */
export interface RegistryReader {
  getVisibleEntityIdsForDomain(domain: string): string[];
  getVisibleEntitiesForArea(areaId: string): EntityRegistryEntry[];
  getEntity(entityId: string): EntityRegistryEntry | undefined;
  getEntityIdsForDevice(deviceId: string): string[];
  /** Every id in a domain, exclusions included. */
  getEntityIdsForDomain(domain: string): string[];
  getDevice(deviceId: string): DeviceRegistryEntry | undefined;
  /** The `no_dboard` label. */
  isExcludedByLabel(entityId: string): boolean;
  /** The `no_security` label: out of the security view only. */
  isExcludedFromSecurity(entityId: string): boolean;
  /** Listed under a config `hidden` option. */
  isHiddenByConfig(entityId: string): boolean;
  /** All areas, in registry order. */
  areas: AreaRegistryEntry[];
  /** The area an entity resolves to (own assignment, else its device's). */
  getAreaIdForEntity(entityId: string): string | null;
  /** Ids that exist only in `hass.states`, with the same exclusions. */
  getStateOnlyEntityIdsForDomain(domain: string): string[];
  /** Update entities, including the category-carrying ones firmware ships as. */
  getUpdateEntityIds(): string[];
  isEntityExcluded(entityId: string): boolean;
}

/** The never-initialized snapshot: empty, and shared so it can be compared by identity. */
const EMPTY_SNAPSHOT: RegistrySnapshot = {
  hass: {} as HomeAssistant,
  entitySnapshot: [],
  deviceSnapshot: [],
  areaSnapshot: [],
  floorSnapshot: [],
  entryById: new Map(),
  deviceById: new Map(),
  idsByDeviceId: new Map(),
  entriesByAreaId: new Map(),
  visibleEntriesByAreaId: new Map(),
  categorizedEntriesByAreaId: new Map(),
  idsByDomain: new Map(),
  visibleIdsByDomain: new Map(),
  labelExcludedIds: new Set(),
  configHiddenIds: new Set(),
};

function emptySnapshot(): RegistrySnapshot {
  return EMPTY_SNAPSHOT;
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

  // Snapshot contents. One object, replaced wholesale: a build assembles it
  // locally and assigns it in a single step, so no reader can ever see half a
  // rebuild — and the whole snapshot can be handed to a caller that needs it
  // without going back through the class.
  private static current: RegistrySnapshot = emptySnapshot();

  /**
   * Point the snapshot at a `hass` object and a dashboard config.
   * Rebuilds only when there is no snapshot yet, when one of the four
   * registry collections is a different object than the snapshot was
   * built from, or when the areas options changed. An empty config
   * object leaves the stored config (and its stamp) untouched.
   */
  static initialize(hass: HomeAssistant, config: OrielConfig): Readonly<RegistrySnapshot> {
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
      // A cache hit still owes the caller a snapshot bound to *their* hass: the
      // indexes are the same, the states are the ones this generate asked about.
      Registry.current = { ...Registry.current, hass };
      return Registry.current;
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
    // Build into a local and swap once: a reader between two assignments used to
    // see a snapshot whose entity list was new and whose area index was not.
    Registry.current = Registry.buildSnapshotIndexes(hass, Registry.liveConfig ?? {});
    Registry.hasSnapshot = true;
    return Registry.current;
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
    Registry.current = emptySnapshot();
  }

  /** The `hass` object most recently passed to `initialize`. */
  static get hass(): HomeAssistant {
    return Registry.liveHass as HomeAssistant;
  }

  /** The dashboard config most recently supplied to `initialize`. */
  static get config(): OrielConfig {
    return Registry.liveConfig as OrielConfig;
  }

  /**
   * A reader bound to a snapshot — the object a builder should take instead of
   * importing this class (audit P2.12).
   *
   * Every method is a lookup on the snapshot it was created from, so a caller
   * that holds one keeps a coherent view even after a later generate swaps the
   * current snapshot underneath. That is what makes two dashboards on one page
   * possible; the static getters remain for the code that has not been migrated.
   */
  static snapshotReader(snapshot: Readonly<RegistrySnapshot>): RegistryReader {
    return {
      getVisibleEntityIdsForDomain: (domain) => {
        const states = snapshot.hass.states;
        if (!states) return [];
        return (snapshot.visibleIdsByDomain.get(domain) ?? []).filter(
          (entityId) => states[entityId] !== undefined
        );
      },
      getVisibleEntitiesForArea: (areaId) => snapshot.visibleEntriesByAreaId.get(areaId) ?? [],
      getEntity: (entityId) => snapshot.entryById.get(entityId),
      getEntityIdsForDevice: (deviceId) => snapshot.idsByDeviceId.get(deviceId) ?? [],
      getEntityIdsForDomain: (domain) => snapshot.idsByDomain.get(domain) ?? [],
      getDevice: (deviceId) => snapshot.deviceById.get(deviceId),
      isExcludedByLabel: (entityId) => snapshot.labelExcludedIds.has(entityId),
      isExcludedFromSecurity: (entityId) =>
        snapshot.entryById.get(entityId)?.labels?.includes('no_security') === true,
      isHiddenByConfig: (entityId) => snapshot.configHiddenIds.has(entityId),
      areas: snapshot.areaSnapshot,
      getAreaIdForEntity: (entityId) => {
        const entry = snapshot.entryById.get(entityId);
        if (!entry) return null;
        if (entry.area_id) return entry.area_id;
        if (!entry.device_id) return null;
        const device = snapshot.deviceById.get(entry.device_id);
        return device?.area_id ?? null;
      },
      getStateOnlyEntityIdsForDomain: (domain) => {
        const states = snapshot.hass.states;
        if (!states) return [];
        const out: string[] = [];
        for (const entityId of Object.keys(states)) {
          if (entityId.split('.')[0] !== domain) continue;
          if (snapshot.entryById.has(entityId)) continue;
          if (snapshot.labelExcludedIds.has(entityId)) continue;
          if (snapshot.configHiddenIds.has(entityId)) continue;
          const category = (states[entityId]?.attributes as { entity_category?: unknown })?.entity_category;
          if (category !== undefined) continue;
          out.push(entityId);
        }
        return out;
      },
      getUpdateEntityIds: () => Registry.getUpdateEntityIds(),
      // Same rule as the static getter, read from the snapshot instead of the
      // current one: labelled, config-hidden, registry-hidden, or categorised.
      isEntityExcluded: (entityId) => {
        if (snapshot.labelExcludedIds.has(entityId)) return true;
        if (snapshot.configHiddenIds.has(entityId)) return true;
        const entry = snapshot.entryById.get(entityId);
        if (!entry) return false;
        return entry.hidden === true || hasCategory(entry);
      },
    };
  }

  /**
   * Initialize from a `hass` + config and hand back a reader for it.
   *
   * The one call a strategy needs: it guarantees the snapshot exists before the
   * reader is taken, so a builder can never be handed a reader for a snapshot
   * that was never built.
   */
  static registryReaderFor(hass: HomeAssistant, config: OrielConfig): RegistryReader {
    // The snapshot from *this* call, not `current`: another element generating
    // at the same time can move the pointer, and a reader that followed it would
    // render one dashboard from another's registries.
    return Registry.snapshotReader(Registry.initialize(hass, config));
  }

  /** A reader bound to whatever snapshot is current right now. */
  static reader(): RegistryReader {
    return Registry.snapshotReader(Registry.current);
  }

  /**
   * The current snapshot, for a caller that wants to hold the registries it
   * generated from instead of asking the class again later.
   */
  static get snapshot(): Readonly<RegistrySnapshot> {
    return Registry.current;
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
    const entry = Registry.current.entryById.get(entityId);
    if (!entry) return null;
    return assignedAreaId(entry, Registry.current.deviceById);
  }

  /** All areas, in registry order. */
  static get areas(): AreaRegistryEntry[] {
    return Registry.current.areaSnapshot;
  }

  /** All floors, in registry order. */
  static get floors(): FloorRegistryEntry[] {
    return Registry.current.floorSnapshot;
  }

  /** The registry entry for an entity id, when one is registered. */
  static getEntity(entityId: string): EntityRegistryEntry | undefined {
    return Registry.current.entryById.get(entityId);
  }

  /** The registry entry for a device id, when one is registered. */
  static getDevice(deviceId: string): DeviceRegistryEntry | undefined {
    return Registry.current.deviceById.get(deviceId);
  }

  /** Every registered entity assigned to an area, exclusions included. */
  static getEntitiesForArea(areaId: string): EntityRegistryEntry[] {
    return Registry.current.entriesByAreaId.get(areaId) ?? [];
  }

  /** Entities assigned to an area that pass every exclusion. */
  static getVisibleEntitiesForArea(areaId: string): EntityRegistryEntry[] {
    return Registry.current.visibleEntriesByAreaId.get(areaId) ?? [];
  }

  /**
   * Entities assigned to an area that carry a config/diagnostic
   * category while passing the label, config-hidden and hidden
   * exclusions — the categorised counterpart of the visible list.
   */
  static getConfigDiagEntitiesForArea(areaId: string): EntityRegistryEntry[] {
    return Registry.current.categorizedEntriesByAreaId.get(areaId) ?? [];
  }

  /** Ids of every registered entity on a device, exclusions included. */
  static getEntityIdsForDevice(deviceId: string): string[] {
    return Registry.current.idsByDeviceId.get(deviceId) ?? [];
  }

  /** Ids of every registered entity in a domain, exclusions included. */
  static getEntityIdsForDomain(domain: string): string[] {
    return Registry.current.idsByDomain.get(domain) ?? [];
  }

  /**
   * Ids in a domain that pass every exclusion and currently have a
   * state object. The state check runs here, at query time, against
   * the most recently supplied `hass`.
   */
  static getVisibleEntityIdsForDomain(domain: string): string[] {
    const states = Registry.liveHass?.states;
    if (!states) return [];
    const listed = Registry.current.visibleIdsByDomain.get(domain) ?? [];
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
      if (Registry.current.entryById.has(entityId)) continue;
      if (Registry.current.configHiddenIds.has(entityId)) continue;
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
    for (const entityId of Registry.current.idsByDomain.get('update') ?? []) {
      if (Registry.current.labelExcludedIds.has(entityId)) continue;
      if (Registry.current.configHiddenIds.has(entityId)) continue;
      if (Registry.current.entryById.get(entityId)?.hidden === true) continue;
      updateIds.push(entityId);
    }
    return updateIds;
  }

  /** Whether an id carries the dashboard-exclusion label. */
  static isExcludedByLabel(entityId: string): boolean {
    return Registry.current.labelExcludedIds.has(entityId);
  }

  /**
   * Whether an id carries the security-exclusion label.
   *
   * Scoped on purpose: `no_dboard` hides an entity from the whole
   * dashboard, which is too blunt for "this contact is a test rig, keep it
   * out of the security view" (upstream 522/523). Everything else keeps it.
   */
  static isExcludedFromSecurity(entityId: string): boolean {
    return Registry.current.entryById.get(entityId)?.labels?.includes(SECURITY_EXCLUDED_LABEL) === true;
  }

  /** Whether an id is hidden through the strategy config. */
  static isHiddenByConfig(entityId: string): boolean {
    return Registry.current.configHiddenIds.has(entityId);
  }

  /**
   * Whether an id is excluded for any registry-side reason: the
   * exclusion label, a config-hidden listing, the hidden flag, or a
   * config/diagnostic category. Ids with no registry entry can only
   * match the two id-based sets.
   */
  static isEntityExcluded(entityId: string): boolean {
    if (Registry.current.labelExcludedIds.has(entityId)) return true;
    if (Registry.current.configHiddenIds.has(entityId)) return true;
    const entry = Registry.current.entryById.get(entityId);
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
  private static buildSnapshotIndexes(hass: HomeAssistant, config: OrielConfig): RegistrySnapshot {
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

    return {
      hass,
      entitySnapshot: entities,
      deviceSnapshot: devices,
      areaSnapshot: Object.values(hass.areas ?? {}),
      floorSnapshot: Object.values(hass.floors ?? {}),
      entryById,
      deviceById,
      idsByDeviceId,
      entriesByAreaId,
      visibleEntriesByAreaId,
      categorizedEntriesByAreaId,
      idsByDomain,
      visibleIdsByDomain,
      labelExcludedIds,
      configHiddenIds,
    };
  }
}

export { Registry };
