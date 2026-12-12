// People row for the overview.
//
// Every visible person becomes one tile showing their picture and
// whereabouts. When the phone a person carries also exposes a charge
// sensor, that sensor earns a second, narrower tile next to theirs,
// tinted by how full the battery is. No people, no row at all.

import type { HomeAssistant, HassEntity } from '../types/homeassistant';
import type { LovelaceCardConfig, LovelaceSectionConfig } from '../types/lovelace';
import type { RegistryReader } from '../Registry';
import { localize } from '../utils/localize';

/** Normalise a person state's `source` attribute into tracker ids. */
function trackerIdsOf(person: HassEntity | undefined): string[] {
  const raw: unknown = person?.attributes?.source;
  if (typeof raw === 'string') return raw ? [raw] : [];
  if (!Array.isArray(raw)) return [];
  return raw.filter((entry): entry is string => typeof entry === 'string');
}

/** True when the entity looks like a percentage battery reading. */
function readsAsCharge(hass: HomeAssistant, candidateId: string): boolean {
  const snapshot = hass.states[candidateId];
  if (!snapshot) return false;
  const { device_class, unit_of_measurement } = snapshot.attributes;
  return device_class === 'battery' && unit_of_measurement === '%';
}

/**
 * The charge sensor belonging to a person, if their trackers lead to
 * one. Trackers are walked in order and, within each tracker, its
 * device's sensors in registry order — the first percentage battery
 * reading wins, exactly as a manual nested scan would find it.
 */
function chargeSensorFor(registry: RegistryReader, hass: HomeAssistant, personId: string): string | undefined {
  const siblingsOfTrackers = trackerIdsOf(hass.states[personId]).flatMap((trackerId) => {
    const ownerDevice = registry.getEntity(trackerId)?.device_id;
    return ownerDevice ? registry.getEntityIdsForDevice(ownerDevice) : [];
  });
  return siblingsOfTrackers.find(
    (candidateId) => candidateId.startsWith('sensor.') && readsAsCharge(hass, candidateId)
  );
}

/** Tint for a charge level: scarce is red, half-full amber, else green. */
function chargeTint(level: number): string {
  if (Number.isNaN(level)) return 'green';
  if (level < 20) return 'red';
  return level <= 50 ? 'amber' : 'green';
}

function personTile(personId: string): LovelaceCardConfig {
  return {
    type: 'tile',
    entity: personId,
    show_entity_picture: true,
    vertical: false,
    // Rendered as two stacked lines: place first, then when it changed.
    state_content: ['state', 'last_changed'],
  };
}

function chargeTile(sensorId: string, level: number): LovelaceCardConfig {
  return {
    type: 'tile',
    entity: sensorId,
    vertical: false,
    state_content: ['state'],
    color: chargeTint(level),
  };
}

function peopleHeading(): LovelaceCardConfig {
  return {
    type: 'heading',
    heading_style: 'title',
    heading: localize('sections.persons'),
    icon: 'mdi:account-group',
  };
}

export function createPersonsSection(
  registry: RegistryReader,
  hass: HomeAssistant,
  enabled: boolean,
  hideHeading: boolean = false
): LovelaceSectionConfig | null {
  if (!enabled) return null;

  // The registry list is already state-filtered against its own last
  // snapshot; intersect with the hass handed in here as well, so a
  // stale registry can never emit tiles for absent people.
  const present = registry.getVisibleEntityIdsForDomain('person').filter(
    (personId) => hass.states[personId] !== undefined
  );
  if (present.length === 0) return null;

  const cards: LovelaceCardConfig[] = hideHeading ? [] : [peopleHeading()];
  for (const personId of present) {
    cards.push(personTile(personId));
    const sensorId = chargeSensorFor(registry, hass, personId);
    if (sensorId) {
      const level = Number.parseFloat(hass.states[sensorId]?.state ?? '');
      cards.push(chargeTile(sensorId, level));
    }
  }
  return { type: 'grid', cards };
}
