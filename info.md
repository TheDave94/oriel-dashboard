# Oriel Dashboard

A Home Assistant dashboard strategy that builds your Lovelace layout for you —
from the areas, devices and entities Home Assistant already knows about — and
then puts every knob in a visual editor, so no YAML hand-editing is needed to
customise it. For people who want the flexibility without maintaining config
files by hand.

Requires **Home Assistant 2026.12 or newer** (the strategy API floor Oriel is
built against).

## Getting it

1. In HACS, add `TheDave94/oriel-dashboard` as a custom repository of type
   **Dashboard**.
2. Install **Oriel Dashboard**.
3. Start a dashboard with:

   ```yaml
   strategy:
     type: custom:oriel
   ```

The [README](README.md) documents the full configuration surface.

## What you get

- **A setup wizard in the editor** that notices which supported HACS plugins
  are installed — Bubble Card, ApexCharts, decluttering-card, floorplan-card,
  and the weather/energy card swaps — and offers each one as an extra option
  only when it is actually present.
- **Every advanced feature in the editor, no YAML required**: per-user
  dashboards, reordering sections by mode, composable visibility rules, and
  the wall-panel mode.
- **Cards and tile features of its own**: summary, zone-presence, lights
  group, covers group, sparkline, notification banner, routines, screensaver
  and voice FAB cards, a pollen card, plus the sticky-lock and cost-overlay
  tile features.
- **Optional HACS plugins, always.** Without them Oriel still works through
  its built-in fallback paths — plainer, but never broken.
- **An extension point for third parties**: plugins can add sections through
  `window.oriel.registerSection(...)`.

## Where Oriel comes from

Oriel grew out of [@TheRealSimon42](https://github.com/TheRealSimon42)'s
dashboard strategy, and the auto-generation approach at its core is his —
credit where it is due. If you prefer the focused, opinionated dashboard,
simon42 is still the right pick; [MIGRATION.md](MIGRATION.md) covers
switching, in either direction.

Since **4.31 the two share no code**. Upstream is CC BY-NC-SA, and that
licence travels with inherited code, so Oriel's MIT licence was not true
until the implementation was written again from scratch. It now is: every
shared file was rewritten, the rendered output is verified byte-identical
against a corpus recorded from the previous release, and the repository
ships the measurement (`tools/cleanroom-overlap.mjs`) rather than a claim.
Requires Home Assistant **2026.12** or newer.

Built by [@TheDave94](https://github.com/TheDave94).
