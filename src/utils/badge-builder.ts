// Header badges for people, for the overview view.
//
// Home Assistant reports a person entity's current zone as its state
// ("home" at home, otherwise the zone name), so surfacing `state` in the
// badge is enough to show where someone is. Each badge is a plain entity
// badge: the person's picture, their first name, and — depending on the
// chosen layout — their state and/or when it last changed.

import type { HomeAssistant } from '../types/homeassistant';
import type { LovelaceBadgeConfig } from '../types/lovelace';
import type { PersonData } from '../types/strategy';

/** How much a person badge shows beyond picture and name. */
export type PersonBadgeLayout = 'minimal' | 'with_state' | 'with_state_and_time';

/**
 * The `state_content` values each layout asks Home Assistant to render
 * inside the badge. An empty list means the badge shows no state line.
 */
const STATE_FIELDS_BY_LAYOUT: Record<PersonBadgeLayout, readonly string[]> = {
  minimal: [],
  with_state: ['state'],
  with_state_and_time: ['state', 'last_changed'],
};

/**
 * Build one entity badge per person who has a state and is not hidden in
 * the entity registry. Anyone else is simply left out.
 *
 * The badge carries a single state field as a bare string and several
 * fields as a list — that is the shape Home Assistant's entity badge
 * expects for `state_content`.
 */
export function createPersonBadges(
  persons: PersonData[],
  hass: HomeAssistant,
  layout: PersonBadgeLayout = 'with_state'
): LovelaceBadgeConfig[] {
  // Copy the layout's field list so every badge handed out from this call
  // shares the one list this call created. An unrecognised layout (only
  // reachable from untyped config) falls back to showing no state.
  const stateFields: readonly string[] = STATE_FIELDS_BY_LAYOUT[layout] ?? [];
  const showState = stateFields.length > 0;
  const stateContent = !showState ? undefined : stateFields.length === 1 ? stateFields[0] : [...stateFields];

  return persons
    .filter((person) => {
      if (!hass.states[person.entity_id]) return false;
      return hass.entities[person.entity_id]?.hidden !== true;
    })
    .map((person) => ({
      type: 'entity',
      entity: person.entity_id,
      name: person.name.split(' ')[0],
      show_entity_picture: true,
      show_state: showState,
      ...(showState ? { state_content: stateContent } : {}),
      show_name: true,
      show_icon: true,
      tap_action: { action: 'more-info' },
    }));
}
