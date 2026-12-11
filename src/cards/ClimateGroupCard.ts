// ====================================================================
// ORIEL CLIMATE GROUP CARD — reactive activity buckets
// ====================================================================
// The climate *view* buckets thermostats by hvac_action at generate()
// time. Home Assistant never re-runs a strategy's generate() on a state
// change, so a thermostat that starts heating stays filed under "idle"
// until the dashboard is reloaded — the view and reality disagree for as
// long as the tab stays open (upstream 546).
//
// This card does the same grouping on every `hass` update instead. It is
// the pattern the lights and covers cards already use: pool one
// `hui-tile-card` per entity, move them between heading groups as states
// change, never rebuild what did not change.
// ====================================================================

import type { HomeAssistant } from '../types/homeassistant';
import { withBubbleTapAction } from '../utils/bubble-integration';
import { joinAreaName, showAreaInSummaries } from '../utils/name-utils';
import type { OrielConfig } from '../types/strategy';

type ClimateBucket = 'heating' | 'cooling' | 'idle' | 'off';

interface ClimateCardConfig {
  type: string;
  /** Climate entities to group. */
  entities: string[];
  /** Heading text per bucket; falls back to the English label. */
  headings?: Partial<Record<ClimateBucket, string>>;
  /** Rewire taps to the Bubble Card pop-up, exactly as the static tiles do. */
  bubble_drawers?: boolean;
  /** Strategy config, for the area-context naming the static tiles got. */
  config?: OrielConfig;
}

type CardHost = HTMLElement & { hass?: HomeAssistant; setConfig?: (c: unknown) => void };

const BUCKETS: ClimateBucket[] = ['heating', 'cooling', 'idle', 'off'];

const DEFAULT_HEADINGS: Record<ClimateBucket, string> = {
  heating: 'Heating',
  cooling: 'Cooling',
  idle: 'Idle',
  off: 'Off',
};

const DEFAULT_ICONS: Record<ClimateBucket, string> = {
  heating: 'mdi:fire',
  cooling: 'mdi:snowflake',
  idle: 'mdi:thermostat',
  off: 'mdi:power-off',
};

/**
 * The activity bucket for one climate state. A reported `hvac_action`
 * wins; the coarse state is only consulted when no action is reported.
 * Off, unavailable and unknown always read as off.
 */
export function climateBucket(state: string | undefined, hvacAction: string | undefined): ClimateBucket {
  if (!state || state === 'off' || state === 'unavailable' || state === 'unknown') return 'off';
  if (hvacAction === 'heating' || hvacAction === 'preheating' || hvacAction === 'defrosting') {
    return 'heating';
  }
  if (hvacAction === 'cooling') return 'cooling';
  if (hvacAction === 'idle' || hvacAction === 'fan' || hvacAction === 'drying') return 'idle';
  if (state === 'heat') return 'heating';
  if (state === 'cool') return 'cooling';
  return 'idle';
}

/** Group entity ids by their current bucket, preserving config order. */
export function bucketClimateEntities(
  entities: string[],
  read: (id: string) => { state?: string; hvacAction?: string } | undefined
): Record<ClimateBucket, string[]> {
  const out: Record<ClimateBucket, string[]> = { heating: [], cooling: [], idle: [], off: [] };
  for (const id of entities) {
    const st = read(id);
    out[climateBucket(st?.state, st?.hvacAction)].push(id);
  }
  return out;
}

class OrielClimateGroupCard extends HTMLElement {
  private _config?: ClimateCardConfig;
  private _hass?: HomeAssistant;
  private _tiles = new Map<string, CardHost>();
  private _headings = new Map<ClimateBucket, CardHost>();

  setConfig(config: ClimateCardConfig): void {
    if (!config || !Array.isArray(config.entities)) {
      throw new Error('oriel-climate-group-card: entities[] is required');
    }
    this._config = config;
    this._render();
  }

  set hass(hass: HomeAssistant) {
    this._hass = hass;
    this._render();
  }

  get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  getCardSize(): number {
    return Math.max(1, Math.ceil((this._config?.entities.length ?? 1) / 2));
  }

  getGridOptions(): Record<string, unknown> {
    return { columns: 'full', rows: 'auto', min_rows: 1 };
  }

  private _tileFor(id: string): CardHost {
    let tile = this._tiles.get(id);
    if (!tile) {
      tile = document.createElement('hui-tile-card') as CardHost;
      let cfg: Record<string, unknown> = {
        type: 'tile',
        entity: id,
        vertical: false,
        features: [{ type: 'climate-hvac-modes' }],
        features_position: 'inline',
        state_content: ['hvac_action', 'current_temperature'],
      };

      // Parity with the static sections this card replaces, in both
      // directions: the area-qualified name when the dashboard asks for it,
      // and the Bubble Card tap rewiring when drawers are on. Dropping
      // either would make the reactive layout a silent downgrade.
      if (showAreaInSummaries((this._config?.config ?? {}) as never)) {
        const areaId = this._hass?.entities?.[id]?.area_id;
        const areaName = areaId ? this._hass?.areas?.[areaId]?.name : undefined;
        const base = (this._hass?.states[id]?.attributes?.friendly_name as string | undefined) ?? id;
        cfg = { ...cfg, name: joinAreaName(areaName, base) };
      }
      if (this._config?.bubble_drawers === true) {
        cfg = withBubbleTapAction(cfg, id);
      }

      tile.setConfig?.(cfg);
      this._tiles.set(id, tile);
    }
    tile.hass = this._hass;
    return tile;
  }

  private _headingFor(bucket: ClimateBucket, count: number): CardHost {
    const label = this._config?.headings?.[bucket] ?? DEFAULT_HEADINGS[bucket];
    let head = this._headings.get(bucket);
    if (!head) {
      head = document.createElement('hui-heading-card') as CardHost;
      this._headings.set(bucket, head);
    }
    head.setConfig?.({
      type: 'heading',
      heading: `${label} (${count})`,
      heading_style: 'title',
      icon: DEFAULT_ICONS[bucket],
    });
    head.hass = this._hass;
    return head;
  }

  private _render(): void {
    if (!this._config || !this._hass) return;

    const buckets = bucketClimateEntities(this._config.entities, (id) => {
      const st = this._hass?.states[id];
      if (!st) return undefined;
      return {
        state: st.state,
        hvacAction: st.attributes?.hvac_action as string | undefined,
      };
    });

    // Build the desired DOM order once, then move existing nodes into it.
    // Re-parenting a pooled node keeps its element and its state, which is
    // what makes the regroup cheap on every update.
    const desired: HTMLElement[] = [];
    for (const bucket of BUCKETS) {
      const ids = buckets[bucket];
      if (ids.length === 0) continue;
      desired.push(this._headingFor(bucket, ids.length));
      for (const id of ids) desired.push(this._tileFor(id));
    }

    let cursor = this.firstChild;
    for (const node of desired) {
      if (node === cursor) {
        cursor = cursor.nextSibling;
      } else {
        this.insertBefore(node, cursor);
      }
    }
    while (cursor) {
      const next = cursor.nextSibling;
      this.removeChild(cursor);
      cursor = next;
    }
  }
}

customElements.define('oriel-climate-group-card', OrielClimateGroupCard);
