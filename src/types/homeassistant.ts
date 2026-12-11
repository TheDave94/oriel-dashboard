// ====================================================================
// Home Assistant object
// ====================================================================
// Minimal typed view of the `hass` object Home Assistant hands to a
// Lovelace strategy. It carries only what the oriel strategy actually
// touches; everything else stays untyped on purpose.
//
// Derived from two sources:
// - this repo's call sites (which members are read or called), and
// - HA's public `HomeAssistant` shape / home-assistant-js-websocket
//   types for the members' own signatures.
//
// The object is composed from five documented facets — connection,
// registries, services, locale/theme and formatting helpers — each
// available as its own narrower type for callers that need only part
// of the surface. `HomeAssistant` itself keeps every member HA
// exposes to the strategy, with the same names and optionality.
// ====================================================================

import {
  HassEntities,
  HassEntity,
  HassConfig,
  HassServices,
  Connection,
  Auth,
  MessageBase,
  HassServiceTarget,
} from 'home-assistant-js-websocket';

import { EntityRegistryEntry, DeviceRegistryEntry, AreaRegistryEntry, FloorRegistryEntry } from './registries';

// -- Theme vocabulary ---------------------------------------------------

/**
 * CSS variable values for one theme, as stored by the frontend: a map
 * from theme name to that theme's variable map (custom-property name
 * → value).
 */
export type ThemeVariableMap = Record<string, Record<string, string>>;

/** Which themes are loaded and which are the defaults among them. */
export interface ThemeDefaultsFields {
  /** Name of the theme applied by default in light mode. */
  default_theme: string;
  /** Name of the dark-mode default theme, when HA has one configured. */
  default_dark_theme: string | null;
}

/** The theme currently in effect for the active user/session. */
export interface ActiveThemeFields {
  /** True when the active theme is being shown in its dark variant. */
  darkMode: boolean;
  /** Name of the theme currently in effect. */
  theme: string;
}

/**
 * Active theme state. Generated views honour `darkMode` when picking
 * icon colours; the rest describes the loaded theme set.
 */
export interface Themes extends ThemeDefaultsFields, ActiveThemeFields {
  /** Per-theme CSS variable maps, as stored by the frontend. */
  themes: ThemeVariableMap;
}

// -- Locale vocabulary ----------------------------------------------------

/**
 * How numbers are formatted: follow the language/system setting, or
 * pin the decimal/grouping separator pairing explicitly
 * (`'comma_decimal'`, `'decimal_comma'`, `'space_comma'`), or use no
 * grouping (`'none'`).
 */
export type FrontendNumberFormat = 'language' | 'system' | 'comma_decimal' | 'decimal_comma' | 'space_comma' | 'none';

/**
 * How times are formatted: follow the language/system setting, or pin
 * the hour cycle to 12-hour (`'12'`) or 24-hour (`'24'`).
 */
export type FrontendTimeFormat = 'language' | 'system' | '12' | '24';

/**
 * How dates are ordered: follow the language/system setting, or pin
 * the day/month/year component order explicitly.
 */
export type FrontendDateFormat = 'language' | 'system' | 'DMY' | 'MDY' | 'YMD';

/** Which weekday a week starts on, or follow the language/system setting. */
export type FrontendFirstWeekday =
  | 'language'
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

/** Which time zone timestamps are rendered in: the browser's local zone or the HA server's. */
export type FrontendTimeZone = 'local' | 'server';

/**
 * User's locale, as HA's `FrontendLocaleData`. The strategy reads
 * `locale.language` (falling back to `language`) for localisation.
 */
export interface FrontendLocaleData {
  /** Frontend language code (e.g. `'en'`, `'de'`) driving UI translations. */
  language: string;
  /** Number separator style the user selected in their locale settings. */
  number_format: FrontendNumberFormat;
  /** Clock style (12/24-hour) the user selected. */
  time_format: FrontendTimeFormat;
  /** Date component order the user selected. */
  date_format: FrontendDateFormat;
  /** Weekday a calendar week starts on, per user preference. */
  first_weekday: FrontendFirstWeekday;
  /** Zone (`'local'` browser or `'server'`) times are displayed in. */
  time_zone: FrontendTimeZone;
}

// -- Service-call vocabulary ----------------------------------------------

/**
 * Payload of a service call: keys are that service's own argument
 * names, so the vocabulary stays open per service.
 */
export type ServiceCallData = Record<string, unknown>;

/** Payload of a service call — mirrors HA's `callService` arguments. */
export interface ServiceCallRequest {
  /** Domain owning the service (e.g. `'light'`). */
  domain: string;
  /** Service name within the domain (e.g. `'turn_on'`). */
  service: string;
  /** Service-specific arguments, absent for argument-less services. */
  serviceData?: ServiceCallData;
  /** Entities/devices/areas the call targets, when scoped. */
  target?: HassServiceTarget;
}

/**
 * Execution context HA stamps on a service call: the id of the call
 * itself, optionally the parent call that triggered it, and the user
 * who ran it (`null` for system-initiated calls).
 */
export interface ServiceCallContext {
  /** Unique id of this service call's context. */
  id: string;
  /** Context id of the parent call, when this call was nested. */
  parent_id?: string;
  /** Id of the user who triggered the call; null/absent for system calls. */
  user_id?: string | null;
}

/**
 * Result of a service call: the execution context, plus the response
 * payload when the service returns one (`returnResponse: true`).
 */
export interface ServiceCallResponse {
  /** Context HA executed the call under. */
  context: ServiceCallContext;
  /** Service response data, present only when one was requested. */
  response?: unknown;
}

// -- Registry-by-id vocabularies -------------------------------------------

/** Display-projection entity registry entries, keyed by entity id. */
export type EntityRegistryById = Record<string, EntityRegistryEntry>;

/** Device registry entries, keyed by device id. */
export type DeviceRegistryById = Record<string, DeviceRegistryEntry>;

/** Area registry entries, keyed by area id. */
export type AreaRegistryById = Record<string, AreaRegistryEntry>;

/** Floor registry entries, keyed by floor id. */
export type FloorRegistryById = Record<string, FloorRegistryEntry>;

// -- HomeAssistant facets ---------------------------------------------------

/** The websocket link to HA and its credentials. */
export interface HassConnectionFields {
  /** Auth credentials for the websocket connection. */
  auth: Auth;
  /** Live websocket connection used for `callWS`/`sendWS`. */
  connection: Connection;
  /** True while the websocket connection is open. */
  connected: boolean;
}

/**
 * Registries — the strategy's primary data source. `entities` holds
 * the display projection of the entity registry (see registries.ts);
 * the rest are the plain registry entries.
 */
export interface HassRegistryFields {
  /** Live entity state objects, keyed by entity id. */
  states: HassEntities;
  /** Entity registry (display projection), keyed by entity id. */
  entities: EntityRegistryById;
  /** Device registry, keyed by device id. */
  devices: DeviceRegistryById;
  /** Area registry, keyed by area id. */
  areas: AreaRegistryById;
  /** Floor registry, keyed by floor id. */
  floors: FloorRegistryById;
}

/** Services, core config, and the calls that talk to HA. */
export interface HassServiceFields {
  /** Available services, keyed by domain. */
  services: HassServices;
  /** Core HA configuration (location, version, time zone, …). */
  config: HassConfig;

  /**
   * Call a service and await its completion; resolves with the call
   * context, plus the service response when `returnResponse` is set.
   */
  callService(
    domain: string,
    service: string,
    serviceData?: ServiceCallData,
    target?: HassServiceTarget,
    notifyOnError?: boolean,
    returnResponse?: boolean
  ): Promise<ServiceCallResponse>;

  /** Send a websocket command and await its result. */
  callWS<T>(msg: MessageBase): Promise<T>;

  /** Send a websocket command without awaiting a result. */
  sendWS(msg: MessageBase): void;
}

/** Locale & theme — used for localisation of generated labels. */
export interface HassLocaleFields {
  /** Loaded themes and the one currently in effect. */
  themes: Themes;
  /** Active frontend language code, when no fuller locale is present. */
  language: string;
  /** The user's full locale preferences. */
  locale: FrontendLocaleData;
}

/** HA's localised entity state/attribute formatting helpers. */
export interface HassFormattingFields {
  /** Localised display string for an entity's state value. */
  formatEntityState(stateObj: HassEntity, state?: string): string;

  /** Localised display string for one attribute value of an entity. */
  formatEntityAttributeValue(stateObj: HassEntity, attribute: string, value?: unknown): string;

  /** Localised display name for one attribute of an entity. */
  formatEntityAttributeName(stateObj: HassEntity, attribute: string): string;
}

/**
 * The `hass` object HA hands to a Lovelace strategy: its connection,
 * registries, services and locale facets, plus the formatting
 * helpers. Deliberately absent: `hass.user`. The current consumer
 * reads it through a structural cast (utils/user-overrides.ts), so
 * it is not part of the strategy-facing contract yet.
 */
export type HomeAssistant = HassConnectionFields &
  HassRegistryFields &
  HassServiceFields &
  HassLocaleFields &
  HassFormattingFields;

// Re-export the websocket types callers reach through this module.
export type { HassEntities, HassEntity, HassConfig, HassServices, Connection, Auth, MessageBase, HassServiceTarget };
