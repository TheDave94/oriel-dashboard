// ====================================================================
// To-do card options that belong to the dashboard, not to the list
// ====================================================================
// The to-do section stays a plain emitter: one built-in `todo-list` card per
// entity, nothing more. Options that change how one of those built-in cards
// behaves are applied here, after the section is built, so the section itself
// keeps no knowledge of them.

import type { LovelaceSectionConfig } from '../types/lovelace';

/**
 * HA's own `hide_completed` on every to-do list card in `section`
 * (upstream 443). The key is added only when asked for, so a dashboard that
 * never set `todos_hide_completed` keeps the exact card config it always had.
 */
export function hideCompletedTodoItems(section: LovelaceSectionConfig): LovelaceSectionConfig {
  const cards = (section.cards ?? []).map((card) => {
    const config = card as { type?: string; hide_completed?: boolean };
    if (config.type !== 'todo-list') return card;
    if (config.hide_completed === true) return card;
    return { ...card, hide_completed: true } as typeof card;
  });
  return { ...section, cards };
}
