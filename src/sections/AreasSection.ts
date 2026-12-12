// Areas section builder: creates area cards either flat or grouped by floor.

import type { HomeAssistant } from '../types/homeassistant';
import type { LovelaceCardConfig, LovelaceSectionConfig } from '../types/lovelace';
import type { AreaRegistryEntry } from '../types/registries';
import type { FloorsDisplay } from '../types/strategy';
import type { RegistryReader } from '../Registry';
import { localize } from '../utils/localize';
import { getOrderedFloorIds, roomViewPath } from '../utils/name-utils';
import type { OrielConfig } from '../types/strategy';

// Control types that can appear as shortcut features on area cards.
// Order matters: this defines the canonical display order.
const SHORTCUT_CONTROLS = [
  'light',
  'fan',
  'switch',
  'cover-shutter',
  'cover-blind',
  'cover-curtain',
  'cover-shade',
  'cover-awning',
  'cover-garage',
  'cover-gate',
  'cover-door',
  'cover-window',
  'cover-damper',
] as const;

type ShortcutControl = (typeof SHORTCUT_CONTROLS)[number];

// Binary sensor classes indicating active alerts (motion, safety issues, etc.)
// Excludes informational classes like battery level or connectivity.
const ALERT_CLASSES = new Set([
  'motion', 'occupancy', 'sound',
  'moisture',
  'smoke', 'gas', 'heat', 'cold', 'safety', 'tamper', 'vibration',
]);

// Opening sensors gated separately because they are often always-present.
const OPENING_CLASSES = new Set(['window', 'door', 'opening', 'garage_door']);

// Scan entities in an area to find which control types are present.
// Returns controls in canonical order regardless of entity iteration order.
function detectAreaControls(registry: RegistryReader, config: OrielConfig, areaId: string, hass: HomeAssistant): ShortcutControl[] {
  const entities = registry.getVisibleEntitiesForArea(areaId);
  if (entities.length === 0) return [];

  const present = new Set<ShortcutControl>();

  for (const entity of entities) {
    const state = hass.states[entity.entity_id];
    if (!state) continue;

    const domain = entity.entity_id.split('.')[0];
    const deviceClass = state.attributes?.device_class as string | undefined;

    if (domain === 'light') {
      present.add('light');
    } else if (domain === 'fan') {
      present.add('fan');
    } else if (domain === 'switch' && config.show_switches_on_areas) {
      present.add('switch');
    } else if (domain === 'cover' && deviceClass) {
      const controlKey = `cover-${deviceClass}` as ShortcutControl;
      if (SHORTCUT_CONTROLS.includes(controlKey)) {
        present.add(controlKey);
      }
    }
  }

  return SHORTCUT_CONTROLS.filter((control) => present.has(control));
}

// Find which alert-indicating binary sensor classes exist in an area.
// Standard alerts and opening alerts are toggled independently.
function detectAreaAlerts(
  registry: RegistryReader,
  config: OrielConfig,
  areaId: string,
  hass: HomeAssistant,
  includeStandard: boolean,
  includeOpenings: boolean,
): string[] {
  const entities = registry.getVisibleEntitiesForArea(areaId);
  if (entities.length === 0) return [];

  const found = new Set<string>();

  for (const entity of entities) {
    if (!entity.entity_id.startsWith('binary_sensor.')) continue;

    const state = hass.states[entity.entity_id];
    const deviceClass = state?.attributes?.device_class as string | undefined;
    if (!deviceClass) continue;

    if (includeStandard && ALERT_CLASSES.has(deviceClass)) {
      found.add(deviceClass);
    } else if (includeOpenings && OPENING_CLASSES.has(deviceClass)) {
      found.add(deviceClass);
    }
  }

  // Maintain canonical ordering: standard alerts first, then openings.
  return [...ALERT_CLASSES, ...OPENING_CLASSES].filter((cls) => found.has(cls));
}

// Default floor icons when the floor registry has no icon set.
// Basement (-1), ground through third floor (0-3), generic fallback otherwise.
function defaultFloorIcon(level: number | null | undefined): string {
  if (level == null) return 'mdi:floor-plan';
  if (level === -1) return 'mdi:home-floor-negative-1';
  if (level >= 0 && level <= 3) return `mdi:home-floor-${level}`;
  return 'mdi:floor-plan';
}

// Build a single area card with pre-filtered controls and sensor classes.
// Pre-filtering avoids the card scanning entities at render time.
function makeAreaCard(registry: RegistryReader, config: OrielConfig, area: AreaRegistryEntry, hass: HomeAssistant): LovelaceCardConfig {
  const controls = detectAreaControls(registry, config, area.area_id, hass);

  const sensorClasses: string[] = [];
  if (area.temperature_entity_id && hass.states[area.temperature_entity_id]) {
    sensorClasses.push('temperature');
  }
  if (area.humidity_entity_id && hass.states[area.humidity_entity_id]) {
    sensorClasses.push('humidity');
  }

  const wantAlerts = config.show_alerts_on_areas === true;
  const wantOpenings = config.show_window_alerts_on_areas === true;
  const alertClasses =
    wantAlerts || wantOpenings
      ? detectAreaAlerts(registry, config, area.area_id, hass, wantAlerts, wantOpenings)
      : undefined;

  // 'picture' only when the area actually has one: HA renders nothing
  // useful for a picture card without a picture, so a configured mode must
  // fall back per-area rather than blank the card.
  const wantPicture = config.area_card_display === 'picture';
  const displayType = wantPicture && area.picture ? 'picture' : 'compact';

  const baseCard: LovelaceCardConfig = {
    type: 'area',
    area: area.area_id,
    display_type: displayType,
    sensor_classes: sensorClasses.length > 0 ? sensorClasses : undefined,
    alert_classes: alertClasses && alertClasses.length > 0 ? alertClasses : undefined,
    features: controls.length > 0 ? [{ type: 'area-controls', controls }] : [],
    features_position: 'inline',
    navigation_path: roomViewPath(area.area_id),
    vertical: false,
    grid_options: { columns: 'full' },
  };

  // Long-press scene menu: when enabled and scenes exist, wrap the card.
  // The wrapper handles tap (navigate) and hold (scene picker) gestures.
  // With the feature off, emit the native card directly.
  if (config.area_hold_shows_scenes === true) {
    const sceneIds = registry.getVisibleEntitiesForArea(area.area_id)
      .map((entity) => entity.entity_id)
      .filter((id) => id.startsWith('scene.'));

    if (sceneIds.length > 0) {
      const wrappedInner: LovelaceCardConfig = {
        ...baseCard,
        tap_action: { action: 'none' },
      };
      delete (wrappedInner as { navigation_path?: string }).navigation_path;

      return {
        type: 'custom:oriel-area-card',
        area_card_config: wrappedInner,
        scenes: sceneIds,
        navigation_path: roomViewPath(area.area_id),
      };
    }
  }

  return baseCard;
}

export function createAreasSection(
  registry: RegistryReader,
  config: OrielConfig,
  visibleAreas: AreaRegistryEntry[],
  groupByFloors: boolean,
  hass: HomeAssistant,
  hideAreasHeading: boolean = false,
  hideAreasOtherHeading: boolean = false,
  floorsDisplay?: FloorsDisplay,
): LovelaceSectionConfig | LovelaceSectionConfig[] | null {
  if (visibleAreas.length === 0) return null;

  // Flat layout: single section with all areas.
  if (!groupByFloors) {
    const cards: LovelaceCardConfig[] = [];
    if (!hideAreasHeading) {
      cards.push({
        type: 'heading',
        heading_style: 'title',
        heading: localize('sections.areas'),
      });
    }
    for (const area of visibleAreas) {
      cards.push(makeAreaCard(registry, config, area, hass));
    }
    return { type: 'grid', cards };
  }

  // Grouped by floor: bucket areas by floor_id.
  const byFloor = new Map<string, AreaRegistryEntry[]>();
  const unfloored: AreaRegistryEntry[] = [];

  for (const area of visibleAreas) {
    if (area.floor_id) {
      const bucket = byFloor.get(area.floor_id) ?? [];
      bucket.push(area);
      byFloor.set(area.floor_id, bucket);
    } else {
      unfloored.push(area);
    }
  }

  const sections: LovelaceSectionConfig[] = [];
  const orderedFloorIds = getOrderedFloorIds(hass, floorsDisplay);
  const floorsWithAreas = orderedFloorIds.filter((id) => byFloor.has(id));

  for (const floorId of floorsWithAreas) {
    const floorAreas = byFloor.get(floorId) ?? [];
    const floorEntry = hass.floors[floorId] as (typeof hass.floors)[string] | undefined;
    const displayName = floorEntry?.name || floorId;
    const displayIcon = floorEntry?.icon || defaultFloorIcon(floorEntry?.level);

    sections.push({
      type: 'grid',
      cards: [
        {
          type: 'heading',
          heading_style: 'title',
          heading: displayName,
          icon: displayIcon,
        },
        ...floorAreas.map((area) => makeAreaCard(registry, config, area, hass)),
      ],
    });
  }

  if (unfloored.length > 0) {
    const cards: LovelaceCardConfig[] = [];
    if (!hideAreasOtherHeading) {
      cards.push({
        type: 'heading',
        heading_style: 'title',
        heading: localize('sections.areas_other'),
        icon: 'mdi:home-outline',
      });
    }
    for (const area of unfloored) {
      cards.push(makeAreaCard(registry, config, area, hass));
    }
    sections.push({ type: 'grid', cards });
  }

  return sections;
}
