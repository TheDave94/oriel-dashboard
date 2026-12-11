// A stand-in `hass` for the unit suites.
//
// Strategy code receives the real object from HA; tests instead
// describe a miniature home with makeHass() and get back the same
// arrangement production reads: states keyed by entity id, plus
// entity, device, area and floor registries keyed by their own ids.
// Fields a spec omits fall back to the quiet defaults below, so the
// shape is identical from suite to suite.

import type { HomeAssistant } from '../../src/types/homeassistant';

type CategoryMark = 'config' | 'diagnostic' | null;

interface EntitySpec {
  entity_id: string;
  state?: string;
  attributes?: Record<string, unknown>;
  area_id?: string | null;
  device_id?: string | null;
  hidden_by?: string | null;
  disabled_by?: string | null;
  platform?: string;
  labels?: string[];
  entity_category?: CategoryMark;
  // Registry-less entities (HA never registered them): visible in
  // states only, so spec rows built by Registry never see them.
  stateOnly?: boolean;
  last_updated?: string;
  last_changed?: string;
}

interface DeviceSpec {
  id: string;
  area_id?: string | null;
  manufacturer?: string;
  model?: string;
}

interface AreaSpec {
  area_id: string;
  name: string;
  floor_id?: string | null;
  icon?: string | null;
}

interface FloorSpec {
  floor_id: string;
  name: string;
  level?: number | null;
  icon?: string | null;
}

export interface HassFixtureSpec {
  entities?: EntitySpec[];
  devices?: DeviceSpec[];
  areas?: AreaSpec[];
  floors?: FloorSpec[];
  language?: string;
  /** Loaded HA integrations (`hass.config.components`), e.g. ['logbook']. */
  components?: string[];
  /** HA core version (`hass.config.version`), e.g. '2026.3.1'. */
  version?: string;
}

const FALLBACK_STAMP = '2026-05-19T00:00:00+00:00';
const FALLBACK_LANGUAGE = 'en';

/** Registry projection of one spec row, mirroring HA's display entry. */
function registryRow(row: EntitySpec) {
  return {
    entity_id: row.entity_id,
    area_id: row.area_id ?? null,
    device_id: row.device_id ?? null,
    hidden_by: row.hidden_by ?? null,
    disabled_by: row.disabled_by ?? null,
    platform: row.platform,
    labels: row.labels ?? [],
    entity_category: row.entity_category ?? null,
    // HA exposes `hidden` as a resolved boolean; derive it the same
    // way, from whether anyone hid the entity.
    hidden: row.hidden_by != null,
  };
}

/** State projection of one spec row, timestamps backfilled. */
function stateRow(row: EntitySpec) {
  return {
    entity_id: row.entity_id,
    state: row.state ?? 'on',
    attributes: row.attributes ?? {},
    last_changed: row.last_changed ?? row.last_updated ?? FALLBACK_STAMP,
    last_updated: row.last_updated ?? FALLBACK_STAMP,
  };
}

/** Index rows by id, keeping the rows themselves and their order. */
function keyedBy<T>(rows: readonly T[] | undefined, idOf: (row: T) => string): Record<string, T> {
  const byId: Record<string, T> = {};
  for (const row of rows ?? []) byId[idOf(row)] = row;
  return byId;
}

/**
 * Expand a compact spec into the hass-like record the code under
 * test consumes. Floors keep spec order, matching registry order.
 */
export function makeHass(spec: HassFixtureSpec = {}): HomeAssistant {
  const states: Record<string, ReturnType<typeof stateRow>> = {};
  const entities: Record<string, ReturnType<typeof registryRow>> = {};
  for (const row of spec.entities ?? []) {
    states[row.entity_id] = stateRow(row);
    if (!row.stateOnly) entities[row.entity_id] = registryRow(row);
  }

  const language = spec.language ?? FALLBACK_LANGUAGE;
  const components = spec.components ?? [];
  return {
    states,
    entities,
    devices: keyedBy(spec.devices, (device) => device.id),
    areas: keyedBy(spec.areas, (area) => area.area_id),
    floors: keyedBy(spec.floors, (floor) => floor.floor_id),
    language,
    locale: { language },
    config: { components, version: spec.version },
  } as unknown as HomeAssistant;
}
