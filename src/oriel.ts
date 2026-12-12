// ====================================================================
// ORIEL — Main Entry Point
// ====================================================================
// Minimal entry point for fast custom element registration.
// Cards, views, and heavy dependencies are lazy-loaded in generate().
// This ensures customElements.define() runs before HA's 5s timeout.
// ====================================================================

import type { HomeAssistant } from './types/homeassistant';
import type { OrielConfig, OrielBackgroundConfig, CustomView } from './types/strategy';
import type { LovelaceConfig, LovelaceViewConfig } from './types/lovelace';

// Webpack writes the chunk base into `__webpack_public_path__`; assigning it
// here overrides that default for installs that do not live under
// /hacsfiles/oriel-dashboard/ (a Marketplace install, a hand-placed copy).
// It has to run before the first dynamic import, which is why it sits at the
// top of the entry module.
declare let __webpack_public_path__: string;
{
  const override = (globalThis as { __orielPublicPath?: unknown }).__orielPublicPath;
  if (typeof override === 'string' && override.length > 0) {
    __webpack_public_path__ = override.endsWith('/') ? override : `${override}/`;
  }
}

// Injected at build time by webpack DefinePlugin from package.json#version.
// `as unknown as string` keeps TS happy since the value isn't declared
// in any .d.ts (an alternative is a global.d.ts; this is cheaper).
// Install the plugin extension entry point (v3.5.0). Runs at module
// load, before any HA strategy lifecycle method — so plugins can call
// `window.oriel.registerSection(...)` from their own
// `customElements.define()`-time modules.
import { installExtensionEntryPoint } from './extension/registry';
import { orielWarn } from './utils/log';
installExtensionEntryPoint();

// Usage tracking (v3.5.1) — listen for HA's "hass-more-info" events
// at document level, the standard dispatch that fires when any tile
// or card is tapped. Counts are local-only (localStorage) and feed
// the editor's "suggested layout" banner.
if (typeof document !== 'undefined') {
  document.addEventListener(
    'hass-more-info' as keyof DocumentEventMap,
    (ev: Event) => {
      const detail = (ev as CustomEvent<{ entityId?: string }>).detail;
      if (!detail?.entityId) return;
      void import('./utils/usage-tracker').then(({ trackTap }) =>
        trackTap(detail.entityId),
      );
    },
    { passive: true },
  );
}

declare const __STRATEGY_VERSION__: string;
const STRATEGY_VERSION =
  typeof __STRATEGY_VERSION__ !== 'undefined'
    ? __STRATEGY_VERSION__
    : 'dev';

const DEBUG = new URLSearchParams(window.location.search).has('oriel_debug');
const T0 = performance.now();
const t = (label: string) => {
  if (DEBUG) console.log(`[oriel-timing] ${label}: ${(performance.now() - T0).toFixed(0)}ms`);
};
let generateCallCount = 0;

// Start loading all chunks IMMEDIATELY
const loadModules = (): Promise<unknown[]> => Promise.all([
  import('./cards/SummaryCard'),
  import('./cards/AreaCard'),
  import('./cards/LightsGroupCard'),
  import('./cards/CoversGroupCard'),
  import('./cards/ZonePresenceCard'),
  import('./cards/ClimateGroupCard'),
  import('./cards/LazyCard'),
  import('./cards/SectionMetricsCard'),
  import('./cards/ScreensaverCard'),
  import('./cards/NotificationCard'),
  import('./cards/SparklineCard'),
  import('./cards/RoutinesCard'),
  import('./cards/PollenCard'),
  import('./cards/AirQualityCard'),
  import('./cards/VoiceFabCard'),
  import('./cards/CameraCard'),
  import('./features/StickyLockFeature'),
  import('./features/CostOverlayFeature'),
  import('./views/OverviewViewStrategy'),
  import('./views/LightsViewStrategy'),
  import('./views/CoversViewStrategy'),
  import('./views/SecurityViewStrategy'),
  import('./views/BatteriesViewStrategy'),
  import('./views/ClimateViewStrategy'),
  import('./views/CameraViewStrategy'),
  import('./views/HumidityViewStrategy'),
  import('./views/MaintenanceViewStrategy'),
  import('./views/RoomViewStrategy'),
]);

// A rejected import (transient network blip, HACS update window) must
// not poison the dashboard for the page's lifetime: a cached rejection
// would make every subsequent generate() rethrow it forever. Keep the
// promise replaceable and retry once per generate() until it succeeds.
let modulesPromise = loadModules();

async function ensureModules(): Promise<void> {
  try {
    await modulesPromise;
  } catch (err) {
    orielWarn('[oriel] chunk load failed, retrying once', err);
    modulesPromise = loadModules();
    await modulesPromise;
  }
}

/**
 * Test-only: resolve once every lazy chunk has loaded.
 *
 * The dashboard's chunks start loading at module import time and the
 * completion hook is intentionally fire-and-forget in production. In a
 * test worker that promise can settle *after* the file's last test has
 * finished, which races vitest's teardown and surfaces as
 * `EnvironmentTeardownError: Closing rpc while "onUserConsoleLog" was
 * pending` (observed ~3 in 10 runs). Tests that import this module await
 * this function so nothing is still in flight when the worker closes.
 */
export function __modulesReadyForTesting(): Promise<unknown> {
  return modulesPromise;
}

void modulesPromise.then(
  () => { t('all chunks loaded'); },
  () => { /* surfaced by ensureModules() on the next generate() */ },
);

// Live view references (custom_views ref mode). Fetches another
// dashboard's config via the `lovelace/config` WS command and returns
// the referenced view (matched by path, then by numeric index). The
// per-dashboard promise is cached by the caller so N references to one
// dashboard cost a single round-trip. Wrapped in a timeout so a slow or
// unreachable dashboard can never stall dashboard generation; any
// failure resolves to null and the caller emits a fallback card.
async function resolveReferencedView(
  hass: HomeAssistant,
  cache: Map<string, Promise<{ views?: Array<Record<string, unknown>> } | null>>,
  refDashboard: string,
  refView: string,
): Promise<Record<string, unknown> | null> {
  let pending = cache.get(refDashboard);
  if (!pending) {
    const fetchPromise = hass
      .callWS<{ views?: Array<Record<string, unknown>> }>({
        type: 'lovelace/config',
        url_path: refDashboard || null,
      })
      .catch(() => null);
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000));
    pending = Promise.race([fetchPromise, timeout]);
    cache.set(refDashboard, pending);
  }
  const dashConfig = await pending;
  const views = dashConfig?.views;
  // A strategy-based source dashboard returns { strategy } with no
  // `views` array — nothing to reference; fall through to the fallback.
  if (!Array.isArray(views)) return null;
  const byPath = views.find((v) => v && v.path === refView);
  if (byPath) return byPath;
  const idx = Number(refView);
  if (!Number.isNaN(idx) && views[idx]) return views[idx];
  return null;
}

/**
 * Compose the native HA view `background` value from Oriel's config
 * (simon42#188). Image present → object form (round-trips with HA's own
 * view-background editor); else color/gradient → string form; else
 * undefined (inherit the theme's --lovelace-background).
 */
/**
 * Apply `views_order` to the generated views: named paths first, in the
 * order given, then everything else in generated order. A path that does
 * not exist is ignored rather than fatal — a stale entry must not drop a
 * view (upstream 545).
 */
function orderViews(
  views: LovelaceViewConfig[],
  order: string[] | undefined
): LovelaceViewConfig[] {
  if (!Array.isArray(order) || order.length === 0) return views;
  const byPath = new Map<string, LovelaceViewConfig>();
  for (const view of views) {
    if (typeof view.path === 'string' && !byPath.has(view.path)) byPath.set(view.path, view);
  }
  const out: LovelaceViewConfig[] = [];
  const taken = new Set<LovelaceViewConfig>();
  for (const path of order) {
    const view = byPath.get(path);
    if (!view || taken.has(view)) continue;
    taken.add(view);
    out.push(view);
  }
  for (const view of views) {
    if (!taken.has(view)) out.push(view);
  }
  return out;
}

function composeViewBackground(
  bg?: OrielBackgroundConfig,
): string | Record<string, unknown> | undefined {
  if (!bg) return undefined;
  if (bg.image) {
    const out: Record<string, unknown> = { image: bg.image };
    if (typeof bg.opacity === 'number') out.opacity = bg.opacity;
    if (bg.size) out.size = bg.size;
    if (bg.alignment) out.alignment = bg.alignment;
    if (bg.repeat) out.repeat = bg.repeat;
    if (bg.attachment) out.attachment = bg.attachment;
    return out;
  }
  if (bg.color) return bg.color;
  return undefined;
}

class Oriel extends HTMLElement {
  // Regenerate only when one of these hass registry collections changes.
  // `labels` is declared even though label assignments arrive on entity
  // entries: the strategy reads labels through `hass.entities`, but HA
  // treats the label registry as its own dependency, and a future read of
  // `hass.labels` (or a label-only edit that does not bump `entities`)
  // would otherwise leave a stale dashboard until the next reload.
  static registryDependencies = [
    'entities',
    'devices',
    'areas',
    'floors',
    'labels',
  ] as const;

  /**
   * Let Home Assistant decide when the dashboard is stale, instead of leaving it
   * to a heuristic buried in `Registry.initialize()` (audit P2.10).
   *
   * The rule is the same one the Registry already applies — a registry
   * collection changing identity means the generated views no longer match — but
   * stated where HA reads it. Registry keeps its own check as a fallback for the
   * paths that do not go through this hook (per-view strategies, tests).
   */
  static shouldRegenerate(
    _config: OrielConfig,
    oldHass: HomeAssistant | undefined,
    newHass: HomeAssistant
  ): boolean {
    if (!oldHass) return true;
    return (
      oldHass.entities !== newHass.entities ||
      oldHass.devices !== newHass.devices ||
      oldHass.areas !== newHass.areas ||
      oldHass.floors !== newHass.floors
    );
  }

  static async generate(rawConfig: OrielConfig, hass: HomeAssistant): Promise<LovelaceConfig> {
    generateCallCount++;
    t(`generate() called (#${generateCallCount})`);

    await ensureModules();
    // Registers `ll-strategy-section-oriel-overview` and the section-strategy
    // entry HA's "Automatic section" dialog reads (audit P2.9).
    await import('./strategies/overview-section-strategy');
    t('modules ready');

    // Namespace usage-tracker storage by HA user id (review §S-6).
    // On a shared device, each user gets their own usage profile.
    const userId = (hass as unknown as { user?: { id?: string } })?.user?.id;
    void import('./utils/usage-tracker').then(({ setActiveUser }) =>
      setActiveUser(userId),
    );

    const { Registry } = await import('./Registry');
    const { getVisibleAreasFromHass, roomViewPath } = await import('./utils/name-utils');
    const { localize } = await import('./utils/localize');
    const { getDensityPresetSpec } = await import('./utils/density-presets');
    const { resolveUserConfig } = await import('./utils/user-overrides');

    // v3.0: resolve per-user / per-role overrides on top of the base
    // config. When `users` / `users_by_role` are unset, this is a
    // no-op and `config` is identical to `rawConfig`. See
    // src/utils/user-overrides.ts for the merge rules.
    const resolved = resolveUserConfig(rawConfig, hass);
    if (resolved !== rawConfig) {
      t('user-overrides applied');
    }

    // F3: accept `card`/`config` as render-time aliases for `parsed_config`
    // on every custom-* entry (cards/views/badges/sections), and warn on
    // entries that resolve to nothing. parsed_config still wins — additive,
    // back-compat safe. Object-only (no js-yaml in core). Runs after
    // user-override resolution so aliases inside overrides are normalized too.
    const { normalizeCustomEntries } = await import('./utils/normalize-custom');
    const config = normalizeCustomEntries(resolved);

    // Swipe-nav (v3.5.4) — install once when the config opts in. The
    // listener is module-level + idempotent, so re-running generate
    // doesn't re-add it.
    if (config.swipe_nav === true) {
      void import('./utils/swipe-nav').then(({ installSwipeNav }) => installSwipeNav());
    } else {
      // Turning the toggle off must take effect on the next generate,
      // not the next page reload.
      void import('./utils/swipe-nav').then(({ uninstallSwipeNav }) => uninstallSwipeNav());
    }
    // Idle-nav (v4.2.0) — installs / re-arms / uninstalls based on
    // the configured minutes. Module-level + idempotent (handles
    // re-arm with new interval on config change).
    if (typeof config.idle_return_to_home_after_minutes === 'number') {
      void import('./utils/idle-nav').then(({ installIdleNav }) =>
        installIdleNav(config.idle_return_to_home_after_minutes as number),
      );
    }
    t('imports done');

    // F7: bubble-card can still be loading when this runs. If the dashboard
    // asked for drawers, wait for the element and reload once so the generated
    // view matches a plugin that is actually there. No request, no watch.
    if (config.use_bubble_drawers === true && config.bubble_reload_on_late_load === true) {
      void import('./utils/bubble-integration').then(({ installLateBubbleWatch }) => {
        installLateBubbleWatch();
      });
    }

    const getStrategy = (tag: string): any => customElements.get(tag);

    Registry.initialize(hass, config);
    t('registry initialized');

    const allVisibleAreas = getVisibleAreasFromHass(hass, config.areas_display, config.use_default_area_sort);

    // Per-room conditional visibility: filter the area list used to build
    // room views / nav tabs. OverviewViewStrategy applies the SAME checker
    // to its area cards (#370 cascade) — a rule-hidden room must not leave
    // a dead-link entry point on the overview.
    //
    // Visibility rules support the legacy { entity, state } shape PLUS
    // the composable v2.3.4 shape (role / time_after / time_before /
    // mode_entity / mode_is / any / all). See src/utils/visibility.ts.
    const { getRoomVisibilityChecker } = await import('./utils/visibility');
    const roomVisible = getRoomVisibilityChecker(config, hass);
    const visibleAreas = allVisibleAreas.filter((area) => roomVisible(area.area_id));

    const showSummaryViews = config.show_summary_views === true;
    const showRoomViews = config.show_room_views === true;
    // Each summary VIEW can outlive its tile (upstream 391, 417): `show_x_view:
    // true` keeps the page when the tile is off. The reverse is not honoured —
    // a tile whose view is missing would navigate nowhere.
    const showLightsTile = config.show_light_summary !== false;
    const showCoversTile = config.show_covers_summary !== false;
    const showSecurityTile = config.show_security_summary !== false;
    const showLights = (config.show_light_view ?? showLightsTile) || showLightsTile;
    const showCovers = (config.show_covers_view ?? showCoversTile) || showCoversTile;
    const showSecurity = (config.show_security_view ?? showSecurityTile) || showSecurityTile;
    const showBatterySummaryTile = config.show_battery_summary !== false;
    // #320 (upstream simon42): the batteries VIEW is decoupled from the
    // summary tile. Default follows the tile as before; an explicit
    // show_battery_view keeps the view without the tile (or vice versa —
    // the view then survives as a subview so the tile's tap target
    // always exists).
    const showBatteries =
      (config.show_battery_view ?? showBatterySummaryTile) !== false || showBatterySummaryTile;
    const showClimateTile = config.show_climate_summary === true;
    const showClimate = (config.show_climate_view ?? showClimateTile) || showClimateTile;
    const showCamera = config.show_camera_view === true;
    const showHumidity = config.show_humidity_summary === true;
    const showMaintenance = config.show_maintenance_view === true;

    // Pre-resolve ALL views upfront (like HA's Home Panel does)
    const overviewConfig = await getStrategy('ll-strategy-view-oriel-overview').generate(
      { dashboardConfig: config },
      hass
    );
    t('overview resolved');

    // Only resolve utility views for enabled summaries
    const utilityViewDefs = [
      { enabled: showLights, title: localize('views.lights'), path: 'lights', icon: 'mdi:lamps',
        resolve: () => getStrategy('ll-strategy-view-oriel-lights').generate({ config }, hass) },
      { enabled: showCovers, title: localize('views.covers'), path: 'covers', icon: 'mdi:blinds-horizontal',
        resolve: () => getStrategy('ll-strategy-view-oriel-covers').generate(
          { device_classes: ['awning', 'blind', 'curtain', 'shade', 'shutter', 'window'], config }, hass) },
      { enabled: showSecurity, title: localize('views.security'), path: 'security', icon: 'mdi:security',
        resolve: () => getStrategy('ll-strategy-view-oriel-security').generate({ config }, hass) },
      { enabled: showBatteries, title: localize('views.batteries'), path: 'batteries', icon: 'mdi:battery-alert',
        // Tab hidden when the user explicitly disabled the view but the
        // tile still needs it as a navigation target.
        subviewOverride: config.show_battery_view === false ? true : undefined,
        resolve: () => getStrategy('ll-strategy-view-oriel-batteries').generate({ config }, hass) },
      { enabled: showClimate, title: localize('views.climate'), path: 'climate', icon: 'mdi:thermostat',
        resolve: () => getStrategy('ll-strategy-view-oriel-climate').generate({ config }, hass) },
      { enabled: showCamera, title: localize('views.cameras'), path: 'cameras', icon: 'mdi:cctv',
        resolve: () => getStrategy('ll-strategy-view-oriel-camera').generate({ config }, hass) },
      { enabled: showHumidity, title: localize('views.humidity'), path: 'humidity', icon: 'mdi:water-percent',
        resolve: () => getStrategy('ll-strategy-view-oriel-humidity').generate({ config }, hass) },
      { enabled: showMaintenance, title: localize('views.maintenance'), path: 'maintenance', icon: 'mdi:wrench-clock',
        resolve: () => getStrategy('ll-strategy-view-oriel-maintenance').generate({ config }, hass) },
    ];

    const enabledDefs = utilityViewDefs.filter((d) => d.enabled);
    const utilityConfigs = await Promise.all(enabledDefs.map((d) => d.resolve()));
    t('utility views resolved');

    const roomStrategy = getStrategy('ll-strategy-view-oriel-room');
    const roomConfigs = await Promise.all(
      visibleAreas.map((area) => {
        const areaOptions = config.areas_options?.[area.area_id];
        return roomStrategy.generate(
          {
            area,
            groups_options: areaOptions?.groups_options || {},
            dashboardConfig: config,
          },
          hass
        );
      })
    );
    t(`${visibleAreas.length} room views resolved`);

    // Apply density preset to every emitted view. Comfortable
    // (default) is a no-op — only compact/cozy add max_columns +
    // CSS-variable overrides.
    const densitySpec = getDensityPresetSpec(config);
    const densityOverlay = (v: LovelaceViewConfig): LovelaceViewConfig => {
      if (densitySpec.max_columns === undefined && !densitySpec.inline_style) return v;
      const out: LovelaceViewConfig = { ...v };
      if (densitySpec.max_columns !== undefined) {
        (out as { max_columns?: number }).max_columns = densitySpec.max_columns;
      }
      // HA sections-view honors inline `style` on the view config; this
      // sets per-view CSS custom properties without touching the
      // global theme.
      if (densitySpec.inline_style) {
        (out as { style?: string }).style = densitySpec.inline_style;
      }
      return out;
    };

    const views: LovelaceViewConfig[] = [
      densityOverlay({
        title: localize('views.overview'),
        path: 'home',
        icon: 'mdi:home',
        ...overviewConfig,
      }),
      ...enabledDefs.map((def, i) => densityOverlay({
        title: def.title,
        path: def.path,
        icon: def.icon,
        subview: (def as { subviewOverride?: boolean }).subviewOverride ?? !showSummaryViews,
        ...utilityConfigs[i],
      })),
      ...visibleAreas.map((area, i) => densityOverlay({
        title: area.name,
        // roomViewPath keeps area slugs from shadowing utility views —
        // area cards navigate via the same helper.
        path: roomViewPath(area.area_id),
        icon: area.icon || 'mdi:floor-plan',
        subview: !showRoomViews,
        ...roomConfigs[i],
      })),
    ];

    const customViews = config.custom_views || [];
    const usedPaths = new Set<string>(
      views.map((v) => (v as { path?: string }).path).filter((p): p is string => !!p),
    );
    const ensureUniquePath = (path: string): string => {
      if (!usedPaths.has(path)) { usedPaths.add(path); return path; }
      let i = 2;
      while (usedPaths.has(`${path}-${i}`)) i++;
      const unique = `${path}-${i}`;
      usedPaths.add(unique);
      return unique;
    };
    const refCache = new Map<string, Promise<{ views?: Array<Record<string, unknown>> } | null>>();
    // Prefetch every referenced dashboard concurrently: the per-ref 5s
    // timeout otherwise compounds serially (K hung dashboards = K×5s
    // before anything renders).
    for (const cv of customViews) {
      if (cv.title && cv.path && cv.ref_dashboard && cv.ref_view) {
        void resolveReferencedView(hass, refCache, cv.ref_dashboard, cv.ref_view);
      }
    }
    // Custom views are collected with their requested anchor and spliced in
    // afterwards (upstream 377): a view meant to sit beside Room A cannot be
    // pushed while the generated list is still the only thing there.
    const placedCustomViews: Array<{ after?: string; view: LovelaceViewConfig }> = [];
    const place = (cv: CustomView, view: LovelaceViewConfig): void => {
      placedCustomViews.push({ after: cv.after_view, view });
    };

    for (const cv of customViews) {
      if (!cv.title || !cv.path) continue;

      // Reference mode takes precedence when both ref fields are set.
      if (cv.ref_dashboard && cv.ref_view) {
        const referenced = await resolveReferencedView(hass, refCache, cv.ref_dashboard, cv.ref_view);
        if (referenced) {
          // We own the identity fields; strip the source's title and path so
          // they cannot override the user's. The ICON is different: a
          // referenced dashboard usually has a meaningful icon, and copying
          // it is what the user expects when they point Oriel at "my Map
          // view" (upstream 516/579). Precedence is explicit config first,
          // then the source's, then a generic marker.
          const { path: _p, title: _t, ...rest } = referenced;
          void _p; void _t;
          const sourceIcon = typeof (referenced as { icon?: unknown }).icon === 'string'
            ? ((referenced as { icon?: string }).icon as string)
            : undefined;
          place(cv, densityOverlay({
            ...(rest as LovelaceViewConfig),
            title: cv.title,
            path: ensureUniquePath(cv.path),
            icon: cv.icon || sourceIcon || 'mdi:card-text-outline',
          }));
        } else {
          // Graceful fallback — source missing / unreachable / a strategy
          // dashboard. PRINCIPLE 2: degrade visibly, never crash generate().
          place(cv, {
            title: cv.title,
            path: ensureUniquePath(cv.path),
            icon: cv.icon || 'mdi:alert-circle-outline',
            cards: [{
              type: 'markdown',
              content:
                `### ⚠️ ${cv.title}\n\nReferenced view \`${cv.ref_view}\` from dashboard ` +
                `\`${cv.ref_dashboard}\` could not be loaded. Check that the dashboard and view still exist.`,
            }],
          } as LovelaceViewConfig);
        }
        continue;
      }

      if (cv.parsed_config) {
        // densityOverlay applies here too — ref-mode custom views got it
        // while inline YAML views silently rendered at default density.
        place(cv, densityOverlay({
          ...cv.parsed_config,
          title: cv.title,
          path: ensureUniquePath(cv.path),
          icon: cv.icon || 'mdi:card-text-outline',
        }));
      }
    }

    // Splice each custom view after the view it names. A missing anchor falls
    // back to the end, so a stale `after_view` degrades to the old behaviour
    // instead of hiding the view. `cursor` keeps several views aimed at the
    // same anchor in their declared order.
    const cursor = new Map<string, number>();
    for (const { after, view } of placedCustomViews) {
      const anchorIndex = after
        ? views.findIndex((v) => (v as { path?: string }).path === after)
        : -1;
      if (anchorIndex < 0) {
        views.push(view);
        continue;
      }
      const insertAt = Math.max(cursor.get(after as string) ?? anchorIndex, anchorIndex) + 1;
      views.splice(insertAt, 0, view);
      cursor.set(after as string, insertAt);
    }

    // Floorplan view (v3.2.3, gracefully gated v4.3+) — emit a
    // dedicated view containing a `custom:floorplan-card` ONLY when
    // floorplan-card is detected at runtime. Without this gate, users
    // who set `floorplan_view` and later uninstall the HACS plugin
    // would see a dead-tab "Custom element doesn't exist" placeholder.
    // Principle 2: HACS plugins are enhancement, never required.
    if (config.floorplan_view && config.floorplan_view.config) {
      const floorplanInstalled =
        typeof customElements !== 'undefined' &&
        !!customElements.get('floorplan-card');
      if (floorplanInstalled) {
        const fp = config.floorplan_view;
        views.push(densityOverlay({
          title: fp.title ?? 'Floorplan',
          // Same collision guard custom views get — a duplicate path
          // silently shadows whichever view comes later.
          path: ensureUniquePath(fp.path ?? 'floorplan'),
          icon: fp.icon ?? 'mdi:floor-plan',
          type: 'panel',
          cards: [
            {
              type: 'custom:floorplan-card',
              ...fp.config,
            },
          ],
        } as LovelaceViewConfig));
      } else {
        orielWarn(
          '[oriel] floorplan_view is set but floorplan-card HACS plugin ' +
          "isn't installed. View skipped — install pkozul/ha-floorplan " +
          'to make it appear.',
        );
      }
    }

    t(`generate() done — ${views.length} views`);

    // Top-level decluttering-card templates (v3.2.2). HA's lovelace
    // root supports the `decluttering_templates` key directly; we
    // forward it verbatim so users can reference templates by name
    // from custom_cards / custom_views.
    const decluttering = config.decluttering_templates;
    // Principle 2 parity with floorplan_view: warn (never fail) when templates
    // are configured but the decluttering-card HACS plugin isn't installed — a
    // `custom:decluttering-card` referencing them would otherwise be a silent
    // dead card. The templates are still forwarded (harmless if unreferenced).
    if (
      decluttering &&
      Object.keys(decluttering).length > 0 &&
      typeof customElements !== 'undefined' &&
      !customElements.get('decluttering-card')
    ) {
      orielWarn(
        '[oriel] decluttering_templates is set but the decluttering-card HACS ' +
        "plugin isn't installed. Templates are forwarded, but any " +
        'custom:decluttering-card referencing them will not render — install ' +
        'custom-cards/decluttering-card to use them.',
      );
    }
    // Apply the configured HA theme (#74) and background (simon42#188) to
    // every generated view. Theme = colors + the theme's default
    // background; the per-view `background` (object for images, string for
    // color/gradient) overrides that, mirroring HA's native precedence.
    // A view that already carries its own theme/background (custom view
    // YAML, referenced views) keeps it — the global setting is the
    // default, not an override (matches upstream simon42 #374).
    const viewBackground = composeViewBackground(config.background);
    // Header banner (upstream 463) lands before styling so the banner is themed
    // like the rest of the view it sits in.
    const { withHeaderBanner } = await import('./utils/header-banner');
    const banneredViews = withHeaderBanner(views, config, hass);

    const styledViews =
      config.theme || viewBackground !== undefined
        ? banneredViews.map((v) => {
            const out: LovelaceViewConfig & { theme?: string; background?: unknown } = { ...v };
            if (config.theme && !out.theme) out.theme = config.theme;
            if (viewBackground !== undefined && out.background === undefined) {
              out.background = viewBackground;
            }
            return out;
          })
        : banneredViews;

    return {
      title: localize('dashboard.title'),
      views: orderViews(styledViews, config.views_order),
      ...(decluttering && Object.keys(decluttering).length > 0
        ? { decluttering_templates: decluttering }
        : {}),
    } as LovelaceConfig;
  }

  static async getConfigElement(): Promise<HTMLElement> {
    await import('./editor/StrategyEditor');
    await customElements.whenDefined('oriel-editor');
    return document.createElement('oriel-editor');
  }

  /**
   * Surfaces curated "starting points" in HA's New Dashboard wizard
   * (added in HA 2025.5+ as `LovelaceDashboardStrategyGetCreateSuggestions`).
   * Each suggestion becomes a one-click preset; the user picks one and HA
   * seeds the dashboard config with the returned `strategy_config`.
   *
   * Three presets surface today:
   *   - Standard      — sensible defaults for most homes (HA built-ins on)
   *   - Minimal       — just clock + areas, no summaries or extras
   *   - Power-user    — everything on (all sections, all badges)
   *
   * Returning an empty array hides the suggestions UI; HA falls back to
   * the manual YAML editor flow that's always existed.
   */
  static async getCreateSuggestions(): Promise<
    Array<{
      title: string;
      description?: string;
      icon?: string;
      strategy_config: Record<string, unknown>;
    }>
  > {
    return [
      {
        title: 'Standard',
        description: 'Defaults for most homes — overview, summaries, areas, weather, energy.',
        icon: 'mdi:home-outline',
        strategy_config: { type: 'custom:oriel' },
      },
      {
        title: 'Minimal',
        description: 'Just clock + area cards. No summaries, no extra sections.',
        icon: 'mdi:home-minus-outline',
        strategy_config: {
          type: 'custom:oriel',
          show_light_summary: false,
          show_covers_summary: false,
          show_security_summary: false,
          show_battery_summary: false,
          show_weather: false,
          show_energy: false,
        },
      },
      {
        title: 'Power-user',
        description: 'All sections + all header badges enabled. Easy to disable later.',
        icon: 'mdi:home-lightning-bolt',
        strategy_config: {
          type: 'custom:oriel',
          show_climate_summary: true,
          show_plants_section: true,
          show_agenda_section: true,
          show_todos_section: true,
          show_persons_section: true,
          show_vacuums_section: true,
          show_maintenance_section: true,
          show_unavailable_alert_badge: true,
          show_now_playing_badge: true,
          show_sun_badge: true,
          show_updates_badge: true,
        },
      },
    ];
  }
}

// Register the strategy custom element under HA's current naming
// convention (`ll-strategy-<type>-<name>`). HA 2025.5+ uses this
// shape for dashboard strategies; older versions used the looser
// `ll-strategy-<name>` form (pre-2024.10). Oriel only supports the
// 2025.5+ shape — minimum HA version is gated by `hacs.json`.
customElements.define('ll-strategy-dashboard-oriel', Oriel);

// HA 2026.5+: register in the "new dashboard" dialog (Community
// dashboards section) so users can create an Oriel dashboard without
// the YAML detour. getCreateSuggestions() then supplies the persona
// presets. HA keeps the same array reference, so push order vs.
// frontend load order is irrelevant.
declare global {
  interface Window {
    customStrategies?: Array<{
      type: string;
      strategyType: 'dashboard' | 'view' | 'section';
      name?: string;
      description?: string;
      documentationURL?: string;
    }>;
  }
}
window.customStrategies = window.customStrategies || [];
if (!window.customStrategies.some((s) => s.type === 'oriel')) {
  window.customStrategies.push({
    type: 'oriel',
    strategyType: 'dashboard',
    name: 'Oriel Dashboard',
    description:
      'Auto-generated dashboard from your areas, devices, and entities — summaries, room views, per-user layouts, and a full setup wizard.',
    documentationURL: 'https://github.com/TheDave94/oriel-dashboard',
  });
}

console.log(`Oriel Dashboard v${STRATEGY_VERSION} loaded`);
