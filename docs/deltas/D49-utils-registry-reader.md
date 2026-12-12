# D49 — The utils take a reader too (audit P2.12, slice 5)

**State:** landed

## What changes

`collectPersons`, `findWeatherEntity`, `getBatteryEntities`,
`getHumidityEntities`, `collectStaleSensors`, `extractCameraCompanions`,
`getAreaNameForEntity`, `areaQualifiedTileName` and `applyAreaContextToSections`
take a `RegistryReader`. `src/utils/` now has no read of the static class; only
`bubble-integration`'s comment mentions it.

The reader gained what they need: `getEntityIdsForDomain`, `getDevice`,
`isExcludedByLabel`, `isHiddenByConfig`, and `isEntityExcluded` matching the static
rule exactly.

## Why

These are the functions the views lean on, so they had to move before the views
could: a view that still calls a helper which reaches for the class is not
migrated, it just looks migrated.

## Cost / what it does not do

The views that call these now capture `Registry.reader()` once, right after
`Registry.initialize` — one line each, and the pointer is already the one their
generate produced. The eleven view strategies dropping their own static *reads* is
the remaining slice; the cards after that.
