import type { HomeAssistant } from '../types/homeassistant';
import type { LovelaceCardConfig, LovelaceSectionConfig } from '../types/lovelace';
import type { RegistryReader } from '../Registry';
import { localize } from '../utils/localize';

// Overview section for calendars: one built-in calendar card fed with
// every visible calendar entity, or the subset the user picked in the
// strategy config. No calendars to show means no section at all.

/** Calendar ids the registry reports visible and that also have a live state here. */
function listedCalendarIds(registry: RegistryReader, hass: HomeAssistant): string[] {
  return registry.getVisibleEntityIdsForDomain('calendar').filter((entityId) => hass.states[entityId] !== undefined);
}

/**
 * Narrow the listed ids down to a configured choice. An empty or
 * absent choice means "everything listed"; a non-empty choice keeps
 * only its entries that are listed, in the order they were written.
 */
function chooseCalendars(listed: string[], configured: string[] | undefined): string[] {
  if (!Array.isArray(configured) || configured.length === 0) return listed;
  const listedSet = new Set(listed);
  return configured.filter((entityId) => listedSet.has(entityId));
}

/** The section title card, unless the caller asked for it to be omitted. */
function titleCard(hideHeading: boolean): LovelaceCardConfig[] {
  if (hideHeading) return [];
  return [
    {
      type: 'heading',
      heading_style: 'title',
      heading: localize('sections.agenda'),
      icon: 'mdi:calendar',
    },
  ];
}

export function createAgendaSection(
  registry: RegistryReader,
  hass: HomeAssistant,
  enabled: boolean,
  calendarEntities: string[] | undefined,
  hideHeading: boolean = false
): LovelaceSectionConfig | null {
  if (!enabled) return null;

  const chosen = chooseCalendars(listedCalendarIds(registry, hass), calendarEntities);
  if (chosen.length === 0) return null;

  return {
    type: 'grid',
    cards: [
      ...titleCard(hideHeading),
      {
        type: 'calendar',
        entities: chosen,
        initial_view: 'listWeek',
      },
    ],
  };
}
