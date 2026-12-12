// ====================================================================
// Editor tab — Summaries
// ====================================================================
// The biggest tab in the editor (~150 LOC of hand-rolled markup, 17
// fields). Migrates the bulk to ha-form; the security-extra-entities
// custom picker stays as a sibling (it's a searchable entity-list,
// not a single ha-selector — future beta can replace it with HA's
// `selector: { entity: { multiple: true } }`).
//
// Field list:
//   summaries_columns                 select(2|3|4)
//   show_area_in_summaries            boolean default false (cross-cutting)
//   show_light_summary                boolean default true
//   group_lights_by_floors            boolean
//   nested_light_groups               boolean
//   lights_sort_by                    select(last_changed|name)
//   show_covers_summary               boolean default true
//     show_partially_open_covers      boolean
//     group_covers_by_floors          boolean
//   show_security_summary             boolean default true
//     show_security_activity          boolean default true (security view)
//     security_activity_at_end        boolean → security_activity_position
//     show_cameras_in_security        boolean (security view)
//   show_climate_summary              boolean
//   show_battery_summary              boolean default true
//     hide_mobile_app_batteries       boolean
//     hide_battery_notes_entities     boolean
//     battery_critical_threshold      number 1..99
//     battery_low_threshold           number 1..99
//     unavailable_batteries_bucket    select(critical|good)
//   show_maintenance_view             boolean default false
//
// All nested fields render unconditionally (matches legacy
// behaviour — the indentation in the old editor was purely visual).
// ====================================================================

import { html, type TemplateResult } from 'lit';
import type { OrielConfig, SummaryType } from '../../types/strategy';
import { localize } from '../../utils/localize';
import type { TabRenderContext } from './ViewsTab';

type ColumnCount = 2 | 3 | 4;
type LightsSortBy = 'last_changed' | 'name';
type BatteriesBucket = 'critical' | 'good';

interface SummariesData {
  summaries_columns: ColumnCount;
  show_light_summary: boolean;
  show_light_view: boolean;
  show_covers_view: boolean;
  show_security_view: boolean;
  show_climate_view: boolean;
  group_lights_by_floors: boolean;
  nested_light_groups: boolean;
  lights_sort_by: LightsSortBy;
  show_covers_summary: boolean;
  show_partially_open_covers: boolean;
  group_covers_by_floors: boolean;
  show_security_summary: boolean;
  show_security_activity: boolean;
  security_activity_at_end: boolean;
  show_cameras_in_security: boolean;
  show_climate_summary: boolean;
  show_switches_summary: boolean;
  show_battery_summary: boolean;
  show_battery_view: boolean;
  hide_mobile_app_batteries: boolean;
  show_area_in_summaries: boolean;
  hide_battery_notes_entities: boolean;
  battery_critical_threshold: number;
  battery_low_threshold: number;
  unavailable_batteries_bucket: BatteriesBucket;
  show_camera_view: boolean;
  show_humidity_summary: boolean;
  humidity_low_threshold: number;
  humidity_high_threshold: number;
  show_maintenance_view: boolean;
}

function readData(c: OrielConfig): SummariesData {
  const cols = c.summaries_columns;
  return {
    summaries_columns: cols === 3 ? 3 : cols === 4 ? 4 : 2,
    show_light_summary: c.show_light_summary !== false,
    show_light_view: c.show_light_view === true,
    show_covers_view: c.show_covers_view === true,
    show_security_view: c.show_security_view === true,
    show_climate_view: c.show_climate_view === true,
    group_lights_by_floors: c.group_lights_by_floors === true,
    nested_light_groups: c.nested_light_groups === true,
    lights_sort_by: c.lights_sort_by === 'name' ? 'name' : 'last_changed',
    show_covers_summary: c.show_covers_summary !== false,
    show_partially_open_covers: c.show_partially_open_covers === true,
    group_covers_by_floors: c.group_covers_by_floors === true,
    show_security_summary: c.show_security_summary !== false,
    show_security_activity: c.show_security_activity !== false,
    security_activity_at_end: c.security_activity_position === 'end',
    show_cameras_in_security: c.show_cameras_in_security === true,
    show_climate_summary: c.show_climate_summary === true,
    show_switches_summary: c.show_switches_summary === true,
    show_battery_summary: c.show_battery_summary !== false,
    show_battery_view: (c.show_battery_view ?? c.show_battery_summary) !== false,
    hide_mobile_app_batteries: c.hide_mobile_app_batteries === true,
    // General flag; honor the legacy battery-only flag as a read-migrated alias (#131).
    show_area_in_summaries: c.show_area_in_summaries === true || c.show_area_in_battery_view === true,
    hide_battery_notes_entities: c.hide_battery_notes_entities === true,
    battery_critical_threshold: c.battery_critical_threshold ?? 20,
    battery_low_threshold: c.battery_low_threshold ?? 50,
    unavailable_batteries_bucket: c.unavailable_batteries_bucket === 'critical' ? 'critical' : 'good',
    show_camera_view: c.show_camera_view === true,
    show_humidity_summary: c.show_humidity_summary === true,
    humidity_low_threshold: c.humidity_low_threshold ?? 30,
    humidity_high_threshold: c.humidity_high_threshold ?? 60,
    show_maintenance_view: c.show_maintenance_view === true,
  };
}

const SCHEMA = [
  {
    name: 'summaries_columns',
    selector: {
      select: {
        mode: 'box',
        options: [
          { value: 2, label: localize('editor.columns_2') },
          { value: 3, label: localize('editor.columns_3') },
          { value: 4, label: localize('editor.columns_4') },
        ],
      },
    },
  },
  // Cross-cutting summary option — applies to the flat summary views
  // (batteries/security/climate). See issue #131.
  { name: 'show_area_in_summaries', selector: { boolean: {} } },
  { name: 'show_light_summary', selector: { boolean: {} } },
  { name: 'group_lights_by_floors', selector: { boolean: {} } },
  { name: 'nested_light_groups', selector: { boolean: {} } },
  {
    name: 'lights_sort_by',
    selector: {
      select: {
        mode: 'list',
        options: [
          { value: 'last_changed', label: localize('editor.lights_sort_by_last_changed') },
          { value: 'name', label: localize('editor.lights_sort_by_name') },
        ],
      },
    },
  },
  { name: 'show_covers_summary', selector: { boolean: {} } },
  { name: 'show_partially_open_covers', selector: { boolean: {} } },
  { name: 'group_covers_by_floors', selector: { boolean: {} } },
  { name: 'show_security_summary', selector: { boolean: {} } },
  { name: 'show_security_activity', selector: { boolean: {} } },
  { name: 'security_activity_at_end', selector: { boolean: {} } },
  { name: 'show_cameras_in_security', selector: { boolean: {} } },
  { name: 'show_climate_summary', selector: { boolean: {} } },
  { name: 'show_switches_summary', selector: { boolean: {} } },
  { name: 'show_light_view', selector: { boolean: {} } },
  { name: 'show_covers_view', selector: { boolean: {} } },
  { name: 'show_security_view', selector: { boolean: {} } },
  { name: 'show_climate_view', selector: { boolean: {} } },
  { name: 'show_battery_summary', selector: { boolean: {} } },
  { name: 'show_battery_view', selector: { boolean: {} } },
  { name: 'hide_mobile_app_batteries', selector: { boolean: {} } },
  { name: 'hide_battery_notes_entities', selector: { boolean: {} } },
  {
    name: 'battery_critical_threshold',
    selector: { number: { min: 1, max: 99, step: 1, unit_of_measurement: '%', mode: 'box' } },
  },
  {
    name: 'battery_low_threshold',
    selector: { number: { min: 1, max: 99, step: 1, unit_of_measurement: '%', mode: 'box' } },
  },
  {
    name: 'unavailable_batteries_bucket',
    selector: {
      select: {
        mode: 'list',
        options: [
          { value: 'critical', label: localize('editor.unavailable_batteries_critical') },
          { value: 'good', label: localize('editor.unavailable_batteries_good') },
        ],
      },
    },
  },
  { name: 'show_camera_view', selector: { boolean: {} } },
  { name: 'show_humidity_summary', selector: { boolean: {} } },
  {
    name: 'humidity_low_threshold',
    selector: { number: { min: 1, max: 99, step: 1, unit_of_measurement: '%', mode: 'box' } },
  },
  {
    name: 'humidity_high_threshold',
    selector: { number: { min: 1, max: 99, step: 1, unit_of_measurement: '%', mode: 'box' } },
  },
  { name: 'show_maintenance_view', selector: { boolean: {} } },
] as const;

function buildPatch(v: Partial<SummariesData>): Partial<OrielConfig> {
  const p: Partial<OrielConfig> = {};

  // 2-column is the default — persist 3 or 4 only.
  p.summaries_columns =
    v.summaries_columns === 3 || v.summaries_columns === 4
      ? v.summaries_columns
      : undefined;

  // default-true booleans → only persist false.
  p.show_light_summary = v.show_light_summary === false ? false : undefined;
  p.show_covers_summary = v.show_covers_summary === false ? false : undefined;
  p.show_security_summary = v.show_security_summary === false ? false : undefined;
  p.show_security_activity = v.show_security_activity === false ? false : undefined;
  p.show_battery_summary = v.show_battery_summary === false ? false : undefined;
  // Persist only when it diverges from the tile toggle it defaults to.
  p.show_battery_view =
    v.show_battery_view === (v.show_battery_summary !== false) ? undefined : v.show_battery_view;

  // security view — activity trails when checked; cameras default-false.
  p.security_activity_position = v.security_activity_at_end === true ? 'end' : undefined;
  p.show_cameras_in_security = v.show_cameras_in_security === true ? true : undefined;

  // default-false booleans → only persist true.
  p.group_lights_by_floors = v.group_lights_by_floors === true ? true : undefined;
  p.nested_light_groups = v.nested_light_groups === true ? true : undefined;
  p.show_partially_open_covers = v.show_partially_open_covers === true ? true : undefined;
  p.group_covers_by_floors = v.group_covers_by_floors === true ? true : undefined;
  p.show_climate_summary = v.show_climate_summary === true ? true : undefined;
  p.show_switches_summary = v.show_switches_summary === true ? true : undefined;
  p.show_light_view = v.show_light_view === true ? true : undefined;
  p.show_covers_view = v.show_covers_view === true ? true : undefined;
  p.show_security_view = v.show_security_view === true ? true : undefined;
  p.show_climate_view = v.show_climate_view === true ? true : undefined;
  p.hide_mobile_app_batteries = v.hide_mobile_app_batteries === true ? true : undefined;
  p.show_area_in_summaries = v.show_area_in_summaries === true ? true : undefined;
  // Migrate the legacy battery-only flag away once the general toggle is saved (#131).
  p.show_area_in_battery_view = undefined;
  p.hide_battery_notes_entities = v.hide_battery_notes_entities === true ? true : undefined;

  // selects → only persist when not the default.
  p.lights_sort_by = v.lights_sort_by === 'name' ? 'name' : undefined;
  p.unavailable_batteries_bucket =
    v.unavailable_batteries_bucket === 'critical' ? 'critical' : undefined;

  // numbers → only persist when not the default.
  p.battery_critical_threshold =
    typeof v.battery_critical_threshold === 'number' && v.battery_critical_threshold !== 20
      ? v.battery_critical_threshold
      : undefined;
  p.battery_low_threshold =
    typeof v.battery_low_threshold === 'number' && v.battery_low_threshold !== 50
      ? v.battery_low_threshold
      : undefined;

  // camera overview — default-false boolean → persist true.
  p.show_camera_view = v.show_camera_view === true ? true : undefined;

  // humidity — default-false boolean → persist true; numbers → persist non-default.
  p.show_humidity_summary = v.show_humidity_summary === true ? true : undefined;
  p.humidity_low_threshold =
    typeof v.humidity_low_threshold === 'number' && v.humidity_low_threshold !== 30
      ? v.humidity_low_threshold
      : undefined;
  p.humidity_high_threshold =
    typeof v.humidity_high_threshold === 'number' && v.humidity_high_threshold !== 60
      ? v.humidity_high_threshold
      : undefined;

  // maintenance view — default-false boolean → persist true.
  p.show_maintenance_view = v.show_maintenance_view === true ? true : undefined;

  return p;
}

export interface SummariesTabRenderContext extends TabRenderContext {
  /**
   * The legacy editor renders a custom searchable entity picker for
   * `security_extra_entities` inline. ha-form doesn't host it well
   * yet (it's a stateful multi-select with free-text search), so the
   * parent passes the markup in as a slot. Future beta can replace
   * with `selector: { entity: { multiple: true, filter: ... } }`.
   */
  securityExtraSlot: TemplateResult;
  /**
   * Custom reorder control for the summary tiles (#202). ha-form has no
   * reorder primitive, so the tab hosts it as a sibling slot.
   */
  summariesOrderSlot: TemplateResult;
}

export function renderSummariesTab(ctx: SummariesTabRenderContext): TemplateResult {
  const { hass, config, onChange, securityExtraSlot, summariesOrderSlot } = ctx;
  const data = readData(config);

  return html`
    <div class="section">
      <div class="section-title">${localize('editor.section_summaries')}</div>
      <ha-form
        .hass=${hass}
        .data=${data}
        .schema=${SCHEMA}
        .computeLabel=${(s: { name: string }) => localize(`editor.${s.name}`)}
        .computeHelper=${(s: { name: string }) =>
          // F2-root: localize() returns '' on a miss — the desired
          // "no helper text" result, so no key-compare needed.
          localize(`editor.${s.name}_desc`)}
        @value-changed=${(ev: CustomEvent<{ value: Partial<SummariesData> }>) => {
          onChange(buildPatch(ev.detail.value));
        }}
      ></ha-form>
      ${summariesOrderSlot}
      ${securityExtraSlot}
    </div>
  `;
}

// --------------------------------------------------------------------
// Summary tile order (#202) — custom control, not ha-form
// --------------------------------------------------------------------
// ha-form has no reorder primitive, so the tab renders the list itself and
// the parent passes it in as a slot (same pattern as securityExtraSlot).
// The persisted value is always the FULL effective order: that way a kind
// that is currently toggled off keeps its slot instead of falling to the
// end when it is switched back on.

const DEFAULT_SUMMARY_ORDER: SummaryType[] = [
  'lights',
  'covers',
  'security',
  'batteries',
  'climate',
];

/** Configured order first, then every remaining kind in default order. */
export function effectiveSummariesOrder(config: OrielConfig): SummaryType[] {
  const seen = new Set<SummaryType>();
  const out: SummaryType[] = [];
  for (const kind of [...(config.summaries_order || []), ...DEFAULT_SUMMARY_ORDER]) {
    if (!DEFAULT_SUMMARY_ORDER.includes(kind) || seen.has(kind)) continue;
    seen.add(kind);
    out.push(kind);
  }
  return out;
}

/** Which summary tiles are currently switched on. */
function enabledSummaryKinds(config: OrielConfig): Set<SummaryType> {
  const on = new Set<SummaryType>();
  if (config.show_light_summary !== false) on.add('lights');
  if (config.show_covers_summary !== false) on.add('covers');
  if (config.show_security_summary !== false) on.add('security');
  if (config.show_battery_summary !== false) on.add('batteries');
  if (config.show_climate_summary === true) on.add('climate');
  if (config.show_switches_summary === true) on.add('switches');
  return on;
}

export function renderSummariesOrder(
  config: OrielConfig,
  onReorder: (order: SummaryType[]) => void,
): TemplateResult {
  const order = effectiveSummariesOrder(config);
  const enabled = enabledSummaryKinds(config);
  // Move up/down within the ENABLED subsequence, leaving disabled kinds
  // where they are in the persisted order.
  const move = (kind: SummaryType, delta: -1 | 1): void => {
    const visible = order.filter((k) => enabled.has(k));
    const from = visible.indexOf(kind);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= visible.length) return;
    const target = visible[to];
    if (target === undefined) return;
    const next = [...order];
    const a = next.indexOf(kind);
    const b = next.indexOf(target);
    if (a < 0 || b < 0) return;
    next[a] = target;
    next[b] = kind;
    onReorder(next);
  };

  return html`
    <div style="font-size: 13px; font-weight: 500; color: var(--primary-text-color); margin-top: 12px;">
      ${localize('editor.summaries_order')}
    </div>
    <div class="description" style="margin-left: 0; margin-bottom: 8px;">
      ${localize('editor.summaries_order_desc')}
    </div>
    ${order
      .filter((kind) => enabled.has(kind))
      .map(
        (kind, index, shown) => html`
          <div
            style="display: flex; align-items: center; gap: 8px; padding: 2px 0;"
            data-summary-kind=${kind}
          >
            <span style="flex: 1; color: var(--primary-text-color); font-size: 13px;">
              ${localize(`editor.summary_kind_${kind}`)}
            </span>
            <button
              style="min-width: 28px; padding: 2px 6px;"
              ?disabled=${index === 0}
              @click=${() => move(kind, -1)}
            >
              &#x2191;
            </button>
            <button
              style="min-width: 28px; padding: 2px 6px;"
              ?disabled=${index === shown.length - 1}
              @click=${() => move(kind, 1)}
            >
              &#x2193;
            </button>
          </div>
        `
      )}
  `;
}
