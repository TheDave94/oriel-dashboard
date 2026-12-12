// Security view: locks, doors, gates, garages, openings, smoke/gas and
// water sensors, each split into the half that needs attention and the
// half that is settled, plus optional cameras and a 24-hour activity
// logbook.
//
// What counts as settled depends on the group: `locked` for locks,
// `closed` for covers, `off` for contact and hazard sensors. Anything
// else with a readable state is attention — that includes states that
// are merely in transit (`locking`, `opening`) and faults (`jammed`,
// an open lock), because a security surface that hides a jammed bolt
// or a half-open garage is worse than useless. Entities reporting
// unavailable/unknown are left out of both halves: they say nothing
// about security either way, and the unavailable-entity alerting
// already covers that failure mode elsewhere.

import type { HomeAssistant } from '../types/homeassistant';
import { densePlacement } from '../utils/view-builder';
import { packSections } from '../utils/section-packing';
import type { LovelaceViewConfig, LovelaceCardConfig, LovelaceSectionConfig } from '../types/lovelace';
import type { OrielConfig } from '../types/strategy';
import { Registry } from '../Registry';
import type { RegistryReader } from '../Registry';
import { effectiveCoverState, type CoverInversionConfig } from '../utils/cover-state';
import { localize } from '../utils/localize';
import { SECURITY_EXCLUDED_PLATFORMS } from '../utils/entity-filter';
import { applyAreaContextToSections, showAreaInSummaries } from '../utils/name-utils';
import { phoneFullWidth } from '../utils/viewport';

interface SecurityViewStrategyParams {
  config?: OrielConfig;
}

// Entities carrying this label still appear in the security groups but
// are kept out of the activity logbook — interior contacts whose
// history there is only noise, for instance. Same convention as the
// `no_dboard` label that hides entities from the dashboard entirely.
const SECTLOG_SILENCED_LABEL = 'no_seclog';

function optedOutOfLog(registry: RegistryReader, entityId: string): boolean {
  const labels = registry.getEntity(entityId)?.labels;
  return labels?.includes(SECTLOG_SILENCED_LABEL) ?? false;
}

/**
 * The 24-hour logbook section: security entities (plus any cameras the
 * caller included) and people, minus opted-out ones. Missing when the
 * activity feed is switched off, when HA has no logbook integration,
 * or when nothing would be listed. Exported for tests.
 */
export function buildActivitySection(
  registry: RegistryReader,
  hass: HomeAssistant,
  dashboardConfig: OrielConfig,
  securityEntityIds: string[]
): LovelaceSectionConfig | null {
  if (dashboardConfig.show_security_activity === false) return null;
  if (hass.config?.components?.includes('logbook') !== true) return null;

  const watched = [...securityEntityIds, ...registry.getVisibleEntityIdsForDomain('person')].filter(
    (entityId) => !optedOutOfLog(registry, entityId)
  );
  if (watched.length === 0) return null;

  return {
    type: 'grid',
    cards: [
      { type: 'heading', heading: localize('security.activity'), heading_style: 'title' },
      {
        type: 'logbook',
        target: { entity_id: watched },
        hours_to_show: 24,
        grid_options: { columns: 12 },
      },
    ],
  };
}

// -- Cameras shown inside the security view ---------------------------

function stillImageCard(entityId: string): LovelaceCardConfig {
  return {
    type: 'picture-entity',
    entity: entityId,
    camera_image: entityId,
    camera_view: 'auto',
    show_state: false,
    show_name: false,
    grid_options: { columns: 6, rows: 2 },
  };
}

/**
 * Bare camera stills — no name, no state — in the manner of HA's own
 * security panel. The richer picture-glance arrangement remains the
 * camera view's job, so the heading merely links across to it when
 * that view exists. Exported for tests.
 */
export function buildCamerasSection(cameraIds: string[], cameraViewEnabled: boolean): LovelaceSectionConfig | null {
  if (cameraIds.length === 0) return null;

  const heading: LovelaceCardConfig = {
    type: 'heading',
    heading: localize('security.cameras'),
    heading_style: 'subtitle',
    icon: 'mdi:cctv',
  };
  if (cameraViewEnabled) {
    heading.tap_action = { action: 'navigate', navigation_path: 'cameras' };
  }
  return { type: 'grid', cards: [heading, ...cameraIds.map(stillImageCard)] };
}

// -- Tiles --------------------------------------------------------------

/**
 * The single tile shape used throughout this view. A control feature,
 * when the group has one, rides inline on the tile (as in the room
 * views); sensor tiles carry no feature at all. One builder keeps the
 * groups from drifting apart — locks once lost their inline feature
 * that way (see #181).
 */
function tileFor(
  entityId: string,
  options: { feature?: string; contents?: string | string[] } = {}
): LovelaceCardConfig {
  const contents = options.contents ?? 'last_changed';
  return {
    type: 'tile',
    ...phoneFullWidth(),
    entity: entityId,
    ...(options.feature ? { features: [{ type: options.feature }], features_position: 'inline' } : {}),
    state_content: contents,
  };
}

// -- Grouping the security entities -------------------------------------

type GroupKey = 'locks' | 'doors' | 'motorisedWindows' | 'garages' | 'openings' | 'smokeAndGas' | 'waterLeak';

type GroupMap = Record<GroupKey, string[]>;

const OPENING_CLASSES = new Set(['door', 'window', 'garage_door', 'opening']);
const HAZARD_CLASSES = new Set(['smoke', 'gas', 'heat']);
const UNREADABLE = new Set(['unavailable', 'unknown']);

function hasSwitchSibling(registry: RegistryReader, deviceId: string): boolean {
  return registry.getEntityIdsForDevice(deviceId).some((sibling) => sibling.startsWith('switch.'));
}

/**
 * Which security group an entity belongs to, if any. Binary opening
 * sensors on devices that also expose a switch are relay-state
 * mirrors rather than contacts (a SONOFF ZBMINIR2's "opening" sensor
 * follows its relay), so they are dropped; platforms on the security
 * exclusion list are dropped too (see entity-filter).
 */
function groupFor(registry: RegistryReader, entityId: string, deviceClass: string | undefined): GroupKey | null {
  if (entityId.startsWith('lock.')) return 'locks';

  if (entityId.startsWith('cover.')) {
    switch (deviceClass) {
      case 'garage':
        return 'garages';
      case 'window':
        return 'motorisedWindows';
      case 'door':
      case 'gate':
        return 'doors';
      default:
        return null;
    }
  }

  if (!entityId.startsWith('binary_sensor.')) return null;

  const entry = registry.getEntity(entityId);
  if (entry?.platform && SECURITY_EXCLUDED_PLATFORMS.has(entry.platform)) return null;
  if (deviceClass === 'opening' && entry?.device_id && hasSwitchSibling(registry, entry.device_id)) {
    return null;
  }
  if (deviceClass && OPENING_CLASSES.has(deviceClass)) return 'openings';
  if (deviceClass && HAZARD_CLASSES.has(deviceClass)) return 'smokeAndGas';
  return deviceClass === 'moisture' ? 'waterLeak' : null;
}

function collectGroups(registry: RegistryReader, hass: HomeAssistant): GroupMap {
  const groups: GroupMap = {
    locks: [],
    doors: [],
    motorisedWindows: [],
    garages: [],
    openings: [],
    smokeAndGas: [],
    waterLeak: [],
  };

  const candidates = ['lock', 'cover', 'binary_sensor'].flatMap((domain) =>
    registry.getVisibleEntityIdsForDomain(domain)
  );
  for (const entityId of candidates) {
    const state = hass.states[entityId];
    if (!state) continue;
    // The `no_security` label keeps an entity out of this view only.
    if (registry.isExcludedFromSecurity(entityId)) continue;
    const group = groupFor(registry, entityId, state.attributes?.device_class);
    if (group) groups[group].push(entityId);
  }
  return groups;
}

// -- Turning a group into a section -------------------------------------

/** A heading badge that acts on every attention entity at once. */
interface BulkAction {
  verb: string;
  badgeIcon: string;
}

interface GroupSpec {
  key: GroupKey;
  calmState: string;
  alertHeadingKey: string;
  calmHeadingKey: string;
  alertIcon: string;
  calmIcon: string;
  tileFeature?: string;
  bulk?: BulkAction;
}

// Display order matters: locks first, then the motorised entries,
// then the passive sensors. The logbook target is built in this same
// order.
const GROUP_SPECS: GroupSpec[] = [
  {
    key: 'locks',
    calmState: 'locked',
    alertHeadingKey: 'security.locks_unlocked',
    calmHeadingKey: 'security.locks_locked',
    alertIcon: 'mdi:lock-open',
    calmIcon: 'mdi:lock',
    tileFeature: 'lock-commands',
    bulk: { verb: 'lock.lock', badgeIcon: 'mdi:lock' },
  },
  {
    key: 'doors',
    calmState: 'closed',
    alertHeadingKey: 'security.doors_open',
    calmHeadingKey: 'security.doors_closed',
    alertIcon: 'mdi:door-open',
    calmIcon: 'mdi:door-closed',
    tileFeature: 'cover-open-close',
    bulk: { verb: 'cover.close_cover', badgeIcon: 'mdi:arrow-down' },
  },
  {
    key: 'motorisedWindows',
    calmState: 'closed',
    alertHeadingKey: 'security.motorized_windows_open',
    calmHeadingKey: 'security.motorized_windows_closed',
    alertIcon: 'mdi:window-open-variant',
    calmIcon: 'mdi:window-closed-variant',
    tileFeature: 'cover-open-close',
    bulk: { verb: 'cover.close_cover', badgeIcon: 'mdi:arrow-down' },
  },
  {
    key: 'garages',
    calmState: 'closed',
    alertHeadingKey: 'security.garages_open',
    calmHeadingKey: 'security.garages_closed',
    alertIcon: 'mdi:garage-open',
    calmIcon: 'mdi:garage',
    tileFeature: 'cover-open-close',
    bulk: { verb: 'cover.close_cover', badgeIcon: 'mdi:arrow-down' },
  },
  {
    key: 'openings',
    calmState: 'off',
    alertHeadingKey: 'security.windows_open',
    calmHeadingKey: 'security.windows_closed',
    alertIcon: 'mdi:window-open',
    calmIcon: 'mdi:window-closed',
  },
  {
    key: 'smokeAndGas',
    calmState: 'off',
    alertHeadingKey: 'security.smoke_gas_active',
    calmHeadingKey: 'security.smoke_gas_inactive',
    alertIcon: 'mdi:smoke-detector-alert',
    calmIcon: 'mdi:smoke-detector',
  },
  {
    key: 'waterLeak',
    calmState: 'off',
    alertHeadingKey: 'security.water_leak_active',
    calmHeadingKey: 'security.water_leak_inactive',
    alertIcon: 'mdi:water-alert',
    calmIcon: 'mdi:water-check',
  },
];

/** Split ids into those needing attention and those in their calm state. */
function partition(
  entityIds: string[],
  hass: HomeAssistant,
  calmState: string,
  inversion?: CoverInversionConfig
): { attention: string[]; calm: string[] } {
  const attention: string[] = [];
  const calm: string[] = [];
  for (const entityId of entityIds) {
    const raw = hass.states[entityId]?.state;
    if (!raw || UNREADABLE.has(raw)) continue;
    // A cover flagged as reading backwards is judged by the reading the user
    // sees: a garage that reports "closed" while standing open must appear under
    // "open", not under "closed" (upstream 17).
    const reading = effectiveCoverState(entityId, raw, inversion) ?? raw;
    (reading === calmState ? calm : attention).push(entityId);
  }
  return { attention, calm };
}

function bulkBadge(bulk: BulkAction, targets: string[]): LovelaceCardConfig {
  return {
    type: 'entity',
    entity: targets[0],
    show_name: false,
    show_state: false,
    tap_action: {
      action: 'perform-action',
      perform_action: bulk.verb,
      target: { entity_id: targets },
    },
    icon: bulk.badgeIcon,
  };
}

function sectionForGroup(
  spec: GroupSpec,
  entityIds: string[],
  hass: HomeAssistant,
  inversion?: CoverInversionConfig
): LovelaceSectionConfig | null {
  const { attention, calm } = partition(entityIds, hass, spec.calmState, inversion);
  if (attention.length === 0 && calm.length === 0) return null;

  const cards: LovelaceCardConfig[] = [];
  const appendHalf = (ids: string[], headingKey: string, icon: string, withBulkBadge: boolean): void => {
    if (ids.length === 0) return;
    const heading: LovelaceCardConfig = {
      type: 'heading',
      heading: localize(headingKey),
      heading_style: 'subtitle',
      icon,
    };
    if (withBulkBadge && spec.bulk) heading.badges = [bulkBadge(spec.bulk, ids)];
    cards.push(heading, ...ids.map((id) => tileFor(id, { feature: spec.tileFeature })));
  };

  appendHalf(attention, spec.alertHeadingKey, spec.alertIcon, true);
  appendHalf(calm, spec.calmHeadingKey, spec.calmIcon, false);
  return cards.length > 0 ? { type: 'grid', cards } : null;
}

/** Entities the user picked by hand to always appear on this view. */
function extrasSection(hass: HomeAssistant, dashboard: OrielConfig): LovelaceSectionConfig | null {
  const picked = (dashboard.security_extra_entities || []).filter((entityId) => hass.states[entityId] !== undefined);
  if (picked.length === 0) return null;

  return {
    type: 'grid',
    cards: [
      {
        type: 'heading',
        heading: localize('security.extra_entities'),
        heading_style: 'subtitle',
        icon: 'mdi:home-alert',
      },
      ...picked.map((id) => tileFor(id, { contents: ['state', 'last_changed'] })),
    ],
  };
}

class OrielViewSecurity extends HTMLElement {
  static async generate(config: SecurityViewStrategyParams, hass: HomeAssistant): Promise<LovelaceViewConfig> {
    const dashboard = config.config || {};
    Registry.initialize(hass, dashboard);
    const registry = Registry.reader();

    const groups = collectGroups(registry, hass);

    const sections: LovelaceSectionConfig[] = [];
    for (const spec of GROUP_SPECS) {
      const section = sectionForGroup(spec, groups[spec.key], hass, {
        cover_inverted_entities: dashboard.cover_inverted_entities,
      });
      if (section) sections.push(section);
    }

    const extras = extrasSection(hass, dashboard);
    if (extras) sections.push(extras);

    const cameraIds =
      dashboard.show_cameras_in_security === true
        ? registry.getVisibleEntityIdsForDomain('camera').filter((entityId) => hass.states[entityId] !== undefined)
        : [];
    const cameras = buildCamerasSection(cameraIds, dashboard.show_camera_view === true);
    if (cameras) sections.push(cameras);

    // The logbook covers the grouped entities plus the cameras (so
    // camera motion events appear too), but not the hand-picked
    // extras. It leads the view unless configured to trail it.
    const watched = [...GROUP_SPECS.flatMap((spec) => groups[spec.key]), ...cameraIds];
    const activity = buildActivitySection(registry, hass, dashboard, watched);
    if (activity) {
      if (dashboard.security_activity_position === 'end') sections.push(activity);
      else sections.unshift(activity);
    }

    const placed = showAreaInSummaries(dashboard) ? applyAreaContextToSections(registry, sections, hass) : sections;
    return {
      type: 'sections',
      ...densePlacement(dashboard),
      sections: packSections(dashboard, placed, 'security'),
    };
  }
}

customElements.define('ll-strategy-view-oriel-security', OrielViewSecurity);
