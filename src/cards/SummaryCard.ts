// Oriel summary tile (`oriel-summary-card`).
//
// One tile per domain (lights / covers / security / batteries / climate).
// It counts how many relevant entities are in their "active" state and
// shows a localized label; tapping navigates to the matching full view.
// The counting rules deliberately mirror the corresponding views so the
// tile never disagrees with the page it links to.

import { LitElement, html, css, type PropertyValues, type TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import type { HomeAssistant, HassEntity } from '../types/homeassistant';
import { Registry } from '../Registry';
import { trackHassUpdate, debugLog, timeStart, timeEnd } from '../utils/debug';
import { localize } from '../utils/localize';
import { getBatteryEntities, SECURITY_EXCLUDED_PLATFORMS } from '../utils/entity-filter';
import { effectiveCoverState } from '../utils/cover-state';
import { bindActionHandler, type ActionHandlerEvent } from '../utils/action-handler';
import { betterThermostatManagedIds, withoutManagedClimate } from '../utils/climate-dedup';

declare global {
  interface Window {
    customCards?: Array<{ type: string; name: string; description: string }>;
  }
}

type SummaryKind = 'lights' | 'covers' | 'security' | 'batteries' | 'climate' | 'switches';

interface SummaryCardConfig {
  summary_type: SummaryKind;
  hide_mobile_app_batteries?: boolean;
  hide_battery_notes_entities?: boolean;
  battery_critical_threshold?: number;
  // Where batteries with a non-reporting state (unavailable / unknown /
  // non-numeric) are counted. Must agree with the Batteries view's
  // bucketing, hence the shared default of 'good'.
  unavailable_batteries_bucket?: 'critical' | 'good';
  // Extra entities the Security view pins into its list; state 'on'
  // counts as "needs attention" here as well.
  security_extra_entities?: string[];
  // 'comfortable' (default) = stacked icon + label; 'compact' = one
  // horizontal row with roughly half the vertical footprint.
  density?: 'compact' | 'comfortable';
  // Secondary line under the label, following HA's tile-card
  // `state_content` shape. Only 'count' is understood today; arrays
  // join their parts with ' · '.
  state_content?: string | string[];
  // Show a delta against yesterday's count at the same time. Costs one
  // history request on mount plus an hourly refresh. Default false.
  show_delta?: boolean;
  /** Covers whose hardware reads backwards (upstream 17). */
  cover_inverted_entities?: string[];
}

interface TilePresentation {
  icon: string;
  name: string;
  color: string;
  path: string;
}

// Cover device classes the covers tile surfaced historically: anything
// with one of these classes (or no class at all) counts as a cover.
const COVER_CLASSES = new Set(['awning', 'blind', 'curtain', 'shade', 'shutter', 'window']);

// States in which a battery sensor does not report a level. Whether
// they count as critical is governed by `unavailable_batteries_bucket`,
// shared with the Batteries view.
const NON_REPORTING_STATES = new Set(['unavailable', 'unknown', 'none', 'restarting']);

// Cover classes that act as openings for security purposes.
const SECURITY_COVER_CLASSES = new Set(['door', 'garage', 'gate', 'window']);

// Binary-sensor classes treated as security-relevant contacts/alarms.
const SECURITY_SENSOR_CLASSES = new Set([
  'door',
  'window',
  'garage_door',
  'opening',
  'smoke',
  'gas',
  'heat',
  'moisture',
]);

// Config-facing palette names mapped to HA theme variables. Unknown
// names fall back to the idle token.
//
// Idle used `--disabled-color`, which is deliberately low-contrast: in a dark
// theme a tile with nothing to report had an icon you could barely see
// (upstream 472). Idle is a real state, not a disabled control, so it reads in
// `--secondary-text-color` — legible against both themes' card backgrounds.
export const PALETTE_VARS: Record<string, string> = {
  orange: 'var(--orange-color)',
  purple: 'var(--purple-color)',
  yellow: 'var(--yellow-color)',
  red: 'var(--red-color)',
  grey: 'var(--secondary-text-color)',
};

const VALID_KINDS: readonly SummaryKind[] = [
  'lights',
  'covers',
  'security',
  'batteries',
  'climate',
  'switches',
];

class OrielSummaryCard extends LitElement {
  @property({ attribute: false }) accessor hass: HomeAssistant | undefined;
  @state() accessor _count = 0;
  /**
   * Monitored security entities whose state cannot be read right now
   * (unavailable / unknown). Zero unsafe entities plus entities we cannot
   * check is NOT "everything secure" — it is "cannot verify" (upstream 593).
   */
  @state() accessor _unverifiable = 0;
  // Yesterday's count at this time of day (show_delta). null until the
  // first fetch resolves, and after a failed fetch.
  @state() accessor _yesterdayCount: number | null = null;

  private _config!: SummaryCardConfig;
  private _relevantEntityIds: Set<string> | null = null;
  private _deltaRefreshTimer?: number;
  private _yesterdayFetched = false;
  private _actionBoundCard: HTMLElement | null = null;

  static styles = css`
    :host {
      display: block;
      cursor: pointer;
      /* The tile scales to the width of the grid cell it lands in. */
      container-type: inline-size;
      container-name: oriel-summary;

      --oriel-pad: var(--ha-space-3, 12px);
      --oriel-gap: var(--ha-space-2, 8px);
      --oriel-icon: 28px;
      --oriel-name: var(--ha-font-size-s, 13px);
    }
    /* Half-width strip cells get tighter spacing and a smaller icon. */
    @container oriel-summary (max-width: 160px) {
      :host {
        --oriel-pad: var(--ha-space-2, 10px) var(--ha-space-3, 14px);
        --oriel-gap: var(--ha-space-3, 10px);
        --oriel-icon: 24px;
      }
    }
    /* Wide lanes get a larger icon. */
    @container oriel-summary (min-width: 280px) {
      :host {
        --oriel-icon: 32px;
      }
    }
    /* An explicit density setting beats the container queries. */
    :host([density='compact']) {
      --oriel-pad: var(--ha-space-2, 10px) var(--ha-space-3, 14px) !important;
      --oriel-gap: var(--ha-space-3, 10px) !important;
      --oriel-icon: 26px !important;
    }
    :host([density='comfortable']) {
      --oriel-pad: var(--ha-space-3, 12px) !important;
      --oriel-gap: var(--ha-space-2, 8px) !important;
      --oriel-icon: 28px !important;
    }
    ha-card {
      padding: var(--oriel-pad);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      gap: var(--oriel-gap);
      height: 100%;
      box-sizing: border-box;
      --ha-card-border-width: 0;
      background: var(--ha-card-background, var(--card-background-color));
      border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg, 12px));
    }
    /* Compact layout: single horizontal row. "start" alignment keeps
       the row correct under RTL parent direction. */
    :host([density='compact']) ha-card {
      flex-direction: row;
      text-align: start;
      justify-content: flex-start;
    }
    ha-card:active {
      transform: scale(0.97);
      transition: transform 0.1s;
    }
    .icon {
      --mdc-icon-size: var(--oriel-icon);
      transition: color 0.3s;
    }
    :host([density='compact']) .icon {
      flex: 0 0 auto;
    }
    .name {
      font-size: var(--oriel-name);
      font-weight: var(--ha-font-weight-medium, 500);
      line-height: var(--ha-line-height-condensed, 1.2);
      color: var(--primary-text-color);
    }
    :host([density='compact']) .name {
      flex: 1 1 auto;
    }
    .state-content {
      font-size: var(--ha-font-size-xs, 11px);
      color: var(--secondary-text-color);
      font-variant-numeric: tabular-nums;
      margin-top: 2px;
    }
    :host([density='compact']) .state-content {
      margin-top: 0;
      margin-left: auto;
    }
    .delta {
      margin-left: 6px;
      font-variant-numeric: tabular-nums;
      font-size: var(--ha-font-size-s, 14px);
    }
    .delta-up {
      color: var(--warning-color);
    }
    .delta-down {
      color: var(--success-color);
    }
    .delta-zero {
      color: var(--secondary-text-color);
      opacity: 0.7;
    }
  `;

  setConfig(config: SummaryCardConfig): void {
    // HA shows a thrown setConfig error in the card editor, which is
    // the right place for a malformed config to surface.
    if (!config || typeof config !== 'object') {
      throw new Error('oriel-summary-card: config object required');
    }
    if (!VALID_KINDS.includes(config.summary_type)) {
      throw new Error(
        "oriel-summary-card: summary_type must be one of 'lights' | 'covers' | 'security' | 'batteries' | 'climate'"
      );
    }
    this._config = config;
    this._relevantEntityIds = null;
    if (config.density === 'compact' || config.density === 'comfortable') {
      this.setAttribute('density', config.density);
    } else {
      this.removeAttribute('density');
    }
    // Recount right away so editor previews reflect a config change
    // without waiting for the next hass push. The config field itself
    // is not reactive, so requestUpdate covers render-only changes.
    if (this.hass && Registry.initialized) {
      this._count = this._calculateCount();
      this._unverifiable = this._countUnverifiable();
    }
    this.requestUpdate();
  }

  protected willUpdate(changedProps: PropertyValues): void {
    if (!changedProps.has('hass') || !this.hass) return;

    trackHassUpdate(`summary-${this._config.summary_type}`);
    const oldHass = changedProps.get('hass') as HomeAssistant | undefined;

    if (!oldHass || oldHass.entities !== this.hass.entities) {
      this._relevantEntityIds = null;
      debugLog(`summary-${this._config.summary_type}: cache invalidated (registry changed)`);
    }

    const newCount = this._calculateCount();
    this._unverifiable = this._countUnverifiable();
    if (this._count !== newCount) {
      this._count = newCount;
    }

    // Arm the yesterday-baseline fetch once per mount (then hourly).
    if (this._config.show_delta === true && !this._yesterdayFetched && this.hass) {
      this._yesterdayFetched = true;
      void this._fetchYesterdayCount();
      this._deltaRefreshTimer = window.setInterval(() => void this._fetchYesterdayCount(), 60 * 60 * 1000);
    }
  }

  public connectedCallback(): void {
    super.connectedCallback();
    // disconnect clears the refresh timer; resetting the fetched flag
    // here lets a re-attach re-arm the whole delta cycle instead of
    // leaving it dead after the first detach.
    if (this._deltaRefreshTimer === undefined) {
      this._yesterdayFetched = false;
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._deltaRefreshTimer !== undefined) {
      window.clearInterval(this._deltaRefreshTimer);
      this._deltaRefreshTimer = undefined;
    }
  }

  // Baseline for the optional delta: ask HA history for the state of
  // every relevant entity as of 24h ago and count the active ones with
  // exactly the same rules as the live count.
  private async _fetchYesterdayCount(): Promise<void> {
    if (!this.hass || !this._relevantEntityIds) return;
    const ids = [...this._relevantEntityIds];
    if (ids.length === 0) {
      this._yesterdayCount = null;
      return;
    }
    const now = Date.now();
    const windowStart = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    const windowEnd = new Date(now - 23 * 60 * 60 * 1000).toISOString();
    try {
      const callApi = (
        this.hass as unknown as {
          callApi: <T>(method: string, path: string) => Promise<T>;
        }
      ).callApi;
      const path =
        `history/period/${windowStart}` +
        `?end_time=${encodeURIComponent(windowEnd)}` +
        `&filter_entity_id=${encodeURIComponent(ids.join(','))}` +
        `&minimal_response&no_attributes`;
      const result = await callApi<Array<Array<{ state: string; entity_id?: string }>>>('GET', path);
      let count = 0;
      for (const series of result || []) {
        // HA returns each entity's states in time order; the first
        // entry in the window is the state as of the window start.
        const first = series?.[0];
        if (!first) continue;
        if (this._isStateActive(first.state, first.entity_id)) count++;
      }
      this._yesterdayCount = count;
    } catch {
      this._yesterdayCount = null;
    }
  }

  // "Active" test for a historical state value. Shares its semantics
  // with the live count so the delta compares like with like.
  private _isStateActive(state: string, entityId?: string): boolean {
    const type = this._config.summary_type;
    if (type === 'lights') return state === 'on';
    if (type === 'covers') return state === 'open' || state === 'opening';
    if (type === 'security') return state === 'on' || state === 'open' || state === 'unlocked';
    if (type === 'batteries') {
      if (entityId?.startsWith('binary_sensor.')) {
        if (NON_REPORTING_STATES.has(state)) {
          return this._config.unavailable_batteries_bucket === 'critical';
        }
        return state === 'on';
      }
      const unit = entityId
        ? (this.hass?.states[entityId]?.attributes?.unit_of_measurement as string | undefined)
        : undefined;
      if (unit && unit !== '%') return false;
      const level = parseFloat(state);
      if (isNaN(level)) return this._config.unavailable_batteries_bucket === 'critical';
      return level < (this._config.battery_critical_threshold ?? 20);
    }
    if (type === 'climate') {
      return state !== 'off' && state !== 'unavailable' && state !== 'unknown';
    }
    return false;
  }

  private _isEntityRelevant(id: string, _state: HassEntity): boolean {
    if (Registry.isEntityExcludedWithStateCategory(id)) return false;
    // The security surface honours the `no_security` label; other summaries
    // have no reason to.
    if (this._config.summary_type === 'security' && Registry.reader().isExcludedFromSecurity(id)) return false;
    return true;
  }

  // Build (once, then cached) the set of entity ids this tile watches.
  // The cache is dropped whenever the entity registry reference or the
  // config changes.
  private _getRelevantEntities(): void {
    if (!this.hass || this._relevantEntityIds) return;
    if (!Registry.initialized) return;

    const type = this._config.summary_type;
    timeStart(`summary-getRelevant-${type}`);
    const hass = this.hass;
    let result: string[];

    switch (this._config.summary_type) {
      case 'lights':
        result = Registry.reader().getVisibleEntityIdsForDomain('light').filter(
          (id) => hass.states[id] && this._isEntityRelevant(id, hass.states[id])
        );
        break;

      case 'switches':
        result = Registry.reader().getVisibleEntityIdsForDomain('switch').filter(
          (id) => hass.states[id] && this._isEntityRelevant(id, hass.states[id])
        );
        break;

      case 'covers':
        result = Registry.reader().getVisibleEntityIdsForDomain('cover').filter((id) => {
          const state = hass.states[id];
          if (!state) return false;
          if (!this._isEntityRelevant(id, state)) return false;
          const coverClass = state.attributes?.device_class;
          if (coverClass && !COVER_CLASSES.has(coverClass)) return false;
          return true;
        });
        break;

      case 'security': {
        result = [];
        for (const id of Registry.reader().getVisibleEntityIdsForDomain('lock')) {
          if (hass.states[id] && this._isEntityRelevant(id, hass.states[id])) {
            result.push(id);
          }
        }
        for (const id of Registry.reader().getVisibleEntityIdsForDomain('cover')) {
          const state = hass.states[id];
          if (!state || !this._isEntityRelevant(id, state)) continue;
          const coverClass = state.attributes?.device_class;
          if (coverClass !== undefined && SECURITY_COVER_CLASSES.has(coverClass)) {
            result.push(id);
          }
        }
        for (const id of Registry.reader().getVisibleEntityIdsForDomain('binary_sensor')) {
          const state = hass.states[id];
          if (!state || !this._isEntityRelevant(id, state)) continue;
          const entry = Registry.reader().getEntity(id);
          if (entry?.platform && SECURITY_EXCLUDED_PLATFORMS.has(entry.platform)) continue;
          const sensorClass = state.attributes?.device_class;
          if (sensorClass === undefined || !SECURITY_SENSOR_CLASSES.has(sensorClass)) continue;
          // Skip relay-shadow "opening" sensors: relay devices expose
          // one alongside their primary switch, mirroring the relay
          // rather than a real opening contact.
          if (sensorClass === 'opening' && entry?.device_id) {
            const siblings = Registry.reader().getEntityIdsForDevice(entry.device_id);
            if (siblings.some((sid) => sid.startsWith('switch.'))) continue;
          }
          result.push(id);
        }
        // Pinned extras join the watched set (existence only — the
        // Security view renders them without a visibility filter).
        for (const id of this._config.security_extra_entities || []) {
          if (typeof id === 'string' && hass.states[id] !== undefined) result.push(id);
        }
        break;
      }

      case 'batteries':
        result = getBatteryEntities(Registry.reader(), hass, this._config);
        break;

      case 'climate':
        // One thermostat per room: a Better Thermostat entity already drives its
        // real TRVs (upstream 21).
        result = withoutManagedClimate(
          Registry.reader().getVisibleEntityIdsForDomain('climate'),
          betterThermostatManagedIds(hass, Object.values(hass.entities ?? {}))
        ).filter((id) => hass.states[id] && this._isEntityRelevant(id, hass.states[id]));
        break;

      default:
        result = [];
    }

    this._relevantEntityIds = new Set(result);
    debugLog(`summary-${type}: ${result.length} relevant entities`);
    timeEnd(`summary-getRelevant-${type}`);
  }

  /**
   * How many of the monitored security entities cannot be read at all.
   * Only meaningful for `security`; other summaries report 0.
   */
  private _countUnverifiable(): number {
    const cfg = this._config;
    if (!cfg || cfg.summary_type !== 'security') return 0;
    const states = this.hass?.states;
    if (!states) return 0;
    let unverifiable = 0;
    for (const id of this._relevantEntityIds ?? []) {
      const state = states[id]?.state;
      if (state === 'unavailable' || state === 'unknown') unverifiable++;
    }
    return unverifiable;
  }

  private _calculateCount(): number {
    if (!this.hass) return 0;

    this._getRelevantEntities();
    if (!this._relevantEntityIds || this._relevantEntityIds.size === 0) return 0;

    const hass = this.hass;
    let count = 0;

    switch (this._config.summary_type) {
      case 'lights':
        for (const id of this._relevantEntityIds) {
          if (hass.states[id]?.state === 'on') count++;
        }
        return count;

      case 'switches':
        for (const id of this._relevantEntityIds) {
          if (hass.states[id]?.state === 'on') count++;
        }
        return count;

      case 'covers':
        for (const id of this._relevantEntityIds) {
          // A cover the user flagged as reading backwards counts by what they
          // see, not by what the integration reports (upstream 17).
          const s = effectiveCoverState(id, hass.states[id]?.state, this._config);
          if (s === 'open' || s === 'opening') count++;
        }
        return count;

      case 'security': {
        const extras = new Set(this._config.security_extra_entities || []);
        for (const id of this._relevantEntityIds) {
          const state = hass.states[id];
          if (!state) continue;
          if (id.startsWith('lock.')) {
            if (state.state === 'unlocked') count++;
          } else if (id.startsWith('cover.')) {
            if (state.state === 'open') count++;
          } else if (id.startsWith('binary_sensor.')) {
            if (state.state === 'on') count++;
          } else if (extras.has(id) && state.state === 'on') {
            count++;
          }
        }
        return count;
      }

      case 'batteries': {
        const threshold = this._config.battery_critical_threshold ?? 20;
        const missingIsCritical = this._config.unavailable_batteries_bucket === 'critical';
        for (const id of this._relevantEntityIds) {
          const state = hass.states[id];
          if (!state) continue;
          if (id.startsWith('binary_sensor.')) {
            if (NON_REPORTING_STATES.has(state.state)) {
              if (missingIsCritical) count++;
            } else if (state.state === 'on') {
              count++;
            }
          } else {
            if (state.attributes?.unit_of_measurement && state.attributes.unit_of_measurement !== '%') {
              continue;
            }
            const level = parseFloat(state.state);
            if (isNaN(level)) {
              if (missingIsCritical) count++;
            } else if (level < threshold) {
              count++;
            }
          }
        }
        return count;
      }

      case 'climate':
        for (const id of this._relevantEntityIds) {
          const s = hass.states[id]?.state;
          if (s && s !== 'off' && s !== 'unavailable' && s !== 'unknown') count++;
        }
        return count;

      default:
        return 0;
    }
  }

  private _getDisplayConfig(): TilePresentation {
    const count = this._count;
    const active = count > 0;

    const presentations: Record<SummaryKind, TilePresentation> = {
      lights: {
        icon: 'mdi:lamps',
        name: active
          ? `${count} ${count === 1 ? localize('summary.lights_on_one') : localize('summary.lights_on_many')}`
          : localize('summary.lights_off'),
        color: active ? 'orange' : 'grey',
        path: 'lights',
      },
      covers: {
        icon: 'mdi:blinds-horizontal',
        name: active
          ? `${count} ${count === 1 ? localize('summary.covers_open_one') : localize('summary.covers_open_many')}`
          : localize('summary.covers_closed'),
        color: active ? 'purple' : 'grey',
        path: 'covers',
      },
      security: {
        icon: this._unverifiable > 0 && !active ? 'mdi:shield-alert-outline' : 'mdi:security',
        name: active
          ? `${count} ${localize('summary.security_unsafe')}`
          : this._unverifiable > 0
            ? localize('summary.security_unverifiable')
            : localize('summary.security_safe'),
        color: active ? 'yellow' : 'grey',
        path: 'security',
      },
      batteries: {
        icon: active ? 'mdi:battery-alert' : 'mdi:battery-charging',
        name: active
          ? `${count} ${count === 1 ? localize('summary.batteries_critical_one') : localize('summary.batteries_critical_many')}`
          : localize('summary.batteries_ok'),
        color: active ? 'red' : 'grey',
        path: 'batteries',
      },
      switches: {
        icon: 'mdi:power-socket-de',
        name: active
          ? `${count} ${count === 1 ? localize('summary.switches_on_one') : localize('summary.switches_on_many')}`
          : localize('summary.switches_off'),
        color: active ? 'orange' : 'grey',
        // No switches view exists to link to, so the tile has no path; a tap
        // opens the first switch that is on instead of navigating nowhere.
        path: '',
      },
      climate: {
        icon: 'mdi:thermostat',
        name: active
          ? `${count} ${count === 1 ? localize('summary.climate_active_one') : localize('summary.climate_active_many')}`
          : localize('summary.climate_off'),
        color: active ? 'orange' : 'grey',
        path: 'climate',
      },
    };

    return presentations[this._config.summary_type];
  }

  // Tap navigates to the domain view; hold / double-tap opens
  // more-info for the first watched entity when there is one.
  private _onAction(ev: ActionHandlerEvent): void {
    if (!this.hass || !this._config) return;
    const action = ev.detail.action;
    const presentation = this._getDisplayConfig();
    const first = this._relevantEntityIds && [...this._relevantEntityIds][0];
    // A kind without a view of its own (switches) has no path to navigate to;
    // falling back to more-info keeps the tap useful instead of dead.
    const navigate = presentation.path
      ? { tap_action: { action: 'navigate', navigation_path: presentation.path } }
      : first
        ? { entity: first, tap_action: { action: 'more-info' } }
        : { tap_action: { action: 'none' } };
    const config =
      action === 'tap'
        ? navigate
        : first
          ? { entity: first, hold_action: { action: 'more-info' }, double_tap_action: { action: 'more-info' } }
          : navigate;
    this.dispatchEvent(
      new CustomEvent('hass-action', {
        bubbles: true,
        composed: true,
        detail: { config, action },
      })
    );
  }

  protected updated(): void {
    // Bind HA's action handler to the ha-card once per element
    // instance; Lit reuses the same ha-card node across renders, so
    // remembering the bound node is the correct one-time guard.
    const card = this.shadowRoot?.querySelector<HTMLElement>('ha-card');
    if (!card || card === this._actionBoundCard) return;
    this._actionBoundCard = card;
    bindActionHandler(card, { hasHold: true, hasDoubleClick: true });
  }

  // Tile-card style secondary line. Returns undefined when nothing
  // should be rendered.
  private _renderStateContent(): string | undefined {
    const content = this._config?.state_content;
    if (!content) return undefined;
    const parts = (Array.isArray(content) ? content : [content])
      .map((key) => {
        switch (key) {
          case 'count':
            return `${this._count}`;
          default:
            return '';
        }
      })
      .filter((s) => s.length > 0);
    return parts.length > 0 ? parts.join(' · ') : undefined;
  }

  private _renderDelta(): TemplateResult | undefined {
    if (this._config?.show_delta !== true) return undefined;
    if (this._yesterdayCount === null) return undefined;
    const delta = this._count - this._yesterdayCount;
    if (delta === 0) return html`<span class="delta delta-zero">±0</span>`;
    const symbol = delta > 0 ? '↑' : '↓';
    const cls = delta > 0 ? 'delta-up' : 'delta-down';
    return html`<span class="delta ${cls}">${symbol}${Math.abs(delta)}</span>`;
  }

  protected render() {
    if (!this._config) return html``;
    const presentation = this._getDisplayConfig();
    const colorCss = PALETTE_VARS[presentation.color] || PALETTE_VARS.grey;
    const stateLine = this._renderStateContent();
    const delta = this._renderDelta();

    return html`
      <ha-card role="button" tabindex="0" aria-label=${presentation.name} @action=${this._onAction}>
        <ha-icon class="icon" .icon=${presentation.icon} style="color: ${colorCss}"></ha-icon>
        <div class="name">${presentation.name}</div>
        ${stateLine
          ? html`<div class="state-content">${stateLine}${delta ? html` ${delta}` : ''}</div>`
          : delta
            ? html`<div class="state-content">${delta}</div>`
            : ''}
      </ha-card>
    `;
  }

  getCardSize(): number {
    return 1;
  }

  // Half-section tile: 6 columns wide by default, never narrower
  // than 3 (icon + label need that much room), one row tall.
  getGridOptions(): {
    columns: number | 'full';
    rows: number | 'auto';
    min_columns?: number;
    min_rows?: number;
  } {
    return { columns: 6, rows: 1, min_columns: 3, min_rows: 1 };
  }

  // Card-picker seed: the lights tile is the generic starting point.
  public static getStubConfig(): SummaryCardConfig {
    return { summary_type: 'lights' };
  }

  // Visual editor schema, lazy-loading the shared form editor so it
  // only joins the bundle when an edit dialog actually opens.
  public static async getConfigElement(): Promise<HTMLElement> {
    const { createSimpleConfigEditor } = await import('./SimpleConfigEditor');
    return createSimpleConfigEditor(
      [
        {
          name: 'summary_type',
          required: true,
          selector: {
            select: {
              mode: 'dropdown',
              options: [
                { value: 'lights', label: 'Lights' },
                { value: 'covers', label: 'Covers' },
                { value: 'security', label: 'Security' },
                { value: 'batteries', label: 'Batteries' },
                { value: 'climate', label: 'Climate' },
              ],
            },
          },
        },
        {
          name: 'density',
          selector: {
            select: {
              mode: 'dropdown',
              options: [
                { value: '', label: 'Auto (container query)' },
                { value: 'comfortable', label: 'Comfortable' },
                { value: 'compact', label: 'Compact' },
              ],
            },
          },
        },
      ],
      'card.oriel-summary-card'
    );
  }
}

customElements.define('oriel-summary-card', OrielSummaryCard);

// Intentionally absent from window.customCards: without the strategy
// having initialized the Registry this tile counts nothing, so
// offering it in the card picker only produced blank cards. The
// element registration above keeps strategy-emitted and hand-written
// YAML configs working.
