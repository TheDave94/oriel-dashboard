// ====================================================================
// One room, one thermostat: Better Thermostat and the valves behind it
// ====================================================================
// Better Thermostat wraps one or more TRVs plus a room sensor into a single
// virtual climate entity (upstream 21). A dashboard that lists every climate
// entity then shows the room twice or three times: the BT entity, plus each TRV
// it already drives.
//
// There is no registry field saying "this climate entity is BT's". What there is:
// the registry `platform` (the integration that created the entity), and BT's own
// state attributes, which name the real TRVs. Both are read here — and if the
// attributes do not name them, nothing is removed. That restraint matters: this
// runs against every dashboard, and a wrong de-duplication would hide a
// thermostat somebody uses.

import type { HomeAssistant } from '../types/homeassistant';
import type { EntityRegistryEntry } from '../types/registries';

/** Registry platform of the Better Thermostat integration. */
const BETTER_THERMOSTAT_PLATFORM = 'better_thermostat';

/**
 * Climate entities that a Better Thermostat entity already drives.
 *
 * Detection is by registry `platform`, so it needs no guessing about names. The
 * underlying TRVs are found by scanning the BT entity's own attribute values for
 * `climate.*` ids that exist in `hass.states` — whatever BT calls that attribute
 * (`real_trv`, `real_trvs`, a nested dict), the value is an entity id, and that
 * is the only fact used.
 */
export function betterThermostatManagedIds(
  hass: HomeAssistant,
  entries: EntityRegistryEntry[]
): Set<string> {
  const managed = new Set<string>();
  for (const entry of entries) {
    if (entry.platform !== BETTER_THERMOSTAT_PLATFORM) continue;
    if (!entry.entity_id.startsWith('climate.')) continue;
    const state = hass.states[entry.entity_id];
    if (!state) continue;
    for (const id of climateIdsIn(state.attributes as Record<string, unknown>)) {
      if (id !== entry.entity_id) managed.add(id);
    }
  }
  return managed;
}

/** Every `climate.*` id mentioned anywhere in an attribute value. */
function climateIdsIn(value: unknown, depth = 0): string[] {
  if (depth > 3 || value === null || value === undefined) return [];
  if (typeof value === 'string') {
    return /^climate\.[a-z0-9_]+$/.test(value) ? [value] : [];
  }
  if (Array.isArray(value)) return value.flatMap((item) => climateIdsIn(item, depth + 1));
  if (typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).flatMap((item) =>
      climateIdsIn(item, depth + 1)
    );
  }
  return [];
}

/**
 * Drop the managed ids from a list, keeping the list's own order.
 *
 * Kept as a function rather than inline so the callers (room view, climate view,
 * summary tile) cannot drift on the "drop only what was found" rule.
 */
export function withoutManagedClimate(ids: string[], managed: Set<string>): string[] {
  if (managed.size === 0) return ids;
  return ids.filter((id) => !managed.has(id));
}
