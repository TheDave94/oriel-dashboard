// ====================================================================
// COVERS GROUP CARD — Reactive card for open/closed cover groups (LitElement)
// ====================================================================

import { LitElement, html, css, nothing, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import type { HomeAssistant } from '../types/homeassistant';
import type { AreaRegistryEntry } from '../types/registries';
import { Registry } from '../Registry';
import { trackHassUpdate } from '../utils/debug';
import { localize } from '../utils/localize';
import { showAreaInSummaries, joinAreaName, getOrderedFloorIds } from '../utils/name-utils';
import { withBubbleTapAction } from '../utils/bubble-integration';
import { coverStateContent } from '../utils/tile-actions';
import { effectiveCoverPosition, effectiveCoverState } from '../utils/cover-state';

interface CardHost extends HTMLElement {
  hass?: HomeAssistant;
  setConfig(cfg: Record<string, unknown>): void;
}

declare global {
  interface Window {
    customCards?: Array<{ type: string; name: string; description: string }>;
  }
}

interface CoversPanelConfig {
  config?: unknown;
  group_type: 'open' | 'closed' | 'partially_open';
  show_partially_open?: boolean;
  /** Keep a cover group's members next to their parent (upstream 536). */
  nested_groups?: boolean;
  device_classes?: string[];
  heading_open?: string;
  heading_closed?: string;
  heading_partial?: string;
  batch_open_text?: string;
  batch_close_text?: string;
  icon_open?: string;
  icon_closed?: string;
  icon_partial?: string;
  group_by_floors?: boolean;
  density?: 'comfortable' | 'compact';
  bubble_drawers?: boolean;
  /** Covers whose hardware reads backwards (upstream 17). */
  inverted_entities?: string[];
}

interface CoverFloorBucket {
  floorId: string | null;
  floorName: string;
  floorIcon: string;
  members: string[];
}

const STRIP_WORDS = [
  'Rollo',
  'Rollladen',
  'Jalousie',
  'Vorhang',
  'Gardine',
  'Rolladen',
  'Beschattung',
  'Raffstore',
  'Fenster',
  'Cover',
  'Blind',
  'Curtain',
  'Shade',
  'Shutter',
  'Window',
  'Markise',
  'Awning',
];
const STRIP_PATTERNS = STRIP_WORDS.map((w) => new RegExp(`^${w}\\s+|\\s+${w}$`, 'gi'));

const FALLBACK_CLASSES = ['awning', 'blind', 'curtain', 'shade', 'shutter', 'window'];

interface CoverFields {
  device_class?: string;
  current_position?: number;
}
/**
 * Which of the three groups a cover belongs to, as a pure decision.
 *
 * Extracted so the boundary rules can be tested without mounting the card:
 * a moving cover sits at a boundary while in transit (opening reports 0 %,
 * closing reports 100 %), and with `show_partially_open` on it matched
 * neither group and vanished from the dashboard mid-travel (upstream 481). A cover
 * in state 'unknown' matched nothing at all and was invisible and
 * uncounted (upstream 454/474).
 */
/**
 * Order covers so a group's members follow their parent (upstream 536).
 *
 * `membersOf` supplies the child ids a cover exposes (its own `entity_id`
 * attribute). Only ids already in `ids` are nested — a member the group
 * filter excluded is not resurrected — and a membership cycle is walked
 * once, so a malformed group cannot loop.
 */
export function orderNestedCovers(
  ids: string[],
  membersOf: (id: string) => string[]
): string[] {
  const selected = new Set(ids);
  const childrenOf = new Map<string, string[]>();
  const isChild = new Set<string>();
  for (const id of ids) {
    const kids = membersOf(id).filter((m) => selected.has(m) && m !== id);
    if (kids.length === 0) continue;
    childrenOf.set(id, kids);
    kids.forEach((k) => isChild.add(k));
  }
  if (childrenOf.size === 0) return ids;

  const out: string[] = [];
  const seen = new Set<string>();
  const emit = (id: string, depth: number): void => {
    if (depth > 8 || seen.has(id)) return;
    seen.add(id);
    out.push(id);
    for (const kid of childrenOf.get(id) ?? []) emit(kid, depth + 1);
  };
  for (const id of ids) if (!isChild.has(id)) emit(id, 0);
  for (const id of ids) emit(id, 0);
  return out;
}

export function coverMatchesGroup(
  kind: 'open' | 'closed' | 'partially_open',
  state: string | undefined,
  position: number | undefined,
  partialSeparate: boolean,
  closedThreshold = 0
): boolean {
  const hasPos = typeof position === 'number';
  const moving = state === 'opening' || state === 'closing';

  // A cover that stops just short of 0 % is closed in every sense the user
  // cares about. Only applied when a threshold is configured, so the default
  // path stays byte-identical to the pre-option behaviour.
  if (closedThreshold > 0 && hasPos && position <= closedThreshold && !moving) {
    return kind === 'closed';
  }

  if (kind === 'partially_open') {
    return (state === 'open' || moving) && hasPos && position > 0 && position < 100;
  }

  if (kind === 'open') {
    if (state !== 'open' && state !== 'opening') return false;
    if (!partialSeparate) return true;
    if (!hasPos || position >= 100) return true;
    // Just started opening: still on its way to open, so it belongs here
    // rather than nowhere.
    return moving && position <= 0;
  }

  // closed
  if (state === 'closed' || state === 'unknown') return true;
  if (state !== 'closing') return false;
  if (partialSeparate && hasPos && position > 0 && position < 100) return false;
  return true;
}

const fieldsOf = (st: { attributes?: Record<string, unknown> } | undefined): CoverFields =>
  (st?.attributes ?? {}) as CoverFields;

class OrielCoversGroupCard extends LitElement {
  @property({ attribute: false }) accessor hass: HomeAssistant | undefined;

  private panelCfg!: CoversPanelConfig;
  private classFilter!: string[];
  private poolSet: Set<string> | null = null;
  private areaMemo: Map<string, string | null> | null = null;
  private lastSig = '';

  private _tileCards: Map<string, CardHost> = new Map();
  private topHeading: CardHost | null = null;
  private _floorHeadingCards: Map<string, CardHost> = new Map();

  static styles = css`
    :host {
      display: block;
      container-type: inline-size;
      container-name: oriel-covers;
      --oriel-gap: var(--ha-space-2, 8px);
      --oriel-tile-min: 300px;
    }
    @container oriel-covers (max-width: 400px) {
      :host {
        --oriel-gap: var(--ha-space-1, 6px);
        --oriel-tile-min: 260px;
      }
    }
    :host([density="compact"]) {
      --oriel-gap: var(--ha-space-1, 6px) !important;
      --oriel-tile-min: 280px !important;
    }
    :host([density="comfortable"]) {
      --oriel-gap: var(--ha-space-2, 8px) !important;
      --oriel-tile-min: 300px !important;
    }
    :host([hidden]) {
      display: none;
    }
    .veil-stack {
      display: flex;
      flex-direction: column;
      gap: var(--oriel-gap);
      width: 100%;
    }
    .veil-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(var(--oriel-tile-min), 1fr));
      gap: var(--oriel-gap);
    }
    .floor-wrap {
      display: flex;
      flex-direction: column;
      gap: var(--oriel-gap);
    }
  `;

  setConfig(config: CoversPanelConfig): void {
    this.panelCfg = config;
    this.classFilter = config.device_classes || FALLBACK_CLASSES;
    if (config.density === 'compact') {
      this.setAttribute('density', 'compact');
    } else {
      this.removeAttribute('density');
    }
  }

  getGridOptions(): {
    columns: number | 'full';
    rows: number | 'auto';
    min_columns?: number;
    min_rows?: number;
    max_rows?: number;
  } {
    return { columns: 'full', rows: 'auto' };
  }

  protected willUpdate(changed: PropertyValues): void {
    if (!changed.has('hass') || !this.hass) return;
    trackHassUpdate('covers-group');
    const prev = changed.get('hass') as HomeAssistant | undefined;

    if (!prev || prev.entities !== this.hass.entities) {
      this.poolSet = null;
      this.areaMemo = null;
      this.flushPool();
    }

    if (!this.poolSet) {
      if (!Registry.initialized) return;
      this.poolSet = new Set(this.seedPool(this.hass));
    }

    this.pushHass(this.hass);
  }

  private pushHass(hass: HomeAssistant): void {
    if (this.topHeading) this.topHeading.hass = hass;
    this._tileCards.forEach((host) => {
      host.hass = hass;
    });
    this._floorHeadingCards.forEach((host) => {
      host.hass = hass;
    });
  }

  private flushPool(): void {
    if (this._tileCards.size === 0) return;
    this._tileCards.forEach((host) => {
      if (host.parentNode) host.parentNode.removeChild(host);
    });
    this._tileCards.clear();
    this.lastSig = '';
  }

  private seedPool(hass: HomeAssistant): string[] {
    return Registry.reader().getVisibleEntityIdsForDomain('cover').filter((id) => {
      const st = hass.states[id];
      if (!st) return false;
      const dc = fieldsOf(st).device_class;
      if (!dc) return this.classFilter.length > 1;
      return this.classFilter.includes(dc);
    });
  }

  private matchingCovers(): string[] {
    if (!this.hass || !this.poolSet) return [];
    const kind = this.panelCfg.group_type;
    const partialSeparate = this.panelCfg.show_partially_open === true;

    const matched: string[] = [];
    for (const id of this.poolSet) {
      const st = this.hass.states[id];
      if (!st) continue;

      const cfgObj = (this.panelCfg.config ?? {}) as Record<string, unknown>;
      const threshold = Number(cfgObj['cover_closed_threshold'] ?? 0);
      // Inverted covers are judged by the reading the user sees (upstream 17),
      // so a blind that reports "closed" while standing open lands in the group
      // that matches the window, not the one that matches the field.
      const inversion = { cover_inverted_entities: this.panelCfg.inverted_entities };
      if (
        coverMatchesGroup(
          kind,
          effectiveCoverState(id, st.state, inversion),
          effectiveCoverPosition(id, fieldsOf(st).current_position, inversion),
          partialSeparate,
          Number.isFinite(threshold) ? threshold : 0
        )
      ) {
        matched.push(id);
      }
    }

    // Copy before recursing: nestMembers returns its input unchanged when
    // nesting is off, and clearing `matched` first would empty that alias.
    const nested = this.nestMembers([...matched]);
    matched.length = 0;
    matched.push(...nested);
    matched.sort((a, b) => {
      const sa = this.hass?.states[a];
      const sb = this.hass?.states[b];
      if (!sa || !sb) return 0;
      return new Date(sb.last_changed).getTime() - new Date(sa.last_changed).getTime();
    });

    return matched;
  }

  private areaFor(id: string): string | null {
    if (!this.areaMemo) this.areaMemo = new Map();
    if (this.areaMemo.has(id)) return this.areaMemo.get(id) ?? null;
    const entry = Registry.reader().getEntity(id);
    let areaId: string | null = entry?.area_id ?? null;
    if (!areaId && entry?.device_id) {
      const dev = Registry.reader().getDevice(entry.device_id);
      areaId = dev?.area_id ?? null;
    }
    this.areaMemo.set(id, areaId);
    return areaId;
  }

  /**
   * Order matched covers so that a cover-group's members follow their parent
   * (upstream 536). Off unless `nested_groups` is set: the flat order is what
   * every existing dashboard shows.
   *
   * Members come from a cover entity's own `entity_id` attribute — that is
   * how Home Assistant exposes a group helper or an integration group. A
   * member that the group filter did not select (an unavailable child, a
   * member of another device class) is simply not shown rather than being
   * resurrected, so nesting never overrides the group's own rules.
   */
  private nestMembers(ids: string[]): string[] {
    if (this.panelCfg.nested_groups !== true || !this.hass) return ids;
    const membersOf = (id: string): string[] => {
      const members = this.hass?.states[id]?.attributes?.entity_id;
      return Array.isArray(members)
        ? members.filter((m): m is string => typeof m === 'string' && m.startsWith('cover.'))
        : [];
    };
    return orderNestedCovers(ids, membersOf);
  }

  private bucketByFloor(ids: string[]): CoverFloorBucket[] {
    if (!this.hass) return [];

    const areaToFloor = new Map<string, string | null>();
    Object.values(this.hass.areas).forEach((area: AreaRegistryEntry) => {
      areaToFloor.set(area.area_id, area.floor_id ?? null);
    });

    const buckets = new Map<string | null, string[]>();
    for (const id of ids) {
      const areaId = this.areaFor(id);
      const floorId = areaId ? (areaToFloor.get(areaId) ?? null) : null;
      const list = buckets.get(floorId);
      if (list) list.push(id);
      else buckets.set(floorId, [id]);
    }

    const floors = this.hass.floors;
    const displayCfg = (this.panelCfg.config as { floors_display?: unknown } | undefined)?.floors_display;
    const ordered = getOrderedFloorIds(this.hass, displayCfg as never);
    const keys: (string | null)[] = [
      ...ordered.filter((fid) => buckets.has(fid)),
      ...(buckets.has(null) ? [null] : []),
    ];

    return keys.map((fid) => {
      const floor = fid ? floors[fid] : null;
      return {
        floorId: fid,
        floorName: floor?.name || localize('lights.floor_other'),
        floorIcon: floor?.icon || 'mdi:home-outline',
        members: buckets.get(fid) ?? [],
      };
    });
  }

  private domKey(fid: string | null): string {
    return fid ?? '_none';
  }

  private shortName(id: string): string {
    const st = this.hass?.states[id];
    if (!st) return id;
    let label = (st.attributes.friendly_name as string | undefined) || id;
    for (const pat of STRIP_PATTERNS) {
      pat.lastIndex = 0;
      label = label.replace(pat, '');
    }
    return label.trim() || (st.attributes.friendly_name as string) || id;
  }

  private headingFor(
    ids: string[],
    floorLabel?: string,
    floorIcon?: string
  ): Record<string, unknown> {
    const kind = this.panelCfg.group_type;
    const openTxt = this.panelCfg.batch_open_text || localize('covers.open_all');
    const closeTxt = this.panelCfg.batch_close_text || localize('covers.close_all');

    if (kind === 'partially_open') {
      const head = floorLabel || this.panelCfg.heading_partial || localize('covers.partially_open');
      return {
        type: 'heading',
        heading: `${head} (${ids.length})`,
        icon: floorIcon || this.panelCfg.icon_partial || 'mdi:blinds-horizontal',
        badges: [
          {
            type: 'button',
            icon: 'mdi:arrow-up',
            text: openTxt,
            tap_action: {
              action: 'perform-action',
              perform_action: 'cover.open_cover',
              target: { entity_id: ids },
            },
          },
          {
            type: 'button',
            icon: 'mdi:arrow-down',
            text: closeTxt,
            tap_action: {
              action: 'perform-action',
              perform_action: 'cover.close_cover',
              target: { entity_id: ids },
            },
          },
        ],
      };
    }

    const isOpen = kind === 'open';
    const head = floorLabel || (isOpen
      ? this.panelCfg.heading_open || localize('covers.open')
      : this.panelCfg.heading_closed || localize('covers.closed'));
    const fallbackIcon = isOpen ? 'mdi:blinds-horizontal' : 'mdi:blinds';
    const headIcon = floorIcon || (isOpen
      ? this.panelCfg.icon_open || fallbackIcon
      : this.panelCfg.icon_closed || fallbackIcon);

    return {
      type: 'heading',
      heading: `${head} (${ids.length})`,
      icon: headIcon,
      badges: [
        {
          type: 'button',
          icon: isOpen ? 'mdi:arrow-down' : 'mdi:arrow-up',
          text: isOpen ? closeTxt : openTxt,
          tap_action: {
            action: 'perform-action',
            perform_action: isOpen ? 'cover.close_cover' : 'cover.open_cover',
            target: { entity_id: ids },
          },
        },
      ],
    };
  }

  private _getOrCreateTileCard(id: string): CardHost {
    const pooled = this._tileCards.get(id);
    if (pooled) return pooled;

    const host = document.createElement('hui-tile-card') as CardHost;
    host.hass = this.hass;

    let label = this.shortName(id);
    const globalCfg = (this.panelCfg.config as Record<string, unknown> | undefined) || {};
    if (showAreaInSummaries(globalCfg as never)) {
      const areaId = this.areaFor(id);
      const areaName = areaId ? this.hass?.areas?.[areaId]?.name : undefined;
      label = joinAreaName(areaName, label);
    }

    let cfg: Record<string, unknown> = {
      type: 'tile',
      entity: id,
      name: label,
      features: [{ type: 'cover-open-close' }],
      vertical: false,
      features_position: 'inline',
      state_content: coverStateContent(globalCfg as never),
    };
    if (this.panelCfg.bubble_drawers === true) {
      cfg = withBubbleTapAction(cfg, id);
    }
    host.setConfig(cfg);
    this._tileCards.set(id, host);
    return host;
  }

  private sigOf(ids: string[]): string {
    const parts: string[] = [];
    for (const id of ids) {
      const st = this.hass?.states[id];
      if (!st) {
        parts.push(id);
        continue;
      }
      const pos = fieldsOf(st).current_position;
      if (typeof pos === 'number') parts.push(`${id}:${st.state}:${pos}`);
      else parts.push(`${id}:${st.state}`);
    }
    return parts.join(',');
  }

  protected render() {
    if (!this.hass || !this.poolSet) return nothing;

    const matched = this.matchingCovers();
    this.hidden = matched.length === 0;

    if (this.panelCfg.group_by_floors && matched.length > 0) {
      const buckets = this.bucketByFloor(matched);
      return html`
        <div class="veil-stack">
          <div id="heading"></div>
          ${buckets.map((bucket) => {
            const fk = this.domKey(bucket.floorId);
            return html`
              <div class="floor-wrap">
                <div id=${`floor-heading-${fk}`}></div>
                <div class="veil-grid" id=${`floor-grid-${fk}`}></div>
              </div>
            `;
          })}
        </div>
      `;
    }

    return html`
      <div class="veil-stack">
        <div id="heading"></div>
        <div class="veil-grid" id="grid"></div>
      </div>
    `;
  }

  private floorHeadingFor(key: string): CardHost {
    let host = this._floorHeadingCards.get(key);
    if (host) return host;
    host = document.createElement('hui-heading-card') as CardHost;
    this._floorHeadingCards.set(key, host);
    return host;
  }

  private layOutRow(grid: HTMLElement, ids: string[]): void {
    let anchor: ChildNode | null = null;
    for (const id of ids) {
      const tile = this._getOrCreateTileCard(id);
      const ref: ChildNode | null = anchor ? anchor.nextSibling : grid.firstChild;
      if ((tile as unknown as ChildNode) !== ref) grid.insertBefore(tile, ref);
      anchor = tile as unknown as ChildNode;
    }
    while (anchor && anchor.nextSibling) {
      grid.removeChild(anchor.nextSibling);
    }
  }

  protected updated(changed: PropertyValues): void {
    super.updated(changed);
    if (!this.hass || !this.poolSet) return;

    const matched = this.matchingCovers();
    const sig = this.sigOf(matched);
    if (this.lastSig === sig) return;
    this.lastSig = sig;

    if (matched.length === 0) {
      const headSlot = this.shadowRoot?.getElementById('heading');
      if (headSlot) headSlot.innerHTML = '';
      const gridEl = this.shadowRoot?.getElementById('grid');
      if (gridEl) gridEl.innerHTML = '';
      this.topHeading = null;
      this._floorHeadingCards.clear();
      this._tileCards.clear();
      this.lastSig = '';
      return;
    }

    if (this.panelCfg.group_by_floors) {
      const buckets = this.bucketByFloor(matched);

      const headSlot = this.shadowRoot?.getElementById('heading');
      if (headSlot) {
        if (!this.topHeading) {
          this.topHeading = document.createElement('hui-heading-card') as CardHost;
          headSlot.appendChild(this.topHeading);
        }
        this.topHeading.hass = this.hass;
        this.topHeading.setConfig(this.headingFor(matched));
      }

      const liveIds = new Set(matched);
      const liveFloors = new Set<string>();

      for (const bucket of buckets) {
        const fk = this.domKey(bucket.floorId);
        liveFloors.add(fk);

        const fHeadSlot = this.shadowRoot?.getElementById(`floor-heading-${fk}`);
        if (fHeadSlot) {
          const fHead = this.floorHeadingFor(fk);
          if (!fHead.parentNode) fHeadSlot.appendChild(fHead);
          fHead.hass = this.hass;
          fHead.setConfig(this.headingFor(bucket.members, bucket.floorName, bucket.floorIcon));
        }

        const gridEl = this.shadowRoot?.getElementById(`floor-grid-${fk}`);
        if (!gridEl) continue;
        this.layOutRow(gridEl, bucket.members);
      }

      for (const [id, host] of this._tileCards) {
        if (!liveIds.has(id)) {
          if (host.parentNode) host.parentNode.removeChild(host);
          this._tileCards.delete(id);
        }
      }
      for (const [fk, host] of this._floorHeadingCards) {
        if (!liveFloors.has(fk)) {
          if (host.parentNode) host.parentNode.removeChild(host);
          this._floorHeadingCards.delete(fk);
        }
      }
      return;
    }

    const headSlot = this.shadowRoot?.getElementById('heading');
    if (headSlot) {
      if (!this.topHeading) {
        this.topHeading = document.createElement('hui-heading-card') as CardHost;
        headSlot.appendChild(this.topHeading);
      }
      this.topHeading.hass = this.hass;
      this.topHeading.setConfig(this.headingFor(matched));
    }

    const gridEl = this.shadowRoot?.getElementById('grid');
    if (!gridEl) return;

    const liveIds = new Set(matched);
    for (const [id, host] of this._tileCards) {
      if (!liveIds.has(id)) {
        if (host.parentNode === gridEl) gridEl.removeChild(host);
        this._tileCards.delete(id);
      }
    }

    this.layOutRow(gridEl, matched);
  }

  getCardSize(): number {
    const matched = this.matchingCovers();
    return Math.ceil(matched.length / 3) + 1;
  }

  public static getStubConfig(): { group_type: 'open' | 'closed' | 'partially_open' } {
    return { group_type: 'open' };
  }

  public static async getConfigElement(): Promise<HTMLElement> {
    const { createSimpleConfigEditor } = await import('./SimpleConfigEditor');
    return createSimpleConfigEditor(
      [
        {
          name: 'group_type',
          required: true,
          selector: {
            select: {
              mode: 'dropdown',
              options: [
                { value: 'open', label: 'Open' },
                { value: 'closed', label: 'Closed' },
                { value: 'partially_open', label: 'Partially open' },
              ],
            },
          },
        },
        { name: 'show_partially_open', selector: { boolean: {} } },
        { name: 'group_by_floors', selector: { boolean: {} } },
      ],
      'card.oriel-covers-group-card',
    );
  }
}

customElements.define('oriel-covers-group-card', OrielCoversGroupCard);
