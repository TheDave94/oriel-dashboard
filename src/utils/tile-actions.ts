// ====================================================================
// Generated-tile overrides (#218)
// ====================================================================
// Oriel generates most of its tiles from area/registry discovery. Until
// now the only way to change where a generated tile points, or what its
// secondary line shows, was to hide it and rebuild an identical card by
// hand. This module applies user configuration to tiles AFTER the view
// builders have assembled them, so auto-discovery keeps working:
//
//   tile_actions:
//     global:        { action: more-info }
//     by_domain:     { cover: { action: toggle } }
//     by_area:       { living_room: { action: navigate, navigation_path: /lovelace/heating } }
//     by_entity:     { sensor.pv_power: { action: navigate, navigation_path: /lovelace/solar } }
//
//   cover_state_content: [state, current_position]
//
// Precedence is entity > area > domain > global. The override is applied
// last, so it also wins over the Bubble Card tap rewiring (that rewiring
// is a default the user opted into, not a decision about one entity).
// ====================================================================

import type { LovelaceCardConfig, LovelaceSectionConfig } from '../types/lovelace';
import type { OrielConfig, TileActionConfig, TileActionsConfig } from '../types/strategy';

const DEFAULT_COVER_STATE_CONTENT: Array<'state' | 'current_position' | 'last_changed'> = [
  'state',
  'current_position',
];

const COVER_STATE_CONTENT_KEYS = new Set(['state', 'current_position', 'last_changed']);

/**
 * Secondary line of a generated cover tile.
 *
 * Default changed in #218: `['state', 'current_position']` reads
 * "Closed · 0%" / "Open · 100%" instead of "100% · 6 hours ago", which
 * could not say whether 100% meant open or closed. `last_changed` remains
 * available for users who prefer the old line.
 */
export function coverStateContent(
  config: OrielConfig
): Array<'state' | 'current_position' | 'last_changed'> {
  const configured = config.cover_state_content;
  if (!Array.isArray(configured)) return DEFAULT_COVER_STATE_CONTENT;
  const cleaned: Array<'state' | 'current_position' | 'last_changed'> = [];
  for (const key of configured) {
    if (typeof key !== 'string' || !COVER_STATE_CONTENT_KEYS.has(key)) continue;
    if (cleaned.includes(key as 'state')) continue;
    cleaned.push(key as 'state' | 'current_position' | 'last_changed');
  }
  // An all-invalid array is a config mistake, not a request for no state.
  return cleaned.length > 0 ? cleaned : DEFAULT_COVER_STATE_CONTENT;
}

function domainOf(entityId: string): string {
  const dot = entityId.indexOf('.');
  return dot > 0 ? entityId.slice(0, dot) : entityId;
}

function pickAction(
  config: OrielConfig,
  entityId: string,
  areaId?: string
): TileActionConfig | undefined {
  const actions: TileActionsConfig | undefined = config.tile_actions;
  if (!actions) return undefined;
  return (
    actions.by_entity?.[entityId] ??
    (areaId ? actions.by_area?.[areaId] : undefined) ??
    actions.by_domain?.[domainOf(entityId)] ??
    actions.global
  );
}

/** Patch a single tile config in place; no-op for non-tile cards. */
function patchCard(card: LovelaceCardConfig, config: OrielConfig, areaId?: string): void {
  const type = (card as Record<string, unknown>).type;
  const entity = (card as Record<string, unknown>).entity;
  if (type !== 'tile' || typeof entity !== 'string') return;
  const action = pickAction(config, entity, areaId);
  if (action) {
    (card as Record<string, unknown>).tap_action = action;
  }
}

function walkCards(
  cards: LovelaceCardConfig[] | undefined,
  config: OrielConfig,
  areaId?: string
): void {
  if (!Array.isArray(cards)) return;
  for (const card of cards) {
    if (!card || typeof card !== 'object') continue;
    patchCard(card, config, areaId);
    // Stacks/grids nest their children under `cards`.
    walkCards((card as { cards?: LovelaceCardConfig[] }).cards, config, areaId);
  }
}

/**
 * Apply `tile_actions` to every generated tile in a view's sections.
 *
 * Runs a deep pass so tiles nested in stacks and grids are covered; a
 * `custom:*` card is left alone (its internals are not Lovelace tiles we
 * can address without guessing).
 */
export function applyTileActions(
  sections: LovelaceSectionConfig[],
  config: OrielConfig,
  areaId?: string
): void {
  if (!config.tile_actions) return;
  for (const section of sections) {
    if (!section || typeof section !== 'object') continue;
    walkCards((section as { cards?: LovelaceCardConfig[] }).cards, config, areaId);
  }
}
