# D16 — New opt-in `climate_reactive_grouping`

**State:** landed

## What changes

With `climate_reactive_grouping: true`, the climate view emits one `oriel-climate-group-card` instead of the static activity sections. The card re-buckets thermostats on every `hass` update, so a thermostat that starts heating moves to "Heating" without a reload.

## Why

Upstream 546, and a genuine correctness gap rather than a layout wish: a strategy's `generate()` runs when the dashboard loads and **Home Assistant never re-runs it on a state change**. The view therefore showed the bucket a thermostat was in *at load time*, indefinitely. Lights and covers already avoid this with reactive group cards; climate had none.

## Cost / what it does not do

Off by default: turning it on replaces the view's static sections with a card, which is a visible structural change. The card pools one `hui-tile-card` per entity and re-parents them between headings, so a state change moves an element rather than rebuilding the tree (asserted). It does **not** change `climate_group_by_area` — the two are separate, and nesting both is a later combination.
