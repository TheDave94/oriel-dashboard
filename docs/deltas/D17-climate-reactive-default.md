# D17 — `climate_reactive_grouping` is on by default

**State:** landed

## What changes

The climate view now emits the reactive `oriel-climate-group-card` unless `climate_reactive_grouping: false` is set. The static activity sections remain available by opting out.

## Why

D16 added the reactive card as an opt-in, which left the default path with a real defect: `generate()` runs at page load and Home Assistant never re-runs it on a state change, so a thermostat that started heating stayed under "Idle" until the page was reloaded.

Correctness out of the box beats preserving a structure that was quietly wrong. The corpus was re-recorded in the same commit — the climate view goes from heading+tiles sections to one card — and every other view's output is unchanged.

## Cost / what it does not do

- **Visible structural change** in the climate view: same entities, same features, same tap behaviour, different container. Users who prefer the old sections set `climate_reactive_grouping: false`.
- **Parity had to be built first.** Flipping the default before D16's follow-up would have silently removed Bubble Card tap rewiring and area-qualified names from climate tiles. Those are now applied inside the card, with tests for both directions (drawers on/off, area context on/off).
- **`climate_group_by_area` still wins** when set: the card cannot express area grouping, so emitting both would duplicate every tile. Mutual exclusion is explicit in the strategy.
- The card is younger than the static path; it has DOM tests for the three ways it could fail (tile moves, tile is reused, emptied bucket loses its heading) but fewer field hours.
