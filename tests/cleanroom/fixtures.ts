// ====================================================================
// Clean-room oracle fixtures
// ====================================================================
// Independently authored hass snapshots used to pin the strategy's
// output. Deliberately NOT built on tests/fixtures/hass.ts: that file
// came with the inherited test suite, and the oracle must not inherit
// its assumptions about registry shape.
//
// Everything here is static data (no clocks, no randomness) so a
// recorded corpus is reproducible byte for byte.
// ====================================================================

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface FixtureEntity {
  entity_id: string;
  state?: string;
  attributes?: Record<string, unknown>;
  area_id?: string;
  device_id?: string;
  device_class?: string;
  hidden_by?: string;
  disabled_by?: string;
  entity_category?: string;
  platform?: string;
  labels?: string[];
  last_changed?: string;
}

export interface FixtureSpec {
  areas: Array<{ area_id: string; name: string; floor_id?: string; icon?: string }>;
  floors?: Array<{ floor_id: string; name: string; level?: number }>;
  devices?: Array<Record<string, unknown>>;
  entities: FixtureEntity[];
  components?: string[];
  language?: string;
  version?: string;
}

const T = '2026-05-19T10:00:00+00:00';

/**
 * A house with enough shape to exercise every section and view:
 * two floors, five areas, and entities across the domains the strategy
 * groups, summarises and special-cases.
 */
export function houseFixture(language = 'en'): FixtureSpec {
  return {
    language,
    version: '2026.3.1',
    components: ['logbook', 'sun', 'weather', 'energy'],
    floors: [
      { floor_id: 'ground', name: 'Ground floor', level: 0 },
      { floor_id: 'upper', name: 'Upper floor', level: 1 },
    ],
    areas: [
      { area_id: 'living', name: 'Living room', floor_id: 'ground', icon: 'mdi:sofa' },
      { area_id: 'kitchen', name: 'Kitchen', floor_id: 'ground' },
      { area_id: 'bedroom', name: 'Bedroom', floor_id: 'upper' },
      { area_id: 'bath', name: 'Bathroom', floor_id: 'upper' },
      { area_id: 'garden', name: 'Garden' },
    ],
    devices: [
      { id: 'dev_lamp', area_id: 'living', name: 'Floor lamp', manufacturer: 'Acme', model: 'L1' },
      { id: 'dev_ceiling', area_id: 'kitchen', name: 'Ceiling light', manufacturer: 'Acme', model: 'C2' },
      { id: 'dev_shutter', area_id: 'living', name: 'Shutter', manufacturer: 'Acme', model: 'S1' },
      { id: 'dev_window', area_id: 'bedroom', name: 'Window contact', manufacturer: 'Acme', model: 'W1' },
      { id: 'dev_thermo', area_id: 'living', name: 'Thermostat', manufacturer: 'Acme', model: 'T1' },
      { id: 'dev_vac', area_id: 'living', name: 'Robot vacuum', manufacturer: 'Acme', model: 'V1' },
      { id: 'dev_cam', area_id: 'garden', name: 'Camera', manufacturer: 'Acme', model: 'K1' },
      { id: 'dev_lock', area_id: 'living', name: 'Front door', manufacturer: 'Acme', model: 'D1' },
      { id: 'dev_bat', area_id: 'bedroom', name: 'Bedroom sensor', manufacturer: 'Acme', model: 'B1' },
    ],
    entities: [
      // lights — on, off, dimmable, grouped
      { entity_id: 'light.floor_lamp', area_id: 'living', device_id: 'dev_lamp', state: 'on', attributes: { brightness: 200, friendly_name: 'Floor lamp' } },
      { entity_id: 'light.ceiling', area_id: 'kitchen', device_id: 'dev_ceiling', state: 'off', attributes: { friendly_name: 'Ceiling light' } },
      { entity_id: 'light.bedside', area_id: 'bedroom', state: 'on', attributes: { brightness: 51, friendly_name: 'Bedside' } },
      // covers — one per device class the room view splits out
      { entity_id: 'cover.living_shutter', area_id: 'living', device_id: 'dev_shutter', state: 'open', attributes: { current_position: 100, device_class: 'shutter', friendly_name: 'Living shutter' } },
      { entity_id: 'cover.bedroom_window', area_id: 'bedroom', device_id: 'dev_window', state: 'closed', attributes: { current_position: 0, device_class: 'window', friendly_name: 'Bedroom window' } },
      { entity_id: 'cover.bath_blind', area_id: 'bath', state: 'open', attributes: { current_position: 40, device_class: 'shade', friendly_name: 'Bath blind' } },
      // climate
      { entity_id: 'climate.living', area_id: 'living', device_id: 'dev_thermo', state: 'heat', attributes: { current_temperature: 21.5, temperature: 22, hvac_action: 'heating', friendly_name: 'Living thermostat' } },
      // sensors — battery, temperature, humidity, energy, power
      { entity_id: 'sensor.bed_sensor_battery', area_id: 'bedroom', device_id: 'dev_bat', state: '18', attributes: { device_class: 'battery', unit_of_measurement: '%', friendly_name: 'Bed sensor battery' } },
      { entity_id: 'sensor.living_temperature', area_id: 'living', device_id: 'dev_thermo', state: '21.5', attributes: { device_class: 'temperature', unit_of_measurement: '°C', friendly_name: 'Living temperature' } },
      { entity_id: 'sensor.bath_humidity', area_id: 'bath', state: '65', attributes: { device_class: 'humidity', unit_of_measurement: '%', friendly_name: 'Bath humidity' } },
      { entity_id: 'sensor.house_power', state: '420', attributes: { device_class: 'power', unit_of_measurement: 'W', friendly_name: 'House power' } },
      { entity_id: 'sensor.monthly_energy', state: '120', attributes: { device_class: 'energy', unit_of_measurement: 'kWh', friendly_name: 'Monthly energy' } },
      // binary sensors — door/window/motion
      { entity_id: 'binary_sensor.kitchen_door', area_id: 'kitchen', state: 'off', attributes: { device_class: 'door', friendly_name: 'Kitchen door' } },
      { entity_id: 'binary_sensor.hall_motion', area_id: 'living', state: 'off', attributes: { device_class: 'motion', friendly_name: 'Hall motion' } },
      // media, vacuum, lawn mower
      { entity_id: 'media_player.living_tv', area_id: 'living', state: 'playing', attributes: { media_title: 'Track', media_artist: 'Artist', friendly_name: 'Living TV' } },
      { entity_id: 'vacuum.robot', area_id: 'living', device_id: 'dev_vac', state: 'docked', attributes: { friendly_name: 'Robot' } },
      { entity_id: 'lawn_mower.garden', area_id: 'garden', state: 'docked', attributes: { friendly_name: 'Mower' } },
      // locks, switches, fans
      { entity_id: 'lock.front_door', area_id: 'living', device_id: 'dev_lock', state: 'locked', attributes: { friendly_name: 'Front door' } },
      { entity_id: 'switch.coffee', area_id: 'kitchen', state: 'off', attributes: { friendly_name: 'Coffee' } },
      { entity_id: 'fan.bedroom', area_id: 'bedroom', state: 'on', attributes: { percentage: 33, friendly_name: 'Bedroom fan' } },
      // camera, update (one config-category, the Shelly case)
      { entity_id: 'camera.garden', area_id: 'garden', device_id: 'dev_cam', state: 'idle', attributes: { friendly_name: 'Garden camera' } },
      { entity_id: 'update.core', state: 'on', attributes: { friendly_name: 'HA core' } },
      { entity_id: 'update.shelly_firmware', area_id: 'kitchen', state: 'on', entity_category: 'config', attributes: { friendly_name: 'Shelly firmware' } },
      // excluded shapes — hidden, disabled, no_dboard label, diagnostic
      { entity_id: 'light.hidden_lamp', area_id: 'living', state: 'on', hidden_by: 'user', attributes: { friendly_name: 'Hidden lamp' } },
      { entity_id: 'light.disabled_lamp', area_id: 'living', state: 'on', disabled_by: 'user', attributes: { friendly_name: 'Disabled lamp' } },
      { entity_id: 'light.excluded_lamp', area_id: 'living', state: 'on', labels: ['no_dboard'], attributes: { friendly_name: 'Excluded lamp' } },
      { entity_id: 'sensor.diag_rssi', area_id: 'living', state: '-60', entity_category: 'diagnostic', attributes: { friendly_name: 'RSSI' } },
      // people, sun, weather
      { entity_id: 'person.alex', state: 'home', attributes: { friendly_name: 'Alex' } },
      { entity_id: 'person.sam', state: 'not_home', attributes: { friendly_name: 'Sam' } },
      { entity_id: 'sun.sun', state: 'above_horizon', attributes: { next_dawn: T, next_dusk: T } },
      { entity_id: 'weather.home', state: 'sunny', attributes: { temperature: 18, friendly_name: 'Home' } },
      // stale + unavailable variants for the staleness/alerts paths
      { entity_id: 'sensor.stale_probe', area_id: 'kitchen', state: '1', last_changed: '2026-01-01T00:00:00+00:00', attributes: { device_class: 'temperature', unit_of_measurement: '°C', friendly_name: 'Stale probe' } },
      { entity_id: 'sensor.dead_probe', area_id: 'bath', state: 'unavailable', attributes: { friendly_name: 'Dead probe' } },
    ],
  };
}

/** Build the hass object shape the strategy reads. */
export function makeFixtureHass(spec: FixtureSpec): any {
  const states: Record<string, unknown> = {};
  const entities: Record<string, unknown> = {};
  const devices: Record<string, unknown> = {};
  const areas: Record<string, unknown> = {};
  const floors: Record<string, unknown> = {};

  for (const e of spec.entities) {
    const state = e.state ?? 'on';
    states[e.entity_id] = {
      entity_id: e.entity_id,
      state,
      attributes: { friendly_name: e.entity_id, ...(e.attributes ?? {}) },
      last_changed: e.last_changed ?? T,
      last_updated: e.last_changed ?? T,
    };
    entities[e.entity_id] = {
      entity_id: e.entity_id,
      area_id: e.area_id ?? null,
      device_id: e.device_id ?? null,
      name: null,
      original_name: null,
      platform: e.platform ?? 'test',
      // Evidenced by HA: `hidden` mirrors a non-null hidden_by.
      hidden: e.hidden_by != null,
      hidden_by: e.hidden_by ?? null,
      disabled: e.disabled_by != null,
      disabled_by: e.disabled_by ?? null,
      entity_category: e.entity_category ?? null,
      labels: e.labels ?? [],
      device_class: e.device_class ?? null,
      original_icon: null,
      icon: null,
      unique_id: e.entity_id,
    };
  }
  for (const d of spec.devices ?? []) devices[(d as any).id] = d;
  for (const a of spec.areas) areas[a.area_id] = a;
  for (const f of spec.floors ?? []) floors[f.floor_id] = f;

  return {
    states,
    entities,
    devices,
    areas,
    floors,
    language: spec.language ?? 'en',
    locale: { language: spec.language ?? 'en' },
    config: { components: spec.components ?? [], version: spec.version },
    callWS: async () => ({}),
    callService: async () => undefined,
    formatEntityState: (s: { state: string }) => s.state,
  };
}
