// ====================================================================
// Registry entry types
// ====================================================================
// The four Home Assistant registries the strategy reads straight off
// the `hass` object: entities, devices, areas and floors.
//
// The shapes follow HA's own public registry entries:
//   - `hass.entities` carries the entity registry in its *display*
//     projection (what the `config/entity_registry/list_for_display`
//     websocket command returns), not the full registry payload — so
//     an entry only promises the display fields below. Call sites read
//     them defensively (`entry?.icon`) because individual fields can
//     be absent.
//   - devices, areas and floors are the plain registry entries.
//
// A field earns its place either by being read somewhere in this repo
// (marked in the doc comments) or by being part of HA's public entry
// shape, so callers can rely on the full registry picture.
// ====================================================================

// -- Entities (values of hass.entities) --------------------------------

/** The entity categories HA knows: `EntityCategory` in HA core. */
export type EntityCategory = 'config' | 'diagnostic';

/**
 * How one registered entity is presented to dashboards.
 *
 * Field groups:
 * - **Identity** — `entity_id` (the key the entry is stored under).
 * - **Placement** — `device_id` / `area_id`, which decide which room
 *   view or area card an entity surfaces in.
 * - **Display** — `name`, `icon`, `translation_key`, `has_entity_name`
 *   and `display_precision`, which decide the label and value
 *   formatting of generated tiles.
 * - **Classification** — `entity_category` (config/diagnostic entities
 *   are kept out of content sections), `platform` (the integration that
 *   registered the entity — used to filter mobile_app / battery_notes
 *   noise), `labels` (label-based exclusions such as `no_dboard`) and
 *   `hidden` (hidden entities never render).
 */
export interface EntityRegistryEntry {
  entity_id: string;
  /** Device the entity belongs to, if any. */
  device_id?: string | null;
  /** Area the entity is assigned to, if any. */
  area_id?: string | null;
  /** Registry name override; null/absent when the entity's default naming applies. */
  name?: string | null;
  /** Registry icon override; null/absent when the entity's default icon applies. */
  icon?: string | null;
  /** Registry labels (e.g. the `no_dboard` dashboard exclusion). */
  labels: string[];
  /** True when the entity is hidden from the UI. */
  hidden?: boolean;
  /** config/diagnostic classification, when present. */
  entity_category?: EntityCategory | null;
  /** Integration domain that registered the entity. */
  platform?: string;
  /** True when the friendly name follows HA's "Device › Entity" scheme. */
  has_entity_name?: boolean;
  /** Decimal places for state formatting; absent/undefined = HA default. */
  display_precision?: number;
  /** Translation key of the entity, when it names itself via translations. */
  translation_key?: string | null;
}

// -- Devices (values of hass.devices) -----------------------------------

/**
 * A registered device.
 *
 * Field groups:
 * - **Identity** — `id` (the registry key `entity.device_id` points at).
 * - **Naming** — user-facing name with its fallback chain
 *   (`name_by_user` → `name`) plus manufacturer/model/version facts
 *   used on maintenance and battery views.
 * - **Placement** — `area_id` (the device's own area) and
 *   `via_device_id` (upstream hub for child devices).
 * - **Integration wiring** — config-entry references, MAC/UPnP
 *   `connections`, integration `identifiers` and `configuration_url`.
 * - **Lifecycle** — `entry_type`, `disabled_by` and `labels`.
 */
export interface DeviceRegistryEntry {
  id: string;
  config_entries: string[];
  /** Physical/protocol connections as [type, identifier] pairs. */
  connections: [string, string][];
  /** Integration-specific identifiers as [domain, unique_id] pairs. */
  identifiers: [string, string][];
  manufacturer: string | null;
  model: string | null;
  model_id: string | null;
  /** Default device name; the fallback when no user override exists. */
  name: string | null;
  /** User-chosen name — preferred over `name` when set. */
  name_by_user: string | null;
  labels: string[];
  sw_version: string | null;
  hw_version: string | null;
  serial_number: string | null;
  /** Hub device this device hangs off, when it is a child device. */
  via_device_id: string | null;
  area_id: string | null;
  /** 'service' marks virtual/service devices (e.g. Browser Mod). */
  entry_type: 'service' | null;
  /** Why the device is disabled, when it is. */
  disabled_by: 'user' | 'integration' | 'config_entry' | null;
  /** Link to the device's own admin UI, when it has one. */
  configuration_url: string | null;
  /** Config entry the device was created by, when applicable. */
  primary_config_entry: string | null;
}

// -- Areas (values of hass.areas) ---------------------------------------

/**
 * A registered area.
 *
 * Field groups:
 * - **Identity** — `area_id` (the registry key) and `name`.
 * - **Placement** — `floor_id`, linking the area into a floor.
 * - **Climate controls** — `temperature_entity_id` /
 *   `humidity_entity_id`, the entities the user picked in the area
 *   settings; area cards surface them when they exist.
 * - **Metadata** — `icon`, `picture`, `labels`, `aliases`.
 */
export interface AreaRegistryEntry {
  area_id: string;
  name: string;
  icon: string | null;
  /** Floor the area sits on, when assigned. */
  floor_id: string | null;
  labels: string[];
  aliases: string[];
  picture: string | null;
  /** Climate control entity configured for this area, if any. */
  temperature_entity_id: string | null;
  humidity_entity_id: string | null;
}

// -- Floors (values of hass.floors) -------------------------------------

/**
 * A registered floor.
 *
 * Field groups:
 * - **Identity** — `floor_id` (the registry key), `name` and `level`
 *   (the storey number; drives floor-grouped ordering).
 * - **Metadata** — `icon`, `aliases`.
 */
export interface FloorRegistryEntry {
  floor_id: string;
  name: string;
  /** Storey number; null when the user did not assign one. */
  level: number | null;
  icon: string | null;
  aliases: string[];
}
