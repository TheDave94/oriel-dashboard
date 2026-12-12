// ====================================================================
// LIGHTS GROUP CARD — Reactive card for on/off light groups (LitElement)
// ====================================================================

import { LitElement, html, css, nothing, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import type { HomeAssistant, HassEntity } from '../types/homeassistant';
import type { AreaRegistryEntry } from '../types/registries';
import { Registry } from '../Registry';
import { trackHassUpdate } from '../utils/debug';
import { localize } from '../utils/localize';
import { stripAreaName, showAreaInSummaries, joinAreaName, getOrderedFloorIds } from '../utils/name-utils';
import { withBubbleTapAction } from '../utils/bubble-integration';

declare global {
  interface Window {
    customCards?: Array<{ type: string; name: string; description: string }>;
    cardTools?: unknown;
  }
}

interface LightsPanelConfig {
  config?: unknown;
  entities?: string[];
  group_type: 'on' | 'off' | 'all';
  group_by_floors?: boolean;
  nested_groups?: boolean;
  sort_by?: 'last_changed' | 'name';
  heading_label?: string;
  heading_icon?: string;
  area?: AreaRegistryEntry;
  default_expanded?: boolean;
  density?: 'comfortable' | 'compact';
  bubble_drawers?: boolean;
}

interface FloorBucket {
  floorId: string | null;
  floorName: string;
  floorIcon: string;
  members: string[];
}

interface TreeNode {
  id: string;
  kids: string[];
}

interface CardHost extends HTMLElement {
  hass?: HomeAssistant;
  setConfig(cfg: Record<string, unknown>): void;
}

const BRIGHTNESS_CAPABLE = ['brightness', 'color_temp', 'hs', 'xy', 'rgb', 'rgbw', 'rgbww', 'white'];

class OrielLightsGroupCard extends LitElement {
  @property({ attribute: false }) accessor hass: HomeAssistant | undefined;

  private panelCfg!: LightsPanelConfig;
  private sourcePool: Set<string> | null = null;
  private areaCache: Map<string, string | null> | null = null;
  private shownKey = '';

  private _tileCards: Map<string, CardHost> = new Map();
  private masterHeading: CardHost | null = null;
  private _floorHeadingCards: Map<string, CardHost> = new Map();
  private groupShells: Map<string, HTMLElement> = new Map();
  private openState: Map<string, boolean> = new Map();

  static styles = css`
    :host {
      display: block;
    }
    :host([hidden]) {
      display: none;
    }
    :host {
      container-type: inline-size;
      container-name: oriel-lights;

      --oriel-gap: var(--ha-space-2, 8px);
      --oriel-block-pad: var(--ha-space-3, 12px);
      --oriel-block-radius: var(--ha-border-radius-lg, 16px);
      --oriel-toggle-size: 36px;
      --oriel-tile-min: 300px;
      --oriel-child-min: 260px;
    }
    @container oriel-lights (max-width: 400px) {
      :host {
        --oriel-gap: var(--ha-space-1, 6px);
        --oriel-block-pad: var(--ha-space-2, 10px);
        --oriel-block-radius: var(--ha-border-radius-md, 14px);
        --oriel-toggle-size: 32px;
        --oriel-tile-min: 260px;
        --oriel-child-min: 220px;
      }
    }
    :host([density="compact"]) {
      --oriel-gap: var(--ha-space-1, 6px) !important;
      --oriel-block-pad: var(--ha-space-2, 10px) !important;
      --oriel-block-radius: var(--ha-border-radius-md, 14px) !important;
      --oriel-toggle-size: 32px !important;
      --oriel-tile-min: 280px !important;
      --oriel-child-min: 240px !important;
    }
    :host([density="comfortable"]) {
      --oriel-gap: var(--ha-space-2, 8px) !important;
      --oriel-block-pad: var(--ha-space-3, 12px) !important;
      --oriel-tile-min: 300px !important;
    }
    .panel-stack {
      display: flex;
      flex-direction: column;
      gap: var(--oriel-gap);
      width: 100%;
    }
    .tile-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(var(--oriel-tile-min), 1fr));
      gap: var(--oriel-gap);
    }
    .floor-wrap {
      display: flex;
      flex-direction: column;
      gap: var(--oriel-gap);
    }
    .cluster-box {
      grid-column: 1 / -1;
      display: flex;
      flex-direction: column;
      gap: var(--oriel-gap);
      padding: var(--oriel-block-pad);
      border: 1px solid var(--divider-color);
      border-radius: var(--oriel-block-radius);
      background: color-mix(in srgb, var(--card-background-color) 92%, var(--primary-color) 8%);
    }
    .cluster-head {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: var(--oriel-gap);
      align-items: start;
    }
    .cluster-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: var(--oriel-toggle-size);
      height: var(--oriel-toggle-size);
      margin-top: 6px;
      border: none;
      border-radius: var(--ha-border-radius-pill, 999px);
      background: var(--secondary-background-color);
      color: var(--primary-text-color);
      cursor: pointer;
      transition: transform 0.2s ease;
    }
    .cluster-btn:hover {
      background: color-mix(in srgb, var(--secondary-background-color) 75%, var(--primary-color) 25%);
    }
    .cluster-btn ha-icon {
      --mdc-icon-size: 18px;
      transition: transform 0.2s ease;
    }
    .cluster-btn[aria-expanded='true'] ha-icon {
      transform: rotate(90deg);
    }
    .cluster-kids {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(var(--oriel-child-min), 1fr));
      gap: var(--oriel-gap);
      padding-inline-start: calc(var(--oriel-toggle-size) + var(--oriel-gap));
    }
    .cluster-kids[hidden] {
      display: none;
    }
  `;

  setConfig(config: LightsPanelConfig): void {
    if (!['on', 'off', 'all'].includes(config.group_type)) {
      throw new Error('You need to define group_type (on/off/all)');
    }
    this.panelCfg = config;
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
    trackHassUpdate('lights-group');
    const prev = changed.get('hass') as HomeAssistant | undefined;
    if (!prev || prev.entities !== this.hass.entities) {
      this.sourcePool = null;
      this.areaCache = null;
      this.purgeTilePool();
    }
    if (!this.sourcePool) {
      if (!Registry.initialized) return;
      this.sourcePool = new Set(this.seedSourceIds());
    }
    this.fanOutHass(this.hass);
  }

  private fanOutHass(hass: HomeAssistant): void {
    if (this.masterHeading) this.masterHeading.hass = hass;
    this._tileCards.forEach((host) => {
      host.hass = hass;
    });
    this._floorHeadingCards.forEach((host) => {
      host.hass = hass;
    });
  }

  private purgeTilePool(): void {
    if (this._tileCards.size === 0 && this.groupShells.size === 0) return;
    this._tileCards.forEach((host) => {
      host.parentNode?.removeChild(host);
    });
    this.groupShells.forEach((el) => {
      el.parentNode?.removeChild(el);
    });
    this._tileCards.clear();
    this.groupShells.clear();
    this.shownKey = '';
  }

  private stateOf(id: string): HassEntity | undefined {
    if (!this.hass) return undefined;
    return Reflect.get(this.hass.states as Record<string, unknown>, id) as HassEntity | undefined;
  }

  private seedSourceIds(): string[] {
    const wanted = this.panelCfg.entities;
    if (Array.isArray(wanted) && wanted.length > 0) {
      return wanted.filter((id) => id.startsWith('light.') && this.stateOf(id) !== undefined);
    }
    return Registry.reader().getVisibleEntityIdsForDomain('light').filter((id) => this.stateOf(id) !== undefined);
  }

  private visibleLights(pool?: Iterable<string>): string[] {
    if (!this.hass) return [];
    const ids = pool ? Array.from(pool) : Array.from(this.sourcePool || []);
    if (ids.length === 0) return [];
    if (this.panelCfg.group_type === 'all') {
      return [...ids].sort((a, b) => this.orderIds(a, b));
    }
    const wanted = this.panelCfg.group_type === 'on' ? 'on' : 'off';
    const matched: string[] = [];
    for (const id of ids) {
      const st = this.stateOf(id);
      if (st && st.state === wanted) matched.push(id);
    }
    return matched.sort((a, b) => this.orderIds(a, b));
  }

  private orderIds(a: string, b: string): number {
    if (this.panelCfg.sort_by === 'name') {
      return this.labelOf(a).localeCompare(this.labelOf(b), undefined, { sensitivity: 'base' });
    }
    const sa = this.stateOf(a);
    const sb = this.stateOf(b);
    if (!sa || !sb) return 0;
    return new Date(sb.last_changed).getTime() - new Date(sa.last_changed).getTime();
  }

  private labelOf(id: string): string {
    const st = this.stateOf(id);
    return (st?.attributes?.friendly_name as string | undefined) ?? id;
  }

  private areaOf(id: string): string | null {
    if (!this.areaCache) this.areaCache = new Map();
    if (this.areaCache.has(id)) return this.areaCache.get(id) ?? null;
    const entry = Registry.reader().getEntity(id);
    let areaId: string | null = entry?.area_id ?? null;
    if (!areaId && entry?.device_id) {
      const dev = Registry.reader().getDevice(entry.device_id);
      areaId = dev?.area_id ?? null;
    }
    this.areaCache.set(id, areaId);
    return areaId;
  }

  private _getDisplayName(id: string): string | undefined {
    if (!this.hass) return undefined;
    if (this.panelCfg.area) {
      return stripAreaName(id, this.panelCfg.area, this.hass);
    }
    const summaryCfg = (this.panelCfg.config as Record<string, unknown> | undefined) || {};
    if (showAreaInSummaries(summaryCfg as never)) {
      const areaId = this.areaOf(id);
      const areaName = areaId ? this.hass.areas?.[areaId]?.name : undefined;
      if (areaName) {
        const friendly = this.hass.states[id]?.attributes?.friendly_name as string | undefined;
        return joinAreaName(areaName, friendly ?? id.split('.')[1] ?? id);
      }
    }
    return undefined;
  }

  private memberIds(id: string, allowed: Set<string>): string[] {
    const members = this.stateOf(id)?.attributes?.entity_id;
    if (!Array.isArray(members)) return [];
    const uniq = new Set<string>();
    for (const m of members) {
      if (typeof m === 'string' && m.startsWith('light.') && m !== id && allowed.has(m)) {
        uniq.add(m);
      }
    }
    return [...uniq].sort((a, b) => this.orderIds(a, b));
  }

  private descendantsOf(
    id: string,
    directMap: Map<string, string[]>,
    memo: Map<string, Set<string>>,
    active: Set<string>
  ): Set<string> {
    const hit = memo.get(id);
    if (hit) return hit;
    if (active.has(id)) return new Set();
    active.add(id);
    const acc = new Set<string>();
    for (const kid of directMap.get(id) || []) {
      acc.add(kid);
      this.descendantsOf(kid, directMap, memo, active).forEach((d) => acc.add(d));
    }
    active.delete(id);
    memo.set(id, acc);
    return acc;
  }

  private buildTree(visible: string[]): { roots: string[]; nodes: Map<string, TreeNode> } {
    if (this.panelCfg.nested_groups !== true) {
      const nodes = new Map<string, TreeNode>();
      visible.forEach((id) => nodes.set(id, { id, kids: [] }));
      return { roots: [...visible], nodes };
    }

    const candidate = new Set(visible);
    for (const parentId of visible) {
      const members = this.stateOf(parentId)?.attributes?.entity_id;
      if (!Array.isArray(members)) continue;
      for (const m of members) {
        if (typeof m !== 'string' || !m.startsWith('light.')) continue;
        if (!this.stateOf(m)) continue;
        candidate.add(m);
      }
    }

    const direct = new Map<string, string[]>();
    candidate.forEach((id) => {
      direct.set(id, this.memberIds(id, candidate));
    });

    const memo = new Map<string, Set<string>>();
    const nodes = new Map<string, TreeNode>();
    const nestedSet = new Set<string>();

    candidate.forEach((id) => {
      const kids = direct.get(id) || [];
      const pruned = kids.filter((kid) => {
        return !kids.some((sib) => {
          if (sib === kid) return false;
          return this.descendantsOf(sib, direct, memo, new Set<string>()).has(kid);
        });
      });
      nodes.set(id, { id, kids: pruned });
      pruned.forEach((k) => nestedSet.add(k));
    });

    const roots = visible
      .filter((id) => !nestedSet.has(id))
      .sort((a, b) => this.orderIds(a, b));

    return { roots, nodes };
  }

  private partitionByFloor(ids: string[]): FloorBucket[] {
    if (!this.hass) return [];
    const areaToFloor = new Map<string, string | null>();
    Object.values(this.hass.areas).forEach((area: AreaRegistryEntry) => {
      areaToFloor.set(area.area_id, area.floor_id ?? null);
    });

    const buckets = new Map<string | null, string[]>();
    for (const id of ids) {
      const areaId = this.areaOf(id);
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

  private floorKey(fid: string | null): string {
    return fid ?? '_none';
  }

  private headingFor(ids: string[], label?: string, icon?: string): Record<string, unknown> {
    const kind = this.panelCfg.group_type;
    const isOn = kind === 'on';
    const isAll = kind === 'all';
    const headingText = label
      ? `${label} (${ids.length})`
      : `${isAll ? (this.panelCfg.heading_label || localize('room.lighting')) : isOn ? localize('lights.on') : localize('lights.off')} (${ids.length})`;

    const actions =
      ids.length === 0
        ? []
        : [
            {
              type: 'button',
              icon: 'mdi:lightbulb-on',
              text: localize('lights.all_on'),
              tap_action: {
                action: 'perform-action',
                perform_action: 'light.turn_on',
                target: { entity_id: ids },
              },
              visibility: [
                { condition: 'or', conditions: ids.map((e) => ({ condition: 'state', entity: e, state: 'off' })) },
              ],
            },
            {
              type: 'button',
              icon: 'mdi:lightbulb-off',
              text: localize('lights.all_off'),
              tap_action: {
                action: 'perform-action',
                perform_action: 'light.turn_off',
                target: { entity_id: ids },
              },
              visibility: [
                { condition: 'or', conditions: ids.map((e) => ({ condition: 'state', entity: e, state: 'on' })) },
              ],
            },
          ];

    return {
      type: 'heading',
      heading: headingText,
      icon:
        icon ||
        this.panelCfg.heading_icon ||
        (isAll ? 'mdi:lightbulb-group' : isOn ? 'mdi:lightbulb-group' : 'mdi:lightbulb-group-off'),
      badges: actions,
    };
  }

  private _getOrCreateTileCard(id: string): CardHost {
    const pooled = this._tileCards.get(id);
    if (pooled) return pooled;

    const host = document.createElement('hui-tile-card') as CardHost;
    host.hass = this.hass;
    let cfg: Record<string, unknown> = {
      type: 'tile',
      entity: id,
      vertical: false,
      state_content: 'last_changed',
    };
    const title = this._getDisplayName(id);
    if (title) cfg.name = title;

    const modes = this.stateOf(id)?.attributes?.supported_color_modes as string[] | undefined;
    const canDim = modes?.some((m) => BRIGHTNESS_CAPABLE.includes(m)) || false;
    if (this.panelCfg.group_type !== 'off' && canDim) {
      cfg.features = [{ type: 'light-brightness' }];
      cfg.features_position = 'inline';
    }
    if (this.panelCfg.bubble_drawers === true) {
      cfg = withBubbleTapAction(cfg, id);
    }
    host.setConfig(cfg);
    host.dataset.entityId = id;
    this._tileCards.set(id, host);
    return host;
  }

  private isBranchOpen(id: string): boolean {
    return this.openState.get(id) ?? this.panelCfg.default_expanded === true;
  }

  private shellFor(id: string): HTMLElement {
    const existing = this.groupShells.get(id);
    if (existing) return existing;

    const shell = document.createElement('div');
    shell.className = 'cluster-box';
    shell.dataset.entityId = id;

    const headRow = document.createElement('div');
    headRow.className = 'cluster-head';

    const btn = document.createElement('button');
    btn.className = 'cluster-btn';
    btn.type = 'button';
    btn.setAttribute('aria-expanded', 'false');

    const chevron = document.createElement('ha-icon');
    chevron.setAttribute('icon', 'mdi:chevron-right');
    btn.appendChild(chevron);

    const slot = document.createElement('div');
    slot.className = 'group-card-slot';

    headRow.append(btn, slot);

    const kidsBox = document.createElement('div');
    kidsBox.className = 'cluster-kids';
    kidsBox.hidden = true;

    shell.append(headRow, kidsBox);

    btn.addEventListener('click', () => {
      const next = !this.isBranchOpen(id);
      this.openState.set(id, next);
      btn.setAttribute('aria-expanded', String(next));
      kidsBox.hidden = !next;
    });

    this.groupShells.set(id, shell);
    return shell;
  }

  private nodeElement(id: string, hasKids: boolean): HTMLElement {
    if (hasKids) return this.shellFor(id);
    return this._getOrCreateTileCard(id) as unknown as HTMLElement;
  }

  private insertAt(parent: HTMLElement, child: HTMLElement, ref: ChildNode | null): void {
    if (child !== ref) parent.insertBefore(child, ref);
  }

  private syncBranch(shell: HTMLElement, id: string, kidIds: string[], nodes: Map<string, TreeNode>): void {
    const slot = shell.querySelector('.group-card-slot') as HTMLElement;
    const tile = this._getOrCreateTileCard(id);
    if (tile.parentNode !== slot) slot.replaceChildren(tile);

    const kidsBox = shell.querySelector('.cluster-kids') as HTMLElement;
    const open = this.isBranchOpen(id);
    const btn = shell.querySelector('.cluster-btn') as HTMLButtonElement;
    btn.setAttribute('aria-expanded', String(open));
    kidsBox.hidden = !open;
    this.syncForest(kidsBox, kidIds, nodes);
  }

  private collectShown(roots: string[], nodes: Map<string, TreeNode>, sink: Set<string>): void {
    const stack = [...roots];
    while (stack.length > 0) {
      const current = stack.pop() as string;
      if (sink.has(current)) continue;
      sink.add(current);
      const kids = nodes.get(current)?.kids;
      if (kids && kids.length > 0) stack.push(...kids);
    }
  }

  private dropStale(shownIds: Set<string>): void {
    for (const [id, host] of this._tileCards) {
      if (!shownIds.has(id)) {
        host.parentNode?.removeChild(host);
        this._tileCards.delete(id);
      }
    }
    for (const [id, shell] of this.groupShells) {
      if (!shownIds.has(id)) {
        shell.parentNode?.removeChild(shell);
        this.groupShells.delete(id);
      }
    }
  }

  private syncForest(container: HTMLElement, ids: string[], nodes: Map<string, TreeNode>): void {
    let anchor: ChildNode | null = null;
    for (const id of ids) {
      const node = nodes.get(id);
      const kids = node?.kids || [];
      const el = this.nodeElement(id, kids.length > 0);
      const ref: ChildNode | null = anchor ? anchor.nextSibling : container.firstChild;
      this.insertAt(container, el, ref);
      anchor = el;
      if (kids.length > 0) this.syncBranch(el, id, kids, nodes);
    }
    while (anchor && anchor.nextSibling) {
      container.removeChild(anchor.nextSibling);
    }
  }

  protected render() {
    if (!this.hass || !this.sourcePool) return nothing;

    const visible = this.visibleLights();
    if (visible.length === 0) {
      this.hidden = true;
      return nothing;
    }
    this.hidden = false;

    if (this.panelCfg.group_by_floors) {
      const buckets = this.partitionByFloor(visible);
      return html`
        <div class="panel-stack">
          <div id="heading"></div>
          ${buckets.map((bucket) => {
            const fk = this.floorKey(bucket.floorId);
            return html`
              <div class="floor-wrap">
                <div id=${`floor-heading-${fk}`}></div>
                <div class="tile-grid" id=${`floor-grid-${fk}`}></div>
              </div>
            `;
          })}
        </div>
      `;
    }

    return html`
      <div class="panel-stack">
        <div id="heading"></div>
        <div class="tile-grid" id="grid"></div>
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

  protected updated(changed: PropertyValues): void {
    super.updated(changed);
    if (!this.hass || !this.sourcePool) return;

    const visible = this.visibleLights();
    const keySig = visible.join(',');
    if (this.shownKey === keySig) return;
    this.shownKey = keySig;
    if (visible.length === 0) return;

    if (this.panelCfg.group_by_floors) {
      const buckets = this.partitionByFloor(visible);

      const headSlot = this.shadowRoot?.getElementById('heading');
      if (headSlot) {
        if (!this.masterHeading) {
          this.masterHeading = document.createElement('hui-heading-card') as CardHost;
        }
        headSlot.appendChild(this.masterHeading);
        this.masterHeading.hass = this.hass;
        this.masterHeading.setConfig(this.headingFor(visible));
      }

      const shownIds = new Set<string>();
      for (const bucket of buckets) {
        const fk = this.floorKey(bucket.floorId);
        const fHeadSlot = this.shadowRoot?.getElementById(`floor-heading-${fk}`);
        if (fHeadSlot) {
          const fHead = this.floorHeadingFor(fk);
          if (!fHead.parentNode) fHeadSlot.appendChild(fHead);
          fHead.hass = this.hass;
          fHead.setConfig(this.headingFor(bucket.members, bucket.floorName, bucket.floorIcon));
        }

        const tree = this.buildTree(bucket.members);
        this.collectShown(tree.roots, tree.nodes, shownIds);
        const gridEl = this.shadowRoot?.getElementById(`floor-grid-${fk}`);
        if (gridEl) this.syncForest(gridEl, tree.roots, tree.nodes);
      }

      this.dropStale(shownIds);
      return;
    }

    const headSlot = this.shadowRoot?.getElementById('heading');
    if (headSlot) {
      if (!this.masterHeading) {
        this.masterHeading = document.createElement('hui-heading-card') as CardHost;
      }
      headSlot.appendChild(this.masterHeading);
      this.masterHeading.hass = this.hass;
      this.masterHeading.setConfig(this.headingFor(visible));
    }

    const gridEl = this.shadowRoot?.getElementById('grid');
    if (!gridEl) return;

    const tree = this.buildTree(visible);
    const shownIds = new Set<string>();
    this.collectShown(tree.roots, tree.nodes, shownIds);
    this.syncForest(gridEl, tree.roots, tree.nodes);
    this.dropStale(shownIds);
  }

  getCardSize(): number {
    const visible = this.visibleLights();
    return Math.ceil(visible.length / 3) + 1;
  }

  public static getStubConfig(): { group_type: 'on' | 'off' | 'all' } {
    return { group_type: 'all' };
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
                { value: 'on', label: 'On' },
                { value: 'off', label: 'Off' },
                { value: 'all', label: 'All' },
              ],
            },
          },
        },
        { name: 'group_by_floors', selector: { boolean: {} } },
        { name: 'nested_groups', selector: { boolean: {} } },
        { name: 'default_expanded', selector: { boolean: {} } },
        {
          name: 'sort_by',
          selector: {
            select: {
              mode: 'dropdown',
              options: [
                { value: 'last_changed', label: 'Last changed' },
                { value: 'name', label: 'Name' },
              ],
            },
          },
        },
        { name: 'heading_label', selector: { text: {} } },
        { name: 'heading_icon', selector: { icon: {} } },
      ],
      'card.oriel-lights-group-card',
    );
  }
}

customElements.define('oriel-lights-group-card', OrielLightsGroupCard);
