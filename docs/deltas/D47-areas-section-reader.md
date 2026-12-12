# D47 — AreasSection takes a reader and the config (audit P2.12, slice 3)

**State:** landed

## What changes

`createAreasSection(registry, config, visibleAreas, …)` — its eight reads of the
static class are gone, including the four that went through `Registry.config`.

The three helpers it delegates to (`detectAreaControls`, `detectAreaAlerts`,
`makeAreaCard`) take both, so nothing inside the file reaches for the class.

## Why this slice needed more than a reader

The reader covers the registries. `AreasSection` also asked the class for the
*dashboard config* (`show_switches_on_areas`, `area_card_display`,
`area_hold_shows_scenes`, the two alert flags) — a second global, and one that made
the section depend on whichever generate most recently ran. Threading the config
is the same fix, applied to the other global.

## Cost / what it does not do

Three tests construct the section directly; they now pass a reader and their own
config, which is also how they should have been written: a builder test should not
depend on ambient state. `OverviewSection` is the last one with static reads, and
it is next.
