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

// -- Supporting types ---------------------------------------------------

/**
 * Active theme state. Generated views honour `darkMode` when picking
 * icon colours; the rest describes the loaded theme set.
 */
export interface Themes {
  default_theme: string;
  default_dark_theme: string | null;
  /** Per-theme CSS variable maps, as stored by the frontend. */
  themes: Record<string, Record<string, string>>;
  darkMode: boolean;
  /** Name of the theme currently in effect. */
  theme: string;
}

/**
 * User's locale, as HA's `FrontendLocaleData`. The strategy reads
 * `locale.language` (falling back to `language`) for localisation.
 */
export interface FrontendLocaleData {
  language: string;
  number_format: 'language' | 'system' | 'comma_decimal' | 'decimal_comma' | 'space_comma' | 'none';
  time_format: 'language' | 'system' | '12' | '24';
  date_format: 'language' | 'system' | 'DMY' | 'MDY' | 'YMD';
  first_weekday: 'language' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';
  time_zone: 'local' | 'server';
}

/** Payload of a service call — mirrors HA's `callService` arguments. */
export interface ServiceCallRequest {
  domain: string;
  service: string;
  serviceData?: Record<string, unknown>;
  target?: HassServiceTarget;
}

/**
 * Result of a service call: the execution context, plus the response
 * payload when the service returns one (`returnResponse: true`).
 */
export interface ServiceCallResponse {
  context: { id: string; parent_id?: string; user_id?: string | null };
  response?: unknown;
}

// -- Main interface -----------------------------------------------------

export interface HomeAssistant {
  // Connection — the websocket link and its credentials.
  auth: Auth;
  connection: Connection;
  connected: boolean;

  // Registries — the strategy's primary data source. `entities` holds
  // the display projection of the entity registry (see registries.ts);
  // the rest are the plain registry entries.
  states: HassEntities;
  entities: Record<string, EntityRegistryEntry>;
  devices: Record<string, DeviceRegistryEntry>;
  areas: Record<string, AreaRegistryEntry>;
  floors: Record<string, FloorRegistryEntry>;

  // Services & core config.
  services: HassServices;
  config: HassConfig;

  // Locale & theme — used for localisation of generated labels.
  themes: Themes;
  language: string;
  locale: FrontendLocaleData;

  // Actions.
  callService(
    domain: string,
    service: string,
    serviceData?: Record<string, unknown>,
    target?: HassServiceTarget,
    notifyOnError?: boolean,
    returnResponse?: boolean
  ): Promise<ServiceCallResponse>;

  /** Send a websocket command and await its result. */
  callWS<T>(msg: MessageBase): Promise<T>;

  /** Send a websocket command without awaiting a result. */
  sendWS(msg: MessageBase): void;

  // Formatting helpers — HA's localised entity state/attribute strings.
  formatEntityState(stateObj: HassEntity, state?: string): string;

  formatEntityAttributeValue(stateObj: HassEntity, attribute: string, value?: unknown): string;

  formatEntityAttributeName(stateObj: HassEntity, attribute: string): string;

  // Deliberately absent: `hass.user`. The current consumer reads it
  // through a structural cast (utils/user-overrides.ts), so it is not
  // part of the strategy-facing contract yet.
}

// Re-export the websocket types callers reach through this module.
export type { HassEntities, HassEntity, HassConfig, HassServices, Connection, Auth, MessageBase, HassServiceTarget };
