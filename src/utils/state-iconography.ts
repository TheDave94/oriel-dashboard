// State-dependent icons for tile cards.
//
// Home Assistant picks one icon per device class, which leaves
// covers and locks looking identical whatever they are doing. For a
// short list of domain + device-class combinations this module maps
// each relevant state to its own glyph — a garage door that is open
// gets the open-door glyph, and so on — and the room view applies
// the result when it builds tile cards. Combinations and states not
// listed here yield no icon, and the caller leaves HA's own icon
// choice in place.

import type { HassEntity, HomeAssistant } from '../types/homeassistant';

/** Icons keyed by state string, for one domain/device-class pair. */
type IconsByState = Record<string, string>;

/**
 * The override table, as `[`${domain}.${device_class}`, iconsByState]`
 * rows. The device class `_` is the bucket for entities of that
 * domain that carry no `device_class` attribute (the locks in the
 * room view reach this module that way).
 */
const ICON_ROWS: ReadonlyArray<readonly [string, IconsByState]> = [
  // Covers, by cover device class.
  [
    'cover.garage',
    { open: 'mdi:garage-open', closed: 'mdi:garage', opening: 'mdi:garage-alert', closing: 'mdi:garage-alert' },
  ],
  [
    'cover.gate',
    { open: 'mdi:gate-open', closed: 'mdi:gate', opening: 'mdi:gate-arrow-right', closing: 'mdi:gate-arrow-right' },
  ],
  ['cover.door', { open: 'mdi:door-open', closed: 'mdi:door-closed' }],
  ['cover.window', { open: 'mdi:window-open', closed: 'mdi:window-closed' }],
  ['cover.blind', { open: 'mdi:blinds-open', closed: 'mdi:blinds' }],
  ['cover.shade', { open: 'mdi:roller-shade', closed: 'mdi:roller-shade-closed' }],
  ['cover.curtain', { open: 'mdi:curtains', closed: 'mdi:curtains-closed' }],
  ['cover.shutter', { open: 'mdi:window-shutter-open', closed: 'mdi:window-shutter' }],
  ['cover.awning', { open: 'mdi:window-open-variant', closed: 'mdi:window-closed-variant' }],

  // Contact binary sensors, by binary-sensor device class.
  ['binary_sensor.door', { on: 'mdi:door-open', off: 'mdi:door-closed' }],
  ['binary_sensor.window', { on: 'mdi:window-open', off: 'mdi:window-closed' }],
  ['binary_sensor.garage_door', { on: 'mdi:garage-open', off: 'mdi:garage' }],
  ['binary_sensor.opening', { on: 'mdi:door-open', off: 'mdi:door-closed' }],
  ['binary_sensor.lock', { on: 'mdi:lock-open-variant', off: 'mdi:lock' }],

  // Locks, with and without a declared device class.
  ['lock._', { locked: 'mdi:lock', unlocked: 'mdi:lock-open-variant', jammed: 'mdi:lock-alert' }],
  ['lock.lock', { locked: 'mdi:lock', unlocked: 'mdi:lock-open-variant', jammed: 'mdi:lock-alert' }],
];

const ICONS_BY_DOMAIN_CLASS: Record<string, IconsByState> = Object.fromEntries(ICON_ROWS);

/**
 * The icon for an entity's current state, from the domain and
 * `device_class` of its state object. Falls back to the domain's
 * no-device-class bucket when the entity's exact class has no entry;
 * returns `undefined` when no bucket or state matches.
 */
export function pickIconForState(entity: HassEntity | undefined): string | undefined {
  if (!entity) return undefined;
  const domain = entity.entity_id.split('.')[0] ?? '';
  const deviceClass = (entity.attributes?.device_class as string | undefined) ?? '_';
  const iconsForClass = ICONS_BY_DOMAIN_CLASS[`${domain}.${deviceClass}`] ?? ICONS_BY_DOMAIN_CLASS[`${domain}._`];
  return iconsForClass?.[entity.state];
}

/** The icon for the entity named `entityId`, read from `hass.states`. */
export function pickIconForEntityId(hass: HomeAssistant, entityId: string): string | undefined {
  return pickIconForState(hass.states[entityId]);
}

/**
 * The tile config with its `icon` set from the entity's state. A
 * tile that already carries an `icon` value is returned unchanged —
 * an explicit choice beats the state-dependent one. When no icon
 * applies the tile is likewise returned unchanged.
 */
export function applyStateIcon<T extends Record<string, unknown>>(tile: T, hass: HomeAssistant, entityId: string): T {
  if ('icon' in tile && tile.icon !== undefined) return tile;
  const icon = pickIconForEntityId(hass, entityId);
  if (!icon) return tile;
  return { ...tile, icon };
}
