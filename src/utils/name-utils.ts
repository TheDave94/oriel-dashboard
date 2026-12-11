// Naming and ordering helpers shared by the strategies, sections and
// group cards: turning entity ids into display names, stripping area
// and cover-type words back out of them, and imposing the configured
// area / floor order on registry lists.

import { Registry } from '../Registry';
import type { HomeAssistant } from '../types/homeassistant';
import type { LovelaceSectionConfig } from '../types/lovelace';
import type { AreaRegistryEntry, EntityRegistryEntry } from '../types/registries';
import type { AreasDisplay, FloorsDisplay, OrielConfig } from '../types/strategy';

// -- Internal helpers ---------------------------------------------------

const REGEXP_SPECIAL_CHARACTERS = new Set<string>([...'.*+?^${}()|[]\\']);

/** Escape every character that carries meaning inside a RegExp. */
function escapeRegExpLiteral(text: string): string {
  let escaped = '';
  for (const character of text) {
    escaped += REGEXP_SPECIAL_CHARACTERS.has(character) ? `\\${character}` : character;
  }
  return escaped;
}

/**
 * The name an entity carries in `hass.states`: its `friendly_name`
 * attribute when present (nullish counts as absent), otherwise the
 * object-id segment (between the first dot and the next one, or the
 * whole id) with underscores turned into spaces. `null` when the
 * entity has no state at all — note a present-but-empty friendly
 * name is returned as-is; callers treat falsy names as "no name".
 */
function friendlyNameOrObjectId(entityId: string, hass: HomeAssistant): string | null {
  const state = hass.states[entityId];
  if (!state) return null;
  const friendlyName = state.attributes?.friendly_name as string | undefined;
  if (friendlyName !== undefined && friendlyName !== null) return friendlyName;
  const objectId = entityId.split('.')[1] ?? entityId;
  return objectId.replace(/_/g, ' ');
}

// -- Room view paths ----------------------------------------------------

/**
 * URL paths already taken by the generated views themselves (the
 * overview plus the utility views and the floorplan). An area whose
 * id equals one of these cannot use it as its room-view path: two
 * views sharing a path means HA serves the first and the room view
 * becomes unreachable.
 */
const VIEW_PATHS_TAKEN_BY_ROOM_VIEW_SIBLINGS = new Set([
  'home',
  'lights',
  'covers',
  'security',
  'batteries',
  'climate',
  'humidity',
  'cameras',
  'maintenance',
  'floorplan',
]);

/**
 * The path of an area's room view. The strategy (view `path`) and
 * every navigation emitter (area cards, floor groups) go through
 * this one function so they always agree; a colliding area id gets
 * a deterministic `room-` prefix instead.
 */
export function roomViewPath(areaId: string): string {
  return VIEW_PATHS_TAKEN_BY_ROOM_VIEW_SIBLINGS.has(areaId) ? `room-${areaId}` : areaId;
}

// -- Area-name stripping --------------------------------------------------

interface AreaNamePatterns {
  /** Area name at the very start, followed by whitespace. */
  leading: RegExp;
  /** Whitespace then the area name at the very end. */
  trailing: RegExp;
  /** Whitespace, the area name, then whitespace (mid-string). */
  surrounded: RegExp;
}

// Compiled once per area name and reused for every entity in that
// area; the names are few and the count of entities is not.
const areaNamePatternCache = new Map<string, AreaNamePatterns>();

function patternsForAreaName(areaName: string): AreaNamePatterns {
  const cached = areaNamePatternCache.get(areaName);
  if (cached) return cached;
  const literal = escapeRegExpLiteral(areaName);
  const patterns: AreaNamePatterns = {
    leading: new RegExp(`^${literal}\\s+`, 'i'),
    trailing: new RegExp(`\\s+${literal}$`, 'i'),
    surrounded: new RegExp(`\\s+${literal}\\s+`, 'i'),
  };
  areaNamePatternCache.set(areaName, patterns);
  return patterns;
}

/**
 * An entity's friendly name with its area's name removed from the
 * start, the end, or the middle (replaced by a single space), then
 * trimmed. Falls back to the un-stripped name when nothing usable
 * would remain — including when the name is just the area name —
 * and to the entity id itself when the entity has no state or no
 * name. Matching is case-insensitive and the area name is treated
 * literally, so areas named with RegExp punctuation are safe.
 */
export function stripAreaName(entityId: string, area: AreaRegistryEntry, hass: HomeAssistant): string {
  if (!hass.states[entityId]) return entityId;

  const name = friendlyNameOrObjectId(entityId, hass);
  if (!name) return entityId;

  const areaName = area.name;
  if (!areaName) return name;

  const patterns = patternsForAreaName(areaName);
  const stripped = name
    .replace(patterns.leading, '')
    .replace(patterns.trailing, '')
    .replace(patterns.surrounded, ' ')
    .trim();

  if (stripped.length > 0 && stripped.toLowerCase() !== areaName.toLowerCase()) {
    return stripped;
  }
  return name;
}

/**
 * The name to put on a room tile. Normally that is the area-stripped
 * friendly name above; with `use_entity_name` set it is HA's
 * `{ type: 'entity' }` name object instead, which makes HA render
 * the entity name alone rather than its device-qualified composite
 * name.
 */
export function tileName(
  entityId: string,
  area: AreaRegistryEntry,
  hass: HomeAssistant,
  config: { use_entity_name?: boolean }
): string | { type: 'entity' } {
  if (config?.use_entity_name) return { type: 'entity' };
  return stripAreaName(entityId, area, hass);
}

// -- Cover-type stripping ---------------------------------------------------

const COVER_TYPE_TERMS = [
  'Rollo',
  'Rollos',
  'Rolladen',
  'Rolläden',
  'Vorhang',
  'Vorhänge',
  'Jalousie',
  'Jalousien',
  'Shutter',
  'Shutters',
  'Blind',
  'Blinds',
];

// Whole-word, case-insensitive patterns compiled once. They are
// global, so callers must reset `lastIndex` before each reuse.
const coverTypePatterns: RegExp[] = COVER_TYPE_TERMS.map((term) => new RegExp(`\\b${term}\\b`, 'gi'));

/**
 * An entity's friendly name with cover-type words (Rollo, Jalousie,
 * Shutter, ...) removed wherever they appear as whole words,
 * whitespace collapsed afterwards. When stripping would leave
 * nothing, the original name is returned unchanged. The entity id
 * is returned when there is no state or no name to start from.
 */
export function stripCoverType(entityId: string, hass: HomeAssistant): string {
  if (!hass.states[entityId]) return entityId;

  const originalName = friendlyNameOrObjectId(entityId, hass);
  if (!originalName) return entityId;

  let name = originalName;
  for (const pattern of coverTypePatterns) {
    pattern.lastIndex = 0;
    name = name.replace(pattern, '').trim();
  }

  const collapsed = name.replace(/\s+/g, ' ').trim();
  return collapsed.length > 0 ? collapsed : originalName;
}

// -- Floor and area ordering ----------------------------------------------

/**
 * Floor ids in display order: the ids listed in the configured
 * floor order first (unknown ids ignored, duplicates
 * collapsed), then every remaining floor in registry order. With
 * no order configured this is the registry order unchanged. Every
 * floor-grouped surface goes through here so they agree.
 */
export function getOrderedFloorIds(hass: HomeAssistant, display?: FloorsDisplay): string[] {
  const registryOrder = Object.keys(hass.floors);
  const requestedOrder = display?.order ?? [];
  if (requestedOrder.length === 0) return registryOrder;

  const knownFloors = new Set(registryOrder);
  const emitted = new Set<string>();
  const ordered: string[] = [];
  for (const floorId of requestedOrder) {
    if (knownFloors.has(floorId) && !emitted.has(floorId)) {
      emitted.add(floorId);
      ordered.push(floorId);
    }
  }
  for (const floorId of registryOrder) {
    if (!emitted.has(floorId)) ordered.push(floorId);
  }
  return ordered;
}

/**
 * Areas minus the ones hidden in the display config, ordered for
 * display: configured `order` first (area ids not listed come after
 * all listed ones, sorted by name among themselves), or plain
 * alphabetical by name when no order is configured. With
 * `useDefaultSort` the registry order survives instead (the hidden
 * filter still applies). The input array is not mutated — filtering
 * already produced the copy that gets sorted.
 */
export function getVisibleAreas(
  areas: AreaRegistryEntry[],
  displayConfig?: AreasDisplay,
  useDefaultSort?: boolean
): AreaRegistryEntry[] {
  const hiddenAreaIds = new Set(displayConfig?.hidden ?? []);
  const visibleAreas = areas.filter((area) => !hiddenAreaIds.has(area.area_id));

  if (useDefaultSort) return visibleAreas;

  const requestedOrder = displayConfig?.order ?? [];
  if (requestedOrder.length === 0) {
    visibleAreas.sort((a, b) => a.name.localeCompare(b.name));
    return visibleAreas;
  }

  // First mention wins, mirroring an indexOf-based ranking.
  const rankByAreaId = new Map<string, number>();
  requestedOrder.forEach((areaId, index) => {
    if (!rankByAreaId.has(areaId)) rankByAreaId.set(areaId, index);
  });
  visibleAreas.sort((a, b) => {
    const rankA = rankByAreaId.get(a.area_id);
    const rankB = rankByAreaId.get(b.area_id);
    if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
    if (rankA !== undefined) return -1;
    if (rankB !== undefined) return 1;
    return a.name.localeCompare(b.name);
  });
  return visibleAreas;
}

/**
 * `getVisibleAreas` over the areas carried by the `hass` object
 * itself, for callers that must not wait on Registry initialization.
 */
export function getVisibleAreasFromHass(
  hass: HomeAssistant,
  displayConfig?: AreasDisplay,
  useDefaultSort?: boolean
): AreaRegistryEntry[] {
  return getVisibleAreas(Object.values(hass.areas), displayConfig, useDefaultSort);
}

// -- Exclusion and recency --------------------------------------------------

/**
 * Whether an entity is excluded from the dashboard for any registry
 * reason (hidden, disabled-by-category, labels, config). The check
 * runs against the Registry's current snapshot keyed by entity id,
 * so the `hass` argument is accepted for signature symmetry and not
 * read.
 */
export function isEntityHiddenOrDisabled(entity: EntityRegistryEntry, _hass: HomeAssistant): boolean {
  return Registry.isEntityExcludedWithStateCategory(entity.entity_id);
}

/**
 * Sort comparator ordering entity ids by `last_changed`, newest
 * first. Ids without a state compare equal (0), leaving their
 * relative order to sort stability.
 */
export function sortByLastChanged(a: string, b: string, hass: HomeAssistant): number {
  const stateA = hass.states[a];
  const stateB = hass.states[b];
  if (!stateA || !stateB) return 0;
  return new Date(stateB.last_changed).getTime() - new Date(stateA.last_changed).getTime();
}

// -- Area context for summary tiles -------------------------------------------

/**
 * The name of the area an entity belongs to: its own registry area
 * when it has one, else its device's area, else `null`. An entity
 * area id that no longer resolves to a known area also yields
 * `null` — there is no fall-through to the device in that case,
 * the entity's own assignment is authoritative.
 */
export function getAreaNameForEntity(entityId: string, hass: HomeAssistant): string | null {
  const entity = Registry.getEntity(entityId);
  if (entity?.area_id) {
    return hass.areas?.[entity.area_id]?.name ?? null;
  }
  if (!entity?.device_id) return null;
  const deviceAreaId = Registry.getDevice(entity.device_id)?.area_id;
  if (!deviceAreaId) return null;
  return hass.areas?.[deviceAreaId]?.name ?? null;
}

/** `Area • name` when an area name is known, otherwise just `name`. */
export function joinAreaName(areaName: string | null | undefined, displayName: string): string {
  return areaName ? `${areaName} • ${displayName}` : displayName;
}

/**
 * Tile label carrying its area: `Area • Friendly name`, or the area
 * name alone when the entity has no friendly name. `null` when the
 * entity belongs to no area, signalling callers to leave the tile's
 * default name in place. Unlike the room-tile helpers this never
 * invents a name from the object id.
 */
export function areaQualifiedTileName(entityId: string, hass: HomeAssistant): string | null {
  const areaName = getAreaNameForEntity(entityId, hass);
  if (!areaName) return null;
  const friendlyName = hass.states[entityId]?.attributes?.friendly_name as string | undefined;
  return friendlyName ? joinAreaName(areaName, friendlyName) : areaName;
}

/**
 * Whether summary tiles should carry their area qualifier. The
 * general `show_area_in_summaries` flag enables it everywhere; the
 * older battery-scoped `show_area_in_battery_view` still counts as
 * an alias so existing configurations keep their behaviour. Only
 * the literal `true` enables either — other truthy values do not.
 */
export function showAreaInSummaries(config: OrielConfig): boolean {
  return config.show_area_in_summaries === true || config.show_area_in_battery_view === true;
}

/**
 * Stamp area-qualified names onto the tiles of a generated summary
 * view, in place, and return the same sections array. Only tiles
 * with a string entity id and no name of their own are touched;
 * headings, already-named tiles and area-less entities are left
 * exactly as they are. This is the one application point for the
 * flat summary views (batteries, security, climate, maintenance).
 */
export function applyAreaContextToSections(
  sections: LovelaceSectionConfig[],
  hass: HomeAssistant
): LovelaceSectionConfig[] {
  for (const section of sections) {
    const cards = (section as { cards?: Array<Record<string, unknown>> }).cards;
    if (!Array.isArray(cards)) continue;
    for (const card of cards) {
      if (card?.type !== 'tile' || typeof card.entity !== 'string' || card.name !== undefined) {
        continue;
      }
      const qualifiedName = areaQualifiedTileName(card.entity, hass);
      if (qualifiedName) card.name = qualifiedName;
    }
  }
  return sections;
}
