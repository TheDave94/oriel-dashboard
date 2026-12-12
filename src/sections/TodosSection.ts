import type { HomeAssistant } from '../types/homeassistant';
import type { LovelaceCardConfig, LovelaceSectionConfig } from '../types/lovelace';
import { Registry } from '../Registry';
import { localize } from '../utils/localize';

// Overview section for to-do lists: one built-in todo-list card per
// todo entity shown. The section disappears entirely when there is
// nothing to list.

/** Todo ids the registry reports visible and that also have a live state here. */
function listedTodoIds(hass: HomeAssistant): string[] {
  return Registry.getVisibleEntityIdsForDomain('todo').filter((entityId) => hass.states[entityId] !== undefined);
}

/** Configured subset of the listed ids, or all listed ids when no subset is set. */
function chooseTodos(listed: string[], configured: string[] | undefined): string[] {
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
      heading: localize('sections.todos'),
      icon: 'mdi:format-list-checks',
    },
  ];
}

export function createTodosSection(
  hass: HomeAssistant,
  enabled: boolean,
  todoEntities: string[] | undefined,
  hideHeading: boolean = false,
  hideCompleted: boolean = false
): LovelaceSectionConfig | null {
  if (!enabled) return null;

  const chosen = chooseTodos(listedTodoIds(hass), todoEntities);
  if (chosen.length === 0) return null;

  return {
    type: 'grid',
    cards: [
      ...titleCard(hideHeading),
      ...chosen.map(
        (entityId): LovelaceCardConfig => ({
          type: 'todo-list',
          entity: entityId,
          // HA's own card option (upstream 443); omitted rather than set to
          // false so the card keeps its native default.
          ...(hideCompleted ? { hide_completed: true } : {}),
        })
      ),
    ],
  };
}
