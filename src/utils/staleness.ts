// Detecting sensor readings that have stopped arriving.
//
// A sensor can keep displaying its last value long after the
// integration stopped reporting: the state never becomes
// `unavailable`, it just stops moving. The helpers here recognise
// that case so the dashboard can flag it — the overview header
// counts such sensors, and room views can dim their badges — instead
// of presenting a frozen number as a live one.
//
// Freshness is judged on `last_updated`, the moment HA last received
// an update for the entity, not on `last_changed`: a reading that
// holds its value still refreshes `last_updated` as new reports
// arrive, while `last_changed` would look old for any steady value.
//
// Only measurement-style sensors are considered. A `sensor.*` entity
// counts as one when it declares `state_class: measurement` or when
// it reports a numeric value together with a unit. Sensors that
// merely mirror a mode, an identifier or a timestamp update only
// when that text changes and would otherwise be flagged permanently.

import type { HomeAssistant, HassEntity } from '../types/homeassistant';
import type { OrielConfig } from '../types/strategy';
import { Registry } from '../Registry';
import type { RegistryReader } from '../Registry';

/** Fallback freshness window, in minutes, when `stale_after` is unusable. */
export const DEFAULT_STALE_AFTER_MINUTES = 60;

const MS_PER_MINUTE = 60_000;

/** State strings that carry no reading to judge for freshness. */
const NO_READING_STATES: ReadonlySet<string> = new Set(['unavailable', 'unknown', 'none']);

/** The configured freshness window converted to milliseconds. */
export function staleThresholdMs(config: OrielConfig): number {
  const configured = config.stale_after;
  const minutes = typeof configured === 'number' && configured > 0 ? configured : DEFAULT_STALE_AFTER_MINUTES;
  return minutes * MS_PER_MINUTE;
}

/**
 * Whether a state looks like a periodically reporting measurement:
 * declared as one via `state_class`, or numeric with a unit.
 */
export function isMeasurementSensor(state: HassEntity | undefined): boolean {
  if (!state) return false;
  const attributes = (state.attributes ?? {}) as Record<string, unknown>;
  if (attributes.state_class === 'measurement') return true;
  const numericValue = state.state !== '' && state.state != null && !Number.isNaN(Number(state.state));
  return Boolean(attributes.unit_of_measurement) && numericValue;
}

/**
 * Whether a state still shows a reading whose `last_updated` is more
 * than `thresholdMs` before `now`. Missing states, readings that
 * already say `unavailable` / `unknown` / `none`, and missing or
 * unparseable timestamps are not stale — there is nothing to judge.
 */
export function isStateStale(state: HassEntity | undefined, thresholdMs: number, now: number = Date.now()): boolean {
  if (!state) return false;
  if (state.state == null || state.state === '' || NO_READING_STATES.has(state.state)) return false;
  if (!state.last_updated) return false;
  const updatedAtMs = Date.parse(state.last_updated);
  if (Number.isNaN(updatedAtMs)) return false;
  return now - updatedAtMs > thresholdMs;
}

/**
 * Count the stale measurement sensors in `hass`, skipping the ones
 * the user has hidden from the dashboard (labelled, hidden by
 * config, or hidden in the registry — the same exclusions the
 * unavailable-entity badge applies). Also returns the first stale
 * sensor found, as an anchor for that badge.
 */
export function collectStaleSensors(
  registry: RegistryReader,
  hass: HomeAssistant,
  thresholdMs: number,
  now: number = Date.now()
): { count: number; sampleId?: string } {
  let count = 0;
  let sampleId: string | undefined;
  for (const entityId of Object.keys(hass.states)) {
    if (!entityId.startsWith('sensor.')) continue;
    const state = hass.states[entityId] as HassEntity;
    if (!isMeasurementSensor(state) || !isStateStale(state, thresholdMs, now)) continue;
    if (registry.isExcludedByLabel(entityId)) continue;
    if (registry.isHiddenByConfig(entityId)) continue;
    if (registry.getEntity(entityId)?.hidden) continue;
    if (sampleId === undefined) sampleId = entityId;
    count++;
  }
  return { count, sampleId };
}
