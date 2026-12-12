// Room view strategy: one area's detail view — header badges from its
// sensors, a camera hero / camera section when present, and the
// entity groups (lights, locks, climate, covers, media, scenes, misc,
// automations, scripts, pins) assembled in the configured order.
// Registered as `ll-strategy-view-oriel-room`; reached only through
// that tag and `generate`.

import type { HomeAssistant } from '../types/homeassistant';
import { densePlacement } from '../utils/view-builder';
import { packSections } from '../utils/section-packing';
import type {
  LovelaceViewConfig,
  LovelaceCardConfig,
  LovelaceSectionConfig,
  LovelaceBadgeConfig,
} from '../types/lovelace';
import type { AreaRegistryEntry, EntityRegistryEntry } from '../types/registries';
import type { RoomEntities, SensorEntities, RoomSectionKey, CustomCard, OrielConfig } from '../types/strategy';
import { DEFAULT_ROOM_SECTION_ORDER, VALID_ROOM_SECTION_KEYS } from '../types/strategy';
import { stripAreaName, tileName, sortByLastChanged } from '../utils/name-utils';
import { Registry } from '../Registry';
import type { RegistryReader } from '../Registry';
import { timeStart, timeEnd, debugLog } from '../utils/debug';
import { localize } from '../utils/localize';
import { resolveDensity } from '../utils/density';
import { BADGE_COLOR_MAP, getColorForEntity, isDefaultShowName, resolveShowName } from '../utils/badge-utils';
import { applyStateIcon } from '../utils/state-iconography';
import { isStateStale, isMeasurementSensor, staleThresholdMs } from '../utils/staleness';
import { extractCameraCompanions, hasAnyCompanion, sanitizeCompanionList } from '../utils/camera-companions';
import {
  buildBubblePopupSection,
  isBubbleActionable,
  isBubbleCardInstalled,
  withBubbleTapAction,
} from '../utils/bubble-integration';
// Per-domain support predicates live in utils/domain-features — the
// single source of truth shared with the Bubble pop-up control builder.
import { fanSupportsSpeed, mediaPlayerSupportsPlayback } from '../utils/domain-features';
import { applyTileActions, coverStateContent } from '../utils/tile-actions';
import { betterThermostatManagedIds } from '../utils/climate-dedup';

/** Fresh, empty domain buckets for one room's entities. */
function emptyRoomBuckets(): RoomEntities {
  return {
    lights: [],
    covers: [],
    covers_curtain: [],
    covers_window: [],
    scenes: [],
    climate: [],
    media_player: [],
    vacuum: [],
    fan: [],
    humidifier: [],
    valve: [],
    water_heater: [],
    siren: [],
    buttons: [],
    switches: [],
    locks: [],
    automations: [],
    scripts: [],
    cameras: [],
  };
}

/** Fresh, empty sensor buckets for one room's badge candidates. */
function emptySensorBuckets(): SensorEntities {
  return {
    temperature: [],
    humidity: [],
    pm1: [],
    pm25: [],
    pm10: [],
    radon: [],
    co2: [],
    voc: [],
    motion: [],
    occupancy: [],
    illuminance: [],
    absolute_humidity: [],
    soil_moisture: [],
    battery: [],
    window: [],
    door: [],
    smoke: [],
    gas: [],
    leak: [],
  };
}

/**
 * Route one `sensor.*` entity into its badge bucket. The check order
 * is the contract: battery first (and only %-based name matches, so
 * power/runtime sensors cannot fake a low-battery badge), then the
 * swallowed classes — temperature and humidity are shown only from
 * the area's explicit sensor assignment, never auto-detected — then
 * soil moisture ahead of the generic % fallthrough, then absolute
 * humidity, then particulates (pm2.5 and pm10 before pm1, whose
 * substring would otherwise claim them), and finally the gases and
 * illuminance. A swallowed entity goes nowhere but stops here.
 */
function placeSensorInBucket(
  entityId: string,
  sensors: SensorEntities,
  rawState: string,
  deviceClass: string | undefined,
  unit: string | undefined
): void {
  if (deviceClass === 'battery' || (entityId.includes('battery') && unit === '%')) {
    const level = parseFloat(rawState);
    if (!isNaN(level) && level < 20) sensors.battery.push(entityId);
    return;
  }
  if (deviceClass === 'temperature' || unit === '°C' || unit === '°F') return;
  if (deviceClass === 'moisture') {
    sensors.soil_moisture.push(entityId);
    return;
  }
  if (deviceClass === 'humidity' || unit === '%') return;
  if (unit === 'g/m³') {
    sensors.absolute_humidity.push(entityId);
    return;
  }
  if (deviceClass === 'pm25' || entityId.includes('pm_2_5') || entityId.includes('pm25')) {
    sensors.pm25.push(entityId);
    return;
  }
  if (deviceClass === 'pm10' || entityId.includes('pm_10') || entityId.includes('pm10')) {
    sensors.pm10.push(entityId);
    return;
  }
  if (deviceClass === 'pm1' || /(^|[._])pm_?1($|[._])/.test(entityId)) {
    sensors.pm1.push(entityId);
    return;
  }
  if (deviceClass === 'carbon_dioxide' || entityId.includes('co2')) {
    sensors.co2.push(entityId);
    return;
  }
  if (deviceClass === 'volatile_organic_compounds' || entityId.includes('voc')) {
    sensors.voc.push(entityId);
    return;
  }
  // Radon sensors usually carry no device_class at all, only a becquerel
  // unit, so the unit has to be part of the match or the entity is dropped
  // silently (#464 upstream: an existing radon tile simply never appeared).
  if (deviceClass === 'radon' || unit === 'Bq/m³' || unit === 'Bq/m3' || unit === 'pCi/L') {
    sensors.radon.push(entityId);
    return;
  }
  if (deviceClass === 'illuminance' || unit === 'lx') {
    sensors.illuminance.push(entityId);
  }
}

/**
 * Route one `binary_sensor.*` entity into its badge bucket by
 * device_class. Note the two moisture meanings: on a binary sensor it
 * is a leak, on a plain sensor (handled above) it is soil moisture.
 * Carbon monoxide rides the gas bucket.
 */
function placeBinarySensorInBucket(entityId: string, sensors: SensorEntities, deviceClass: string | undefined): void {
  switch (deviceClass) {
    case 'motion':
      sensors.motion.push(entityId);
      break;
    case 'occupancy':
    case 'presence':
      sensors.occupancy.push(entityId);
      break;
    case 'window':
      sensors.window.push(entityId);
      break;
    case 'door':
      sensors.door.push(entityId);
      break;
    case 'smoke':
      sensors.smoke.push(entityId);
      break;
    case 'moisture':
      sensors.leak.push(entityId);
      break;
    case 'gas':
    case 'carbon_monoxide':
      sensors.gas.push(entityId);
      break;
    default:
      break;
  }
}

interface CategorizedRoomEntities {
  rooms: RoomEntities;
  sensors: SensorEntities;
}

/**
 * Sort one area's visible entities into domain buckets and sensor
 * buckets. Entities without state are dropped, as are unavailable
 * ones unless the config asks to keep them. Locks, automations,
 * scripts and cameras are opt-in domains (cameras default on); lawn
 * mowers share the vacuum bucket. Domains are mutually exclusive, so
 * dispatch is a single switch on the domain part of the entity id.
 */
function categorizeAreaEntities(
  visibleEntities: EntityRegistryEntry[],
  hass: HomeAssistant,
  dashboardConfig: OrielConfig,
  managedClimate: Set<string>
): CategorizedRoomEntities {
  const rooms = emptyRoomBuckets();
  const sensors = emptySensorBuckets();
  const hideUnavailable = dashboardConfig.hide_unavailable_in_rooms !== false;

  for (const entity of visibleEntities) {
    const entityId = entity.entity_id;
    const state = hass.states[entityId];
    if (!state) continue;
    if (hideUnavailable && state.state === 'unavailable') continue;

    const domain = entityId.split('.')[0];
    const deviceClass = state.attributes?.device_class as string | undefined;
    const unit = state.attributes?.unit_of_measurement as string | undefined;

    switch (domain) {
      case 'light':
        rooms.lights.push(entityId);
        break;
      case 'cover':
        if (deviceClass === 'curtain') rooms.covers_curtain.push(entityId);
        else if (
          deviceClass === 'window' ||
          deviceClass === 'door' ||
          deviceClass === 'gate' ||
          deviceClass === 'garage'
        ) {
          rooms.covers_window.push(entityId);
        } else rooms.covers.push(entityId);
        break;
      case 'scene':
        rooms.scenes.push(entityId);
        break;
      case 'climate':
        // A Better Thermostat entity already drives its real TRVs; listing both
        // shows the room twice (upstream 21).
        if (!managedClimate.has(entityId)) rooms.climate.push(entityId);
        break;
      case 'media_player':
        rooms.media_player.push(entityId);
        break;
      case 'vacuum':
      case 'lawn_mower':
        rooms.vacuum.push(entityId);
        break;
      case 'fan':
        rooms.fan.push(entityId);
        break;
      case 'humidifier':
        rooms.humidifier.push(entityId);
        break;
      case 'valve':
        rooms.valve.push(entityId);
        break;
      case 'water_heater':
        rooms.water_heater.push(entityId);
        break;
      case 'siren':
        rooms.siren.push(entityId);
        break;
      case 'button':
      case 'input_button':
        rooms.buttons.push(entityId);
        break;
      case 'switch':
        rooms.switches.push(entityId);
        break;
      case 'lock':
        if (dashboardConfig.show_locks_in_rooms) rooms.locks.push(entityId);
        break;
      case 'automation':
        if (dashboardConfig.show_automations_in_rooms) rooms.automations.push(entityId);
        break;
      case 'script':
        if (dashboardConfig.show_scripts_in_rooms) rooms.scripts.push(entityId);
        break;
      case 'camera':
        if (dashboardConfig.show_cameras_in_rooms !== false) rooms.cameras.push(entityId);
        break;
      case 'sensor':
        placeSensorInBucket(entityId, sensors, state.state, deviceClass, unit);
        break;
      case 'binary_sensor':
        placeBinarySensorInBucket(entityId, sensors, deviceClass);
        break;
      default:
        break;
    }
  }

  return { rooms, sensors };
}

/**
 * Apply the per-area `groups_options` hidden/order settings to every
 * bucket in place. Hidden entries are filtered out first; a custom
 * order then sorts by position in the list, with unlisted entries
 * keeping their relative place at the end.
 */
function applyGroupsOptions(rooms: RoomEntities, groupsOptions: Record<string, any>): void {
  for (const groupKey of Object.keys(rooms) as (keyof RoomEntities)[]) {
    let bucket: string[] = rooms[groupKey] ?? [];
    const groupOpts = groupsOptions[groupKey];
    if (groupOpts) {
      if (groupOpts.hidden?.length > 0) {
        const hiddenSet = new Set<string>(groupOpts.hidden);
        bucket = bucket.filter((entityId: string) => !hiddenSet.has(entityId));
      }
      if (groupOpts.order?.length > 0) {
        const orderMap = new Map<string, number>(groupOpts.order.map((id: string, index: number) => [id, index]));
        bucket.sort((a: string, b: string) => (orderMap.get(a) ?? 9999) - (orderMap.get(b) ?? 9999));
      }
    }
    rooms[groupKey] = bucket;
  }
}

interface BadgeCandidate {
  entity: string;
  color: string;
  showName?: boolean;
}

interface RoomBadgeInputs {
  area: AreaRegistryEntry;
  hass: HomeAssistant;
  dashboardConfig: OrielConfig;
  groupsOptions: Record<string, any>;
  sensors: SensorEntities;
}

/**
 * Header badges for the room: the area's assigned temperature and
 * humidity sensors first (when they exist and are not excluded),
 * then one badge per auto-detected sensor type — window and door
 * contacts are the exception and show every match — coloured from
 * the shared badge colour map. Per-area badge config hides entries,
 * adds extras (never duplicating the assigned temperature/humidity),
 * and overrides name visibility. When `mark_stale_in_rooms` is on, a
 * stale measurement sensor (sensor domain only) is muted grey with a
 * clock-alert icon instead of its normal colour.
 */
function buildRoomBadges(registry: RegistryReader, inputs: RoomBadgeInputs): LovelaceBadgeConfig[] {
  const { area, hass, dashboardConfig, groupsOptions, sensors } = inputs;

  const assignedSensorIfPresent = (entityId: string | null | undefined): string | null =>
    entityId && hass.states[entityId] && !registry.isEntityExcluded(entityId) ? entityId : null;
  const primaryTemp = assignedSensorIfPresent(area.temperature_entity_id);
  const primaryHumidity = assignedSensorIfPresent(area.humidity_entity_id);

  const badgeOpts = groupsOptions.badges;
  const hasBadgeConfig = !!badgeOpts;

  const candidates: BadgeCandidate[] = [];
  const pushCandidate = (entityId: string, colorKey: string, dcOverride?: string): void => {
    const deviceClass = dcOverride || (hass.states[entityId]?.attributes?.device_class as string | undefined);
    candidates.push({
      entity: entityId,
      color: BADGE_COLOR_MAP[colorKey] || 'grey',
      ...(isDefaultShowName(deviceClass) ? { showName: true } : {}),
    });
  };

  const firstMatchTypes: Array<[string[], string]> = [
    [sensors.pm1, 'pm1'],
    [sensors.pm25, 'pm25'],
    [sensors.pm10, 'pm10'],
    [sensors.radon, 'radon'],
    [sensors.co2, 'carbon_dioxide'],
    [sensors.voc, 'volatile_organic_compounds'],
    [sensors.illuminance, 'illuminance'],
    [sensors.battery, 'battery'],
    [sensors.motion, 'motion'],
    [sensors.occupancy, 'occupancy'],
    [sensors.absolute_humidity, 'moisture'],
    [sensors.soil_moisture, 'moisture'],
    [sensors.smoke, 'smoke'],
    [sensors.gas, 'gas'],
    [sensors.leak, 'moisture'],
  ];
  for (const [entities, colorKey] of firstMatchTypes) {
    if (entities[0]) pushCandidate(entities[0], colorKey);
  }

  if (dashboardConfig.show_window_contacts_in_rooms !== false) {
    for (const entityId of sensors.window) pushCandidate(entityId, 'window', 'window');
  }
  if (dashboardConfig.show_door_contacts_in_rooms !== false) {
    for (const entityId of sensors.door) pushCandidate(entityId, 'door', 'door');
  }

  let visibleCandidates = candidates;
  if (hasBadgeConfig) {
    if (badgeOpts.hidden?.length) {
      const hiddenSet = new Set<string>(badgeOpts.hidden);
      visibleCandidates = visibleCandidates.filter((candidate) => !hiddenSet.has(candidate.entity));
    }
    if (badgeOpts.additional?.length) {
      for (const entityId of badgeOpts.additional) {
        if (entityId === area.temperature_entity_id || entityId === area.humidity_entity_id) {
          continue;
        }
        if (hass.states[entityId] && !visibleCandidates.some((candidate) => candidate.entity === entityId)) {
          visibleCandidates.push({ entity: entityId, color: getColorForEntity(entityId, hass) });
        }
      }
    }
  }

  const namesVisible = hasBadgeConfig ? new Set<string>(badgeOpts.names_visible || []) : null;
  const namesHidden = hasBadgeConfig ? new Set<string>(badgeOpts.names_hidden || []) : null;

  const markStale = dashboardConfig.mark_stale_in_rooms === true;
  const staleMs = markStale ? staleThresholdMs(dashboardConfig) : 0;
  const stalePresentation = (entityId: string): { color?: string; icon?: string } => {
    if (!markStale || !entityId.startsWith('sensor.')) return {};
    const state = hass.states[entityId];
    if (!isMeasurementSensor(state) || !isStateStale(state, staleMs)) return {};
    return { color: 'grey', icon: 'mdi:clock-alert-outline' };
  };

  const badges: LovelaceBadgeConfig[] = [];
  if (primaryTemp)
    badges.push({
      type: 'entity',
      entity: primaryTemp,
      color: 'red',
      tap_action: { action: 'more-info' },
      ...stalePresentation(primaryTemp),
    });
  if (primaryHumidity)
    badges.push({
      type: 'entity',
      entity: primaryHumidity,
      color: 'indigo',
      tap_action: { action: 'more-info' },
      ...stalePresentation(primaryHumidity),
    });
  for (const candidate of visibleCandidates) {
    const showName = resolveShowName(candidate.entity, !!candidate.showName, namesVisible, namesHidden);
    badges.push({
      type: 'entity',
      entity: candidate.entity,
      color: candidate.color,
      tap_action: { action: 'more-info' },
      ...(showName ? { show_name: true } : {}),
      ...stalePresentation(candidate.entity),
    });
  }

  // User badges aimed at this room (upstream 538). Appended last, so a curated
  // badge is never pushed out of the header by auto-detected ones.
  for (const custom of dashboardConfig.custom_badges ?? []) {
    if (custom.target_area !== area.area_id) continue;
    if (!custom.parsed_config) continue;
    badges.push(custom.parsed_config as LovelaceBadgeConfig);
  }
  return badges;
}

interface CameraSectionInputs {
  area: AreaRegistryEntry;
  hass: HomeAssistant;
  dashboardConfig: OrielConfig;
  cameraHero: boolean;
  cameraIds: string[];
}

/**
 * The room's camera sections: the full-width hero picture card first
 * (when `camera_hero` is set for the area — the hero camera is then
 * excluded from the regular section below), then the cameras section
 * with one camera card per remaining camera. Companion entities
 * (light, motion, siren, battery, doorbell) ride along as glance
 * entities in that fixed order when the camera has any.
 */
function buildCameraSections(
  registry: RegistryReader,
  inputs: CameraSectionInputs
): LovelaceSectionConfig[] {
  const { area, hass, dashboardConfig, cameraHero, cameraIds } = inputs;
  const sections: LovelaceSectionConfig[] = [];
  if (cameraIds.length === 0) return sections;

  if (cameraHero) {
    const heroId = cameraIds[0];
    if (heroId && hass.states[heroId]) {
      sections.push({
        type: 'grid',
        cards: [
          {
            type: 'picture-entity',
            entity: heroId,
            camera_image: heroId,
            camera_view: 'live',
            fit_mode: 'cover',
            show_name: false,
            show_state: false,
            grid_options: { columns: 'full', rows: 4 },
          } as LovelaceCardConfig,
        ],
      });
    }
  }

  const heroExclude = cameraHero ? cameraIds[0] : undefined;
  const companionsEnabled = sanitizeCompanionList(dashboardConfig.room_camera_companions);
  const cameraCards: LovelaceCardConfig[] = [];

  for (const cameraId of cameraIds) {
    if (cameraId === heroExclude) continue;
    if (!hass.states[cameraId]) continue;

    const companions = extractCameraCompanions(registry, cameraId, hass, companionsEnabled);
    if (!hasAnyCompanion(companions)) {
      cameraCards.push({
        type: 'custom:oriel-camera-card',
        entity: cameraId,
        name: stripAreaName(cameraId, area, hass),
      });
      continue;
    }

    const glanceEntities: Array<{ entity: string }> = [];
    if (companions.light) glanceEntities.push({ entity: companions.light });
    if (companions.motion) glanceEntities.push({ entity: companions.motion });
    if (companions.siren) glanceEntities.push({ entity: companions.siren });
    if (companions.battery) glanceEntities.push({ entity: companions.battery });
    if (companions.doorbell) glanceEntities.push({ entity: companions.doorbell });

    cameraCards.push({
      type: 'custom:oriel-camera-card',
      entity: cameraId,
      name: stripAreaName(cameraId, area, hass),
      entities: glanceEntities,
    });
  }

  if (cameraCards.length > 0) {
    sections.push({
      type: 'grid',
      cards: [
        { type: 'heading', heading: localize('room.cameras'), heading_style: 'title', icon: 'mdi:cctv' },
        ...cameraCards,
      ],
    });
  }
  return sections;
}

/** Everything a tile maker needs beyond the entity id itself. */
interface TileContext {
  area: AreaRegistryEntry;
  hass: HomeAssistant;
  dashboardConfig: OrielConfig;
  bubbleEnabled: boolean;
}

/** Rewire a tile to its Bubble pop-up when drawers are active. */
function withBubbleWhenEnabled<T extends Record<string, unknown>>(tile: T, entityId: string, enabled: boolean): T {
  return enabled ? withBubbleTapAction(tile, entityId) : tile;
}

/** The standard section heading card used across the room view. */
function roomHeadingCard(
  heading: string,
  icon: string,
  badges?: LovelaceCardConfig[]
): LovelaceCardConfig {
  return badges?.length
    ? { type: 'heading', heading, heading_style: 'title', icon, badges }
    : { type: 'heading', heading, heading_style: 'title', icon };
}

/**
 * Batch open / stop / close for a cover section's heading (upstream 413, 420).
 *
 * The covers *view* has had these on its group headings all along; a room that
 * shows its blinds as plain tiles had no way to move them together, which is
 * the situation those two reports describe.
 *
 * Returned only for two or more covers: acting on a single blind is what the
 * tile already does, so a batch button there is noise.
 */
function coverBatchBadges(entityIds: string[]): LovelaceCardConfig[] {
  if (entityIds.length < 2) return [];
  const action = (service: string, icon: string, text: string): LovelaceCardConfig => ({
    type: 'button',
    icon,
    text,
    tap_action: {
      action: 'perform-action',
      perform_action: service,
      target: { entity_id: entityIds },
    },
  });
  return [
    action('cover.open_cover', 'mdi:arrow-up', localize('covers.open_all')),
    action('cover.stop_cover', 'mdi:stop', localize('covers.stop_all')),
    action('cover.close_cover', 'mdi:arrow-down', localize('covers.close_all')),
  ];
}

/** A grid section of tiles under a heading card. */
function titledTileSection(
  heading: string,
  icon: string,
  tiles: LovelaceCardConfig[],
  badges?: LovelaceCardConfig[]
): LovelaceSectionConfig {
  return { type: 'grid', cards: [roomHeadingCard(heading, icon, badges), ...tiles] };
}

/**
 * Register one entity group's section by key for ordered assembly.
 * Groups with no entities register nothing.
 */
function registerGroupSection(
  sectionsByKey: Map<RoomSectionKey, LovelaceSectionConfig>,
  key: RoomSectionKey,
  entityIds: string[],
  heading: string,
  icon: string,
  makeTile: (entityId: string) => LovelaceCardConfig,
  badges?: LovelaceCardConfig[]
): void {
  if (entityIds.length === 0) return;
  sectionsByKey.set(key, titledTileSection(heading, icon, entityIds.map(makeTile), badges));
}

function lockTile(entityId: string, ctx: TileContext): LovelaceCardConfig {
  return applyStateIcon(
    {
      type: 'tile',
      entity: entityId,
      name: tileName(entityId, ctx.area, ctx.hass, ctx.dashboardConfig),
      features: [{ type: 'lock-commands' }],
      features_position: 'inline',
      vertical: false,
      state_content: 'last_changed',
    },
    ctx.hass,
    entityId
  );
}

function climateTile(entityId: string, ctx: TileContext): LovelaceCardConfig {
  return withBubbleWhenEnabled(
    {
      type: 'tile',
      entity: entityId,
      name: tileName(entityId, ctx.area, ctx.hass, ctx.dashboardConfig),
      features: [{ type: 'climate-hvac-modes' }],
      features_position: 'inline',
      vertical: false,
      state_content: ['hvac_action', 'current_temperature'],
    },
    entityId,
    ctx.bubbleEnabled
  );
}

/** Covers, curtains and window covers share one tile shape. */
function coverTile(entityId: string, ctx: TileContext): LovelaceCardConfig {
  return withBubbleWhenEnabled(
    applyStateIcon(
      {
        type: 'tile',
        entity: entityId,
        name: tileName(entityId, ctx.area, ctx.hass, ctx.dashboardConfig),
        features: [{ type: 'cover-open-close' }],
        vertical: false,
        features_position: 'inline',
        state_content: coverStateContent(ctx.dashboardConfig),
      },
      ctx.hass,
      entityId
    ),
    entityId,
    ctx.bubbleEnabled
  );
}

function mediaTile(entityId: string, ctx: TileContext): LovelaceCardConfig {
  const state = ctx.hass.states[entityId];
  const hasPlayback = state && mediaPlayerSupportsPlayback(state);
  return withBubbleWhenEnabled(
    {
      type: 'tile',
      entity: entityId,
      name: tileName(entityId, ctx.area, ctx.hass, ctx.dashboardConfig),
      vertical: false,
      ...(hasPlayback ? { features: [{ type: 'media-player-playback' }], features_position: 'inline' } : {}),
      state_content: ['media_title', 'media_artist'],
    },
    entityId,
    ctx.bubbleEnabled
  );
}

function sceneTile(entityId: string, ctx: TileContext): LovelaceCardConfig {
  return {
    type: 'tile',
    entity: entityId,
    name: tileName(entityId, ctx.area, ctx.hass, ctx.dashboardConfig),
    vertical: false,
    state_content: 'last_changed',
  };
}

function vacuumTile(entityId: string, ctx: TileContext): LovelaceCardConfig {
  return {
    type: 'tile',
    entity: entityId,
    name: tileName(entityId, ctx.area, ctx.hass, ctx.dashboardConfig),
    features: [{ type: entityId.startsWith('lawn_mower.') ? 'lawn-mower-commands' : 'vacuum-commands' }],
    features_position: 'inline',
    vertical: false,
    state_content: 'last_changed',
  };
}

function fanTile(entityId: string, ctx: TileContext): LovelaceCardConfig {
  const state = ctx.hass.states[entityId];
  const hasSpeed = state && fanSupportsSpeed(state);
  return withBubbleWhenEnabled(
    {
      type: 'tile',
      entity: entityId,
      name: tileName(entityId, ctx.area, ctx.hass, ctx.dashboardConfig),
      ...(hasSpeed ? { features: [{ type: 'fan-speed' }], features_position: 'inline' } : {}),
      vertical: false,
      state_content: 'last_changed',
    },
    entityId,
    ctx.bubbleEnabled
  );
}

function switchTile(entityId: string, ctx: TileContext): LovelaceCardConfig {
  return {
    type: 'tile',
    entity: entityId,
    name: tileName(entityId, ctx.area, ctx.hass, ctx.dashboardConfig),
    vertical: false,
    state_content: 'last_changed',
  };
}

function humidifierTile(entityId: string, ctx: TileContext): LovelaceCardConfig {
  return {
    type: 'tile',
    entity: entityId,
    name: tileName(entityId, ctx.area, ctx.hass, ctx.dashboardConfig),
    features: [{ type: 'humidifier-toggle' }],
    features_position: 'inline',
    vertical: false,
    state_content: ['action', 'current_humidity'],
  };
}

function valveTile(entityId: string, ctx: TileContext): LovelaceCardConfig {
  return {
    type: 'tile',
    entity: entityId,
    name: tileName(entityId, ctx.area, ctx.hass, ctx.dashboardConfig),
    features: [{ type: 'valve-open-close' }],
    features_position: 'inline',
    vertical: false,
    state_content: 'last_changed',
  };
}

function waterHeaterTile(entityId: string, ctx: TileContext): LovelaceCardConfig {
  return {
    type: 'tile',
    entity: entityId,
    name: tileName(entityId, ctx.area, ctx.hass, ctx.dashboardConfig),
    features: [{ type: 'water-heater-operation-modes' }],
    features_position: 'inline',
    vertical: false,
    state_content: ['operation_mode', 'current_temperature'],
  };
}

function sirenTile(entityId: string, ctx: TileContext): LovelaceCardConfig {
  return {
    type: 'tile',
    entity: entityId,
    name: tileName(entityId, ctx.area, ctx.hass, ctx.dashboardConfig),
    features: [{ type: 'toggle' }],
    features_position: 'inline',
    vertical: false,
    state_content: 'last_changed',
  };
}

/**
 * A `button`/`input_button` tile (upstream 535).
 *
 * No feature is attached: the whole tile is the press, which is exactly how a
 * button entity behaves. `state_content` is omitted too — a button has no
 * meaningful state beyond when it was last actioned.
 */
function buttonTile(entityId: string, ctx: TileContext): LovelaceCardConfig {
  return {
    type: 'tile',
    entity: entityId,
    name: tileName(entityId, ctx.area, ctx.hass, ctx.dashboardConfig),
    vertical: false,
  };
}

function automationTile(entityId: string, ctx: TileContext): LovelaceCardConfig {
  return {
    type: 'tile',
    entity: entityId,
    name: tileName(entityId, ctx.area, ctx.hass, ctx.dashboardConfig),
    vertical: false,
    state_content: 'last_changed',
  };
}

function scriptTile(entityId: string, ctx: TileContext): LovelaceCardConfig {
  return {
    type: 'tile',
    entity: entityId,
    name: tileName(entityId, ctx.area, ctx.hass, ctx.dashboardConfig),
    vertical: false,
  };
}

/**
 * The misc group: vacuums and mowers (unless they got their own
 * section), fans, switches, humidifiers, valves, water heaters and
 * sirens, most-recently-changed first.
 */
function buildMiscCards(
  rooms: RoomEntities,
  ctx: TileContext,
  vacuumsHaveOwnSection: boolean,
  switchesHaveOwnSection = false
): LovelaceCardConfig[] {
  const miscCards: LovelaceCardConfig[] = [];
  if (!vacuumsHaveOwnSection) {
    for (const entityId of rooms.vacuum) miscCards.push(vacuumTile(entityId, ctx));
  }
  for (const entityId of rooms.fan) miscCards.push(fanTile(entityId, ctx));
  if (!switchesHaveOwnSection) {
    for (const entityId of rooms.switches) miscCards.push(switchTile(entityId, ctx));
  }
  for (const entityId of rooms.humidifier) miscCards.push(humidifierTile(entityId, ctx));
  for (const entityId of rooms.valve) miscCards.push(valveTile(entityId, ctx));
  for (const entityId of rooms.water_heater) miscCards.push(waterHeaterTile(entityId, ctx));
  for (const entityId of rooms.siren) miscCards.push(sirenTile(entityId, ctx));
  for (const entityId of rooms.buttons) miscCards.push(buttonTile(entityId, ctx));

  miscCards.sort((a, b) => {
    const stateA = ctx.hass.states[a.entity];
    const stateB = ctx.hass.states[b.entity];
    if (!stateA || !stateB) return 0;
    return new Date(stateB.last_changed).getTime() - new Date(stateA.last_changed).getTime();
  });
  return miscCards;
}

/**
 * Pinned-entity section for this area, or null when no pin belongs
 * here. An entity's own area assignment wins over its device's area.
 * Pins go through the same Bubble gate as the co-located pop-ups: an
 * excluded actionable pin must not point at a pop-up that does not
 * exist on this view.
 */
function buildPinsSection(registry: RegistryReader, ctx: TileContext): LovelaceSectionConfig | null {
  const pinnedIds: string[] = ctx.dashboardConfig.room_pin_entities || [];
  const pinsForArea = pinnedIds.filter((entityId) => {
    const entity = registry.getEntity(entityId);
    if (!entity) return false;
    if (entity.area_id) return entity.area_id === ctx.area.area_id;
    if (entity.device_id) {
      const device = registry.getDevice(entity.device_id);
      if (device?.area_id === ctx.area.area_id) return true;
    }
    return false;
  });
  if (pinsForArea.length === 0) return null;

  const tiles = pinsForArea.map((entityId) => {
    const pinStateContent: string[] = [];
    if (ctx.dashboardConfig.room_pins_show_state === true) pinStateContent.push('state');
    if (ctx.dashboardConfig.room_pins_hide_last_changed !== true) pinStateContent.push('last_changed');
    const tile: LovelaceCardConfig = {
      type: 'tile',
      entity: entityId,
      name: tileName(entityId, ctx.area, ctx.hass, ctx.dashboardConfig),
      vertical: false,
      ...(pinStateContent.length > 0 ? { state_content: pinStateContent } : {}),
    };
    return ctx.bubbleEnabled && isBubbleActionable(entityId) && !registry.isEntityExcluded(entityId)
      ? withBubbleTapAction(tile, entityId)
      : tile;
  });

  return titledTileSection(localize('room.room_pins'), 'mdi:pin', tiles);
}

interface ResolvedRoomSectionOrder {
  effectiveOrder: RoomSectionKey[];
  seenKeys: Set<RoomSectionKey>;
}

/**
 * The order group sections render in: the configured keys (per-area
 * `room_section_order` wins over the global one), validated and
 * de-duplicated, then any default keys the user omitted. `pins` only
 * appears when explicitly listed; otherwise the caller places it by
 * the legacy position toggle.
 */
function resolveRoomSectionOrder(dashboardConfig: OrielConfig, areaId: string): ResolvedRoomSectionOrder {
  const perAreaOrder = dashboardConfig.areas_options?.[areaId]?.room_section_order;
  const configuredOrder = Array.isArray(perAreaOrder)
    ? perAreaOrder
    : Array.isArray(dashboardConfig.room_section_order)
      ? dashboardConfig.room_section_order
      : [];

  const seenKeys = new Set<RoomSectionKey>();
  const effectiveOrder: RoomSectionKey[] = [];
  for (const key of [...configuredOrder, ...DEFAULT_ROOM_SECTION_ORDER]) {
    if (VALID_ROOM_SECTION_KEYS.includes(key as RoomSectionKey) && !seenKeys.has(key as RoomSectionKey)) {
      seenKeys.add(key as RoomSectionKey);
      effectiveOrder.push(key as RoomSectionKey);
    }
  }
  return { effectiveOrder, seenKeys };
}

interface RoomModeInputs {
  areaId: string;
  hass: HomeAssistant;
  dashboardConfig: OrielConfig;
  areaOptions: Record<string, unknown>;
}

/**
 * The room-mode tile section, rendered at the very top of the view.
 * The mode entity is the per-area `room_mode_entity` when set, else
 * auto-detected — only when exactly one `input_select.*` in the area
 * has "mode" in its object id. Zero or ambiguous matches mean no
 * tile. A configured sticky entity adds the sticky-lock feature to
 * the same tile.
 */
function buildRoomModeSection(registry: RegistryReader, inputs: RoomModeInputs): LovelaceSectionConfig | null {
  const { areaId, hass, dashboardConfig, areaOptions } = inputs;
  let roomModeEntity = areaOptions.room_mode_entity as string | undefined;

  if (!roomModeEntity) {
    const candidates = registry.getVisibleEntitiesForArea(areaId)
      .map((entity) => entity.entity_id)
      .filter((entityId) => {
        const objectId = entityId.split('.')[1];
        return entityId.startsWith('input_select.') && objectId !== undefined && /mode/i.test(objectId);
      });
    if (candidates.length === 1) roomModeEntity = candidates[0];
  }

  if (!roomModeEntity || !Reflect.get(hass.states as Record<string, unknown>, roomModeEntity)) {
    return null;
  }

  const features: Array<Record<string, unknown>> = [{ type: 'select-options' }];
  const stickyEntity = areaOptions.room_mode_sticky_entity as string | undefined;
  if (stickyEntity && Reflect.get(hass.states as Record<string, unknown>, stickyEntity)) {
    features.push({
      type: 'custom:oriel-sticky-lock-feature',
      sticky_entity: stickyEntity,
    });
  }

  return {
    type: 'grid',
    cards: [
      {
        type: 'tile',
        entity: roomModeEntity,
        name: localize('room.room_mode'),
        icon: dashboardConfig.room_mode_icon || 'mdi:home-account',
        color: 'accent',
        features,
        features_position: 'bottom',
        grid_options: { columns: 'full', rows: 'auto' },
      } as LovelaceCardConfig,
    ],
  };
}

interface ZonePresenceInputs {
  hass: HomeAssistant;
  dashboardConfig: OrielConfig;
  areaOptions: Record<string, unknown>;
  visibleEntities: EntityRegistryEntry[];
}

/**
 * Zone-presence card section for the room, or null. Entities come
 * from the curated per-area `presence_entities` list when set
 * (entries whose entity no longer exists are dropped), else every
 * visible occupancy/motion/presence binary sensor in the area. The
 * card only renders with at least two entities, and either opt-out
 * (`show_zone_presence` per area, `show_zone_presence_in_rooms`
 * globally) suppresses it.
 */
function buildZonePresenceSection(inputs: ZonePresenceInputs): LovelaceSectionConfig | null {
  const { hass, dashboardConfig, areaOptions, visibleEntities } = inputs;
  const showZonePresence =
    areaOptions.show_zone_presence !== false && dashboardConfig.show_zone_presence_in_rooms !== false;
  if (!showZonePresence) return null;

  let zoneEntities: unknown[];
  const curatedPresence = areaOptions.presence_entities;
  if (Array.isArray(curatedPresence) && curatedPresence.length > 0) {
    zoneEntities = curatedPresence.filter((entry) => {
      const entityId = typeof entry === 'string' ? entry : (entry as { entity?: unknown } | null)?.entity;
      return typeof entityId === 'string' && entityId.length > 0 && hass.states[entityId] !== undefined;
    });
  } else {
    const zoneDeviceClasses = new Set(['occupancy', 'motion', 'presence']);
    zoneEntities = visibleEntities
      .map((entity) => entity.entity_id)
      .filter((entityId) => {
        if (!entityId.startsWith('binary_sensor.')) return false;
        const deviceClass = hass.states[entityId]?.attributes?.device_class as string | undefined;
        return deviceClass !== undefined && zoneDeviceClasses.has(deviceClass);
      });
  }

  if (zoneEntities.length < 2) return null;
  return {
    type: 'grid',
    cards: [
      {
        type: 'custom:oriel-zone-presence-card',
        entities: zoneEntities,
      } as LovelaceCardConfig,
    ],
  };
}

/**
 * Sections from custom cards targeted at this area
 * (`target_area` matching), one section per card entry at the bottom
 * of the view. An entry whose card list is empty emits nothing, so
 * its title never stands alone.
 */
function buildAreaCustomCardSections(dashboardConfig: OrielConfig, areaId: string): LovelaceSectionConfig[] {
  const targetedCards = ((dashboardConfig.custom_cards || []) as CustomCard[]).filter(
    (card) => card.target_area === areaId && card.parsed_config
  );
  const sections: LovelaceSectionConfig[] = [];
  for (const card of targetedCards) {
    const innerCards = Array.isArray(card.parsed_config)
      ? (card.parsed_config as LovelaceCardConfig[])
      : [card.parsed_config as LovelaceCardConfig];
    if (innerCards.length === 0) continue;
    const cards: LovelaceCardConfig[] = [];
    if (card.title) {
      cards.push({ type: 'heading', heading: card.title, heading_style: 'title' });
    }
    cards.push(...innerCards);
    sections.push({ type: 'grid', cards });
  }
  return sections;
}

/**
 * Bubble pop-ups co-located with this room's actionable tiles, so
 * the pop-up hashes exist on the view that rewires to them. Null
 * when drawers are off or nothing actionable produced a pop-up.
 */
function buildRoomBubblePopupSection(
  rooms: RoomEntities,
  hass: HomeAssistant,
  bubbleEnabled: boolean
): LovelaceSectionConfig | null {
  if (!bubbleEnabled) return null;
  const actionableIds = [
    ...rooms.lights,
    ...rooms.covers,
    ...rooms.covers_curtain,
    ...rooms.covers_window,
    ...rooms.climate,
    ...rooms.fan,
    ...rooms.media_player,
  ];
  return buildBubblePopupSection(actionableIds, hass);
}

class OrielViewRoom extends HTMLElement {
  static async generate(config: any, hass: HomeAssistant): Promise<LovelaceViewConfig> {
    const area: AreaRegistryEntry = config.area;
    debugLog(`room-generate-${area.area_id}: called at ${performance.now().toFixed(1)}ms after page load`);
    timeStart(`room-generate-${area.area_id}`);
    const dashboardConfig = config.dashboardConfig || {};

    Registry.initialize(hass, dashboardConfig);
    const registry = Registry.reader();
    const groupsOptions: Record<string, any> = config.groups_options || {};

    const visibleEntities = registry.getVisibleEntitiesForArea(area.area_id);
    // Computed per generate: cheap (a scan of the registry platform field) and
    // it cannot go stale against a registry that changed since load.
    const managedClimate = betterThermostatManagedIds(
      hass,
      Object.values(hass.entities ?? {})
    );
    const { rooms: roomEntities, sensors: sensorEntities } = categorizeAreaEntities(
      visibleEntities,
      hass,
      dashboardConfig,
      managedClimate
    );
    applyGroupsOptions(roomEntities, groupsOptions);

    const badges = buildRoomBadges(registry, {
      area,
      hass,
      dashboardConfig,
      groupsOptions,
      sensors: sensorEntities,
    });

    const sections: LovelaceSectionConfig[] = [];
    // Reorderable entity-group sections are collected by key and
    // appended in the configured order after the fixed camera
    // sections. Pins join that order only when explicitly listed.
    const groupSections = new Map<RoomSectionKey, LovelaceSectionConfig>();

    const areaOptions: Record<string, unknown> =
      (dashboardConfig.areas_options?.[area.area_id] as Record<string, unknown>) || {};

    sections.push(
      ...buildCameraSections(registry, {
        area,
        hass,
        dashboardConfig,
        cameraHero: areaOptions.camera_hero === true,
        cameraIds: roomEntities.cameras,
      })
    );

    if (!groupsOptions.lights?.order) {
      roomEntities.lights.sort((a, b) => sortByLastChanged(a, b, hass));
    }

    // Bubble rewiring is decided once per room and applied by the
    // tile makers through the context.
    const bubbleEnabled = dashboardConfig.use_bubble_drawers === true && isBubbleCardInstalled();
    const tileCtx: TileContext = { area, hass, dashboardConfig, bubbleEnabled };

    if (roomEntities.lights.length > 0) {
      const lightsDensity = resolveDensity(dashboardConfig);
      groupSections.set('lights', {
        type: 'grid',
        cards: [
          {
            type: 'custom:oriel-lights-group-card',
            entities: roomEntities.lights,
            group_type: 'all',
            heading_label: localize('room.lighting'),
            heading_icon: 'mdi:lightbulb',
            area,
            // The same key the lights view reads. It used to be ignored here
            // and hardcoded to true, so `light_groups_default_expanded: false`
            // appeared to do nothing in a room (upstream 544).
            default_expanded: dashboardConfig.light_groups_default_expanded !== false,
            nested_groups: dashboardConfig.nested_light_groups === true,
            sort_by: dashboardConfig.lights_sort_by === 'name' ? 'name' : 'last_changed',
            ...(lightsDensity ? { density: lightsDensity } : {}),
            ...(bubbleEnabled ? { bubble_drawers: true } : {}),
          },
        ],
      });
    }

    registerGroupSection(groupSections, 'locks', roomEntities.locks, localize('room.locks'), 'mdi:lock', (entityId) =>
      lockTile(entityId, tileCtx)
    );
    registerGroupSection(
      groupSections,
      'climate',
      roomEntities.climate,
      localize('room.climate'),
      'mdi:thermostat',
      (entityId) => climateTile(entityId, tileCtx)
    );
    registerGroupSection(
      groupSections,
      'covers',
      roomEntities.covers,
      localize('room.covers'),
      'mdi:window-shutter',
      (entityId) => coverTile(entityId, tileCtx),
      coverBatchBadges(roomEntities.covers)
    );
    registerGroupSection(
      groupSections,
      'curtains',
      roomEntities.covers_curtain,
      localize('room.curtains'),
      'mdi:curtains',
      (entityId) => coverTile(entityId, tileCtx),
      coverBatchBadges(roomEntities.covers_curtain)
    );
    registerGroupSection(
      groupSections,
      'windows',
      roomEntities.covers_window,
      localize('room.windows'),
      'mdi:window-open-variant',
      (entityId) => coverTile(entityId, tileCtx),
      coverBatchBadges(roomEntities.covers_window)
    );
    registerGroupSection(
      groupSections,
      'media',
      roomEntities.media_player,
      localize('room.media'),
      'mdi:speaker',
      (entityId) => mediaTile(entityId, tileCtx)
    );
    registerGroupSection(
      groupSections,
      'scenes',
      roomEntities.scenes,
      localize('room.scenes'),
      'mdi:palette',
      (entityId) => sceneTile(entityId, tileCtx)
    );

    // Vacuums and mowers get their own orderable section only when
    // opted in; otherwise they ride in misc.
    const vacuumsHaveOwnSection = dashboardConfig.show_vacuums_section_in_rooms === true;
    if (vacuumsHaveOwnSection) {
      registerGroupSection(
        groupSections,
        'vacuums',
        roomEntities.vacuum,
        localize('room.vacuums'),
        'mdi:robot-vacuum',
        (entityId) => vacuumTile(entityId, tileCtx)
      );
    }

    const switchesHaveOwnSection =
      dashboardConfig.show_switches_in_rooms === true && roomEntities.switches.length > 0;
    if (switchesHaveOwnSection) {
      groupSections.set('switches', {
        type: 'grid',
        cards: [
          {
            type: 'heading',
            heading: localize('room.switches'),
            heading_style: 'title',
            icon: 'mdi:power-socket-de',
          },
          ...roomEntities.switches.map((entityId) => switchTile(entityId, tileCtx)),
        ],
      });
    }

    const miscCards = buildMiscCards(roomEntities, tileCtx, vacuumsHaveOwnSection, switchesHaveOwnSection);
    if (miscCards.length > 0) {
      groupSections.set('misc', {
        type: 'grid',
        cards: [
          { type: 'heading', heading: localize('room.misc'), heading_style: 'title', icon: 'mdi:dots-horizontal' },
          ...miscCards,
        ],
      });
    }

    registerGroupSection(
      groupSections,
      'automations',
      roomEntities.automations,
      localize('room.automations'),
      'mdi:robot',
      (entityId) => automationTile(entityId, tileCtx)
    );
    registerGroupSection(
      groupSections,
      'scripts',
      roomEntities.scripts,
      localize('room.scripts'),
      'mdi:script-text',
      (entityId) => scriptTile(entityId, tileCtx)
    );

    const pinsSection = buildPinsSection(registry, tileCtx);
    if (pinsSection) groupSections.set('pins', pinsSection);

    const { effectiveOrder, seenKeys } = resolveRoomSectionOrder(dashboardConfig, area.area_id);
    for (const key of effectiveOrder) {
      const section = groupSections.get(key);
      if (section) sections.push(section);
    }
    if (!seenKeys.has('pins')) {
      const unplacedPins = groupSections.get('pins');
      if (unplacedPins) {
        if (dashboardConfig.room_pins_position === 'bottom') sections.push(unplacedPins);
        else sections.unshift(unplacedPins);
      }
    }

    const roomModeSection = buildRoomModeSection(registry, {
      areaId: area.area_id,
      hass,
      dashboardConfig,
      areaOptions,
    });
    if (roomModeSection) sections.unshift(roomModeSection);

    const zonePresenceSection = buildZonePresenceSection({
      hass,
      dashboardConfig,
      areaOptions,
      visibleEntities,
    });
    if (zonePresenceSection) sections.push(zonePresenceSection);

    sections.push(...buildAreaCustomCardSections(dashboardConfig, area.area_id));

    const bubblePopups = buildRoomBubblePopupSection(roomEntities, hass, bubbleEnabled);
    if (bubblePopups) sections.push(bubblePopups);

    // Per-area overrides replace the generated layout outright when
    // `append_default` is false, else append to it.
    const overrides = (
      areaOptions as {
        room_view_overrides?: {
          sections?: LovelaceSectionConfig[];
          append_default?: boolean;
        };
      }
    ).room_view_overrides;

    let finalSections: LovelaceSectionConfig[] = sections;
    if (overrides && Array.isArray(overrides.sections) && overrides.sections.length > 0) {
      if (overrides.append_default === false) {
        finalSections = overrides.sections;
      } else {
        finalSections = [...sections, ...overrides.sections];
      }
    }

    debugLog(
      `Room ${area.area_id}: ${visibleEntities.length} visible entities, ${finalSections.length} sections, ${badges.length} badges${overrides ? ' (override)' : ''}`
    );
    // User tap-action overrides land last so they also win over the
    // Bubble rewiring decided above.
    applyTileActions(finalSections, dashboardConfig, area.area_id);

    timeEnd(`room-generate-${area.area_id}`);
    return {
      type: 'sections',
      ...densePlacement(dashboardConfig),
      header: { badges_position: 'bottom' },
      sections: packSections(dashboardConfig, finalSections, `room:${area.area_id}`),
      badges,
    };
  }
}

customElements.define('ll-strategy-view-oriel-room', OrielViewRoom);
