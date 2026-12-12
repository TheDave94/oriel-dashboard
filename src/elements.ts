// ====================================================================
// Element manifest
// ====================================================================
// The one place that answers "what does this plugin register?".
//
// Registration is deliberately import-time and scattered: HA gives a custom
// element five seconds to define itself, so each module calls
// customElements.define() as it loads rather than routing through a
// registry. The cost of that is that the inventory lives nowhere — before
// this file, answering "which elements do we ship" meant grepping for
// customElements.define and de-duplicating by eye.
//
// This file is a manifest, not a mechanism: nothing imports it to register.
// tests/elements-manifest.test.ts holds it against the source, so adding a
// custom element without listing it here fails the suite.
// ====================================================================

/** `type: custom:<name>` targets for dashboards and views. */
export const STRATEGY_TAGS = [
  'll-strategy-dashboard-oriel',
  'll-strategy-view-oriel-overview',
  'll-strategy-view-oriel-room',
  'll-strategy-view-oriel-lights',
  'll-strategy-view-oriel-covers',
  'll-strategy-view-oriel-security',
  'll-strategy-view-oriel-batteries',
  'll-strategy-view-oriel-climate',
  'll-strategy-view-oriel-camera',
  'll-strategy-view-oriel-humidity',
  'll-strategy-view-oriel-maintenance',
  'll-strategy-section-oriel-overview',
] as const;

/** Cards a user can put on a dashboard with `type: custom:<tag>`. */
export const CARD_TAGS = [
  'oriel-area-card',
  'oriel-summary-card',
  'oriel-lights-group-card',
  'oriel-covers-group-card',
  'oriel-sparkline-card',
  'oriel-pollen-card',
  'oriel-air-quality-card',
  'oriel-zone-presence-card',
  'oriel-notification-card',
  'oriel-routines-card',
  'oriel-screensaver-card',
  'oriel-camera-card',
  'oriel-climate-group-card',
  'oriel-section-metrics',
  'oriel-lazy-card',
  'oriel-voice-fab',
] as const;

/** Tile features (`features: [{ type: 'custom:<tag>' }]`). */
export const FEATURE_TAGS = ['oriel-sticky-lock-feature', 'oriel-cost-overlay-feature'] as const;

/** Loaded by the strategy, never referenced from YAML. */
export const INTERNAL_TAGS = ['oriel-editor', 'oriel-overview-section-strategy-editor'] as const;

/** Every tag this plugin defines. */
export const ORIEL_ELEMENTS = [
  ...STRATEGY_TAGS,
  ...CARD_TAGS,
  ...FEATURE_TAGS,
  ...INTERNAL_TAGS,
] as const;

