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
// Each entry is composed from documented field facets (placement,
// display, classification, naming, wiring, lifecycle, …) rather than
// written as one flat block, so the facet a caller needs — placement
// only, say, when routing an entity to a room — is also available as
// a standalone narrower type. The composed entry names below remain
// the full shapes HA hands over.
//
// A field earns its place either by being read somewhere in this repo
// (marked in the doc comments) or by being part of HA's public entry
// shape, so callers can rely on the full registry picture.
// ====================================================================

// -- Shared registry vocabulary --------------------------------------

/**
 * Text HA records as an explicit `null` when no value was supplied —
 * names, versions, identifiers and links a device or integration did
 * not report. Distinct from an absent key, which the optional (`?`)
 * facets use on their own fields.
 */
export type NullableString = string | null;

/**
 * One `[kind, value]` pair from a device's connection table or its
 * integration identifiers — e.g. `['mac', 'aa:bb:…']` for a network
 * address or `[domain, unique_id]` for an integration-local identity.
 */
export type RegistryStringPair = [string, string];

/**
 * Why a device is disabled, when it is: the user turned it off in the
 * UI (`'user'`), the owning integration disabled it (`'integration'`),
 * or the config entry it belongs to is disabled (`'config_entry'`).
 */
export type DeviceDisabledReason = 'user' | 'integration' | 'config_entry';

/**
 * Entry kind for virtual devices HA registers on behalf of an
 * integration rather than discovering on the network — `'service'`
 * (for example Browser Mod's synthetic device).
 */
export type DeviceEntryType = 'service';

// -- Entities (values of hass.entities) --------------------------------

/** The entity categories HA knows: `EntityCategory` in HA core. */
export type EntityCategory = 'config' | 'diagnostic';

/**
 * Where an entity is placed: the device it belongs to and/or the area
 * it is assigned to directly. These two fields decide which room view
 * or area card an entity surfaces in.
 */
export interface EntityPlacementFields {
  /** Device the entity belongs to, if any. */
  device_id?: NullableString;
  /** Area the entity is assigned to, if any. */
  area_id?: NullableString;
}

/**
 * How an entity is presented on dashboards: the registry-level name,
 * icon and translation key, whether its friendly name follows HA's
 * "Device › Entity" scheme, and the decimal precision HA wants for
 * formatting numeric states. Together they decide the label and
 * value formatting of generated tiles.
 */
export interface EntityDisplayFields {
  /** Registry name override; null/absent when the entity's default naming applies. */
  name?: NullableString;
  /** Registry icon override; null/absent when the entity's default icon applies. */
  icon?: NullableString;
  /** True when the friendly name follows HA's "Device › Entity" scheme. */
  has_entity_name?: boolean;
  /** Decimal places for state formatting; absent/undefined = HA default. */
  display_precision?: number;
  /** Translation key of the entity, when it names itself via translations. */
  translation_key?: NullableString;
}

/**
 * How HA classifies an entity for filtering: config/diagnostic
 * entities are kept out of content sections, `platform` names the
 * integration that registered it (used to filter mobile_app /
 * battery_notes noise), `labels` carry label-based exclusions such
 * as `no_dboard`, and hidden entities never render.
 */
export interface EntityClassificationFields {
  /** Registry labels (e.g. the `no_dboard` dashboard exclusion). */
  labels: string[];
  /** True when the entity is hidden from the UI. */
  hidden?: boolean;
  /** config/diagnostic classification, when present. */
  entity_category?: EntityCategory | null;
  /** Integration domain that registered the entity. */
  platform?: string;
}

/**
 * How one registered entity is presented to dashboards: its identity
 * key plus the placement, display and classification facets above.
 */
export interface EntityRegistryEntry extends EntityPlacementFields, EntityDisplayFields, EntityClassificationFields {
  /** The key the entry is stored under in `hass.entities`. */
  entity_id: string;
}

// -- Devices (values of hass.devices) ----------------------------------

/**
 * What a device calls itself and what reported it: the user-facing
 * name with its fallback chain (`name_by_user` → `name`) plus the
 * manufacturer, model and version facts shown on maintenance and
 * battery views. Every fact is `null` when the integration that
 * registered the device did not report one.
 */
export interface DeviceNamingFields {
  /** Manufacturer name as reported by the integration, if known. */
  manufacturer: NullableString;
  /** Model name as reported by the device/integration, if known. */
  model: NullableString;
  /** Model identifier string reported by the device, if it sends one. */
  model_id: NullableString;
  /** Default device name; the fallback when no user override exists. */
  name: NullableString;
  /** User-chosen name — preferred over `name` when set. */
  name_by_user: NullableString;
  /** Software/firmware version string reported by the device, if any. */
  sw_version: NullableString;
  /** Hardware version/revision string reported by the device, if any. */
  hw_version: NullableString;
  /** Serial number as reported by the device, if it exposes one. */
  serial_number: NullableString;
}

/**
 * Where a device sits: its own area assignment and, for child
 * devices, the hub device it hangs off (`via_device_id`).
 */
export interface DevicePlacementFields {
  /** Area the device itself is assigned to, if any. */
  area_id: NullableString;
  /** Hub device this device hangs off, when it is a child device. */
  via_device_id: NullableString;
}

/**
 * How a device is wired into HA: the config entries that created it,
 * its physical/protocol connections and integration identifiers, and
 * the link to its own admin UI when it has one.
 */
export interface DeviceWiringFields {
  /** Config entry ids this device was created under (usually one). */
  config_entries: string[];
  /** Physical/protocol connections as [type, identifier] pairs. */
  connections: RegistryStringPair[];
  /** Integration-specific identifiers as [domain, unique_id] pairs. */
  identifiers: RegistryStringPair[];
  /** Link to the device's own admin UI, when it has one. */
  configuration_url: NullableString;
  /** Config entry the device was created by, when applicable. */
  primary_config_entry: NullableString;
}

/** Device lifecycle state: service-entry kind, disable reason and labels. */
export interface DeviceLifecycleFields {
  /** Registry labels applied to the device by the user or integrations. */
  labels: string[];
  /** 'service' marks virtual/service devices (e.g. Browser Mod). */
  entry_type: DeviceEntryType | null;
  /** Why the device is disabled, when it is. */
  disabled_by: DeviceDisabledReason | null;
}

/** A registered device: its registry key plus the facets above. */
export interface DeviceRegistryEntry
  extends DeviceNamingFields, DevicePlacementFields, DeviceWiringFields, DeviceLifecycleFields {
  /** The registry key `entity.device_id` points at. */
  id: string;
}

// -- Areas (values of hass.areas) --------------------------------------

/** Where an area sits: the floor it belongs to, when one is assigned. */
export interface AreaPlacementFields {
  /** Floor the area sits on, when assigned. */
  floor_id: NullableString;
}

/**
 * The climate-control entities the user picked in the area settings.
 * Area cards surface exactly these when they exist — Oriel performs
 * no auto-detection for them (see CLAUDE.md).
 */
export interface AreaClimateFields {
  /** Climate control entity configured for this area, if any. */
  temperature_entity_id: NullableString;
  /** Humidity entity configured for this area, if any. */
  humidity_entity_id: NullableString;
}

/** Presentation metadata for an area: icon, picture, labels and aliases. */
export interface AreaMetadataFields {
  /** Icon name (e.g. an `mdi:` icon) shown for the area, if one is set. */
  icon: NullableString;
  /** Registry labels applied to the area by the user or integrations. */
  labels: string[];
  /** Additional names registered for this area. */
  aliases: string[];
  /** Picture shown for the area (URL or frontend path), if one is set. */
  picture: NullableString;
}

/** A registered area: identity plus placement, climate and metadata facets. */
export interface AreaRegistryEntry extends AreaPlacementFields, AreaClimateFields, AreaMetadataFields {
  /** The registry key areas are stored under in `hass.areas`. */
  area_id: string;
  /** Display name of the area. */
  name: string;
}

// -- Floors (values of hass.floors) -------------------------------------

/** Presentation metadata for a floor: icon and alternative names. */
export interface FloorMetadataFields {
  /** Icon name (e.g. an `mdi:` icon) shown for the floor, if one is set. */
  icon: NullableString;
  /** Additional names registered for this floor. */
  aliases: string[];
}

/** A registered floor: identity plus its storey number and metadata. */
export interface FloorRegistryEntry extends FloorMetadataFields {
  /** The registry key floors are stored under in `hass.floors`. */
  floor_id: string;
  /** Display name of the floor. */
  name: string;
  /** Storey number; null when the user did not assign one. */
  level: number | null;
}
