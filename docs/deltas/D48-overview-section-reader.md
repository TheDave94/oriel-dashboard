# D48 — OverviewSection takes a reader and the config (audit P2.12, slice 4)

**State:** landed

## What changes

`createOverviewSection` takes `registry` on its params, and its three helpers
(`buildFavoriteTile`, `buildRoomModePinCard`, `buildZonePresencePinCard`) take it
too. `src/sections/` no longer has a single read of the static class outside the
context factory that builds the reader.

## Why

The last section builder with static reads. With it gone, every section is a
function of the arguments it is handed: given the same registries, the same config
and the same hass, it produces the same section — which is what makes them
testable without `Registry.initialize` first and what the audit's P2.12 is for.

## Cost / what it does not do

The reader's `isEntityExcluded` had to match the static rule exactly — labelled,
config-hidden, registry-hidden or categorised — or a favourite that should stay
unwired would pick up a dead `#bubble-…` tap. That difference was caught by an
existing test, which is the argument for having it.

The views (eleven files) and four utils still use the static getters; that is the
remaining surface.
