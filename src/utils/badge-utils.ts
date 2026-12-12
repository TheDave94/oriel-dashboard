// Which sensors and binary sensors earn a badge in a room view, and how
// those badges are coloured and labelled.
//
// Two callers share these decisions: the room view strategy, which builds
// the badges at dashboard-generation time, and the strategy editor, which
// lists badge candidates and per-badge name visibility. Keeping the rules
// here means both agree on what a badge candidate is.
//
// Colour keys are Home Assistant `device_class` values, plus the colour
// names entity badges accept. Temperature and humidity are deliberately
// absent from candidacy: a room's assigned climate sensors are rendered
// from the area's own HA settings instead of being auto-detected here.

import type { HomeAssistant } from '../types/homeassistant';

/** Badge colour per `device_class`, for classes that get a room badge. */
export const BADGE_COLOR_MAP: Record<string, string> = {
  temperature: 'red',
  humidity: 'indigo',
  pm1: 'orange',
  pm25: 'orange',
  pm10: 'orange',
  radon: 'purple',
  carbon_dioxide: 'green',
  volatile_organic_compounds: 'purple',
  illuminance: 'amber',
  battery: 'red',
  motion: 'yellow',
  occupancy: 'cyan',
  presence: 'cyan',
  moisture: 'blue',
  window: 'teal',
  door: 'teal',
  // Generic openings and garage doors are the same family as window/door
  // contacts, so they get the same colour (upstream 438, 486, 506).
  opening: 'teal',
  garage_door: 'teal',
  smoke: 'red',
  gas: 'red',
  wind_speed: 'blue',
  pressure: 'deep-purple',
  power: 'orange',
  energy: 'orange',
};

/**
 * The colour to paint one entity's badge with. The entity's
 * `device_class` decides when it has a mapped colour; otherwise the unit
 * of measurement decides for the two units that carry their own meaning
 * (lux for illuminance, g/m³ for absolute humidity). Anything else, and
 * any entity with no state at all, is grey.
 */
export function getColorForEntity(entityId: string, hass: HomeAssistant): string {
  const stateObj = hass.states[entityId];
  if (!stateObj) return 'grey';

  const deviceClass = stateObj.attributes?.device_class as string | undefined;
  const mapped = deviceClass ? BADGE_COLOR_MAP[deviceClass] : undefined;
  if (mapped) return mapped;

  const unit = stateObj.attributes?.unit_of_measurement as string | undefined;
  if (unit === 'lx') return 'amber';
  if (unit === 'g/m³') return 'blue';
  return 'grey';
}

/** Device classes of binary sensors that are worth a room badge. */
const BINARY_SENSOR_BADGE_CLASSES: ReadonlySet<string> = new Set([
  'motion',
  'occupancy',
  'presence',
  'window',
  'door',
  // A garage door and a plain `opening` contact are contacts like any other:
  // they tell you whether the room is shut. They drove the area cards and the
  // security view already but could never appear as room badges
  // (upstream 438, 486, 506).
  'garage_door',
  'opening',
  'smoke',
  'gas',
]);

/**
 * Sensor classes recognised by name in the entity id when the state does
 * not carry a `device_class` (or carries an unhelpful one). Each entry
 * pairs the class with the id fragments that give it away.
 */
const NAMED_SENSOR_BADGES: ReadonlyArray<{ deviceClass: string; idFragments: readonly string[] }> = [
  { deviceClass: 'pm1', idFragments: ['pm_1'] },
  { deviceClass: 'pm25', idFragments: ['pm_2_5', 'pm25'] },
  { deviceClass: 'pm10', idFragments: ['pm_10', 'pm10'] },
  { deviceClass: 'carbon_dioxide', idFragments: ['co2'] },
  { deviceClass: 'volatile_organic_compounds', idFragments: ['voc'] },
  { deviceClass: 'radon', idFragments: ['radon'] },
];

/** `pm1` written as a whole underscore-delimited token of the entity id. */
const PM1_TOKEN = /(^|_)pm1($|_)/;

/**
 * Whether an entity should be offered as a room badge.
 *
 * Sensors qualify by class or unit: batteries and soil moisture first,
 * then the air-quality classes, illuminance, absolute humidity, and
 * instantaneous power. Cumulative energy totals (Wh, kWh) are not badges
 * — a running total is not a live reading. Temperature and humidity
 * readings never qualify, however they are labelled.
 *
 * Binary sensors qualify purely by class.
 *
 * Battery sensors qualify here unconditionally; whether a particular
 * battery is low enough to badge is the caller's decision.
 */
export function isBadgeCandidate(
  domain: string,
  deviceClass: string | undefined,
  unit: string | undefined,
  entityId: string
): boolean {
  if (domain === 'binary_sensor') {
    return deviceClass !== undefined && BINARY_SENSOR_BADGE_CLASSES.has(deviceClass);
  }
  if (domain !== 'sensor') return false;

  // Batteries and soil moisture outrank the climate exclusions below:
  // a soil probe reports in % just like humidity, but it is a plant
  // reading, not room air.
  if (deviceClass === 'battery' || entityId.includes('battery')) return true;
  if (deviceClass === 'moisture') return true;

  // Room climate comes from the area's assigned sensors, not from
  // auto-detection — recognised by class or by temperature/percent units.
  if (deviceClass === 'temperature' || deviceClass === 'humidity') return false;
  if (unit === '°C' || unit === '°F' || unit === '%') return false;

  // Air-quality and gas classes, by class or by entity-id spelling. The
  // pm1 class is in the table; its underscore-token spelling needs the
  // pattern above because `pm_1` is already covered as a fragment.
  const namedByClassOrId = NAMED_SENSOR_BADGES.some(
    (badge) => deviceClass === badge.deviceClass || badge.idFragments.some((fragment) => entityId.includes(fragment))
  );
  if (namedByClassOrId) return true;
  if (PM1_TOKEN.test(entityId)) return true;

  // Light level, absolute humidity, and live power draw.
  if (deviceClass === 'illuminance' || unit === 'lx') return true;
  if (unit === 'g/m³') return true;
  if (deviceClass === 'power' || unit === 'W' || unit === 'kW') return true;
  // Radon frequently has no device_class; the unit is the only signal.
  if (unit === 'Bq/m³' || unit === 'Bq/m3' || unit === 'pCi/L') return true;

  return false;
}

/**
 * Whether a badge shows its entity name unless the user says otherwise.
 * Only window and door contacts get names by default — a room can have
 * several of them, and an unlabelled teal badge says nothing.
 */
export function isDefaultShowName(deviceClass: string | undefined): boolean {
  return (
    deviceClass === 'window' ||
    deviceClass === 'door' ||
    deviceClass === 'garage_door' ||
    deviceClass === 'opening'
  );
}

/**
 * Settle the name-visibility of one badge: an explicit hide beats an
 * explicit show, and either beats the default.
 */
export function resolveShowName(
  entityId: string,
  defaultShowName: boolean,
  namesVisible: Set<string> | null | undefined,
  namesHidden: Set<string> | null | undefined
): boolean {
  if (namesHidden?.has(entityId)) return false;
  if (namesVisible?.has(entityId)) return true;
  return defaultShowName;
}
