# Rewrite decisions — what may change, and what must not drift

## 1. The rule, corrected

The previous wording — "the corpus judges everything" — made the oracle a veto. It is not.
The oracle exists to catch **accidental drift**, not to protect **deliberate choices**.

Two kinds of slice, never mixed:

| Kind | Rule | Evidence in the commit |
|---|---|---|
| **Parity slice** | Output must be byte-identical for equivalent input | corpus unchanged |
| **Delta slice** | Output may change, and the change is named in §4 | corpus re-recorded, delta ID cited, old vs new excerpt in the PR |

A parity slice whose corpus shifts is a bug in that slice. A delta slice that re-records the
corpus *without* citing a delta ID is drift wearing a decision's clothes. That distinction is
the whole mechanism; without it, "question everything" and "match 4.30.0" both become excuses.

Deltas are enumerated in §4 with an ID (`D1`, `D2`, …). Each is a product decision with a
cost, a benefit and a rollback (revert the commit; the previous corpus is still in git).

## 2. What is genuinely on the table

Measured configuration surface today: **151 top-level keys, 51 of them `show_*` booleans**,
plus `hide_*` flags, `*_presentation` enums, per-area overrides and per-domain hidden lists.
A five-area house renders **14 views**.

That size is the real design question. Not "is the code clean" — it is — but "is this the right
product for someone who installs it and expects a dashboard".

## 3. Questions, with a recommendation for each

**Q1 — Should a domain be a view, or a section?**
A 14-view dashboard is a lot of top-level navigation for a small home. HA's sections view now
supports per-section visibility, themes, backgrounds and a sticky footer, so "one Home view
with domain sections" is technically possible where it was not when the layout was chosen.
*Recommendation: keep views.* Deep-linkable URLs and per-view navigation are worth more than
fewer entries in a sidebar, and mobile nav needs the granularity. But merge the two
system-health views (batteries + maintenance) into one — they answer the same question.

**Q2 — Keep 151 flat keys, or group them?**
`show_light_summary` next to `lights_sort_by` next to `light_favorite_entities` is three
different mental models in one namespace.
*Recommendation: group by section* — `sections.lights: { enabled, sort, favorites }` — with
defaults documented in one place. Cost: the editor is rewritten anyway. Benefit: the YAML in
the docs becomes readable, and "which keys apply to lights" stops being a grep.

**Q3 — Keep the custom cards?**
Thirteen cards, 137 KB of source. Native equivalents exist for two of them (area card,
possibly the section-height recorder once HA sizes sections itself).
*Recommendation: retire `oriel-area-card` and `oriel-section-metrics` if the native behaviour
holds; keep summary/sparkline/pollen/air-watch/zone-presence, which encode logic HA cannot
express. That is roughly 15 KB of bundle and one integration surface less.

**Q4 — What does a zero-config install look like?**
Today: everything on, every area becomes a room view.
*Recommendation: an opinionated default* — weather, summaries, areas, no room views until
there is more than one area — and a "make it mine" path from the editor. The current default
is a demo, not a decision.

**Q5 — Is the editor the product?**
4,547 lines, 24 % of code, and it is how nearly every option is reached. If Q2 lands, the
editor becomes mostly generated forms over a grouped schema — smaller and more consistent.
*Recommendation: rebuild it as schema-driven forms + three bespoke controls* (entity picker,
section order, live preview), instead of one hand-written control per option.

**Q6 — Naming.** `oriel-*` element names are fine and stable. No change.

**Q7 — i18n.** Values re-authored; numbers/dates move to `Intl` rather than string
concatenation; keep en/de as the shipped pair.

**Q8 — Extension API.** Keep `window.oriel.registerSection(...)`, but state its stability
contract (versioned, additive-only within a major) so third parties can rely on it.

## 4. Delta ledger

Filled in as deltas are decided. Empty until a slice proposes one; every entry needs a
commit, a reason, and the user-visible consequence.

## 4. Delta ledger

Every deliberate behaviour change gets its own file, so parallel work never edits the same
lines. A parity slice must leave the corpus byte-identical; a delta slice cites one of these
files and re-records the corpus in the same commit.

| ID | What it does | State | Entry |
|---|---|---|---|
| D1 | Every `en`/`de` string re-authored | landed, `3af2288` | [D01-every-en-de-string-re-authored-323-en-37.md](deltas/D01-every-en-de-string-re-authored-323-en-37.md) |
| D2 | Radon sensors | landed | [D02-radon-sensors-device-class-radon-or-a-bq.md](deltas/D02-radon-sensors-device-class-radon-or-a-bq.md) |
| D3 | `areas_options.<area>.groups_options.badges.hidden` no longer feeds the dashboard-wide h | landed | [D03-areas-options-area-groups-options-badge.md](deltas/D03-areas-options-area-groups-options-badge.md) |
| D4 | Covers no longer vanish at the grouping boundaries: opening at 0 % joins the open group, | landed | [D04-covers-no-longer-vanish-at-the-grouping.md](deltas/D04-covers-no-longer-vanish-at-the-grouping.md) |
| D5 | Device-area resolution walks the `via_device_id` chain, so entities on sub-devices | landed | [D05-device-area-resolution-walks-the-via-dev.md](deltas/D05-device-area-resolution-walks-the-via-dev.md) |
| D6 | New opt-in config `cover_closed_threshold` | landed | [D06-new-opt-in-config-cover-closed-threshold.md](deltas/D06-new-opt-in-config-cover-closed-threshold.md) |
| D7 | New opt-in `maintenance_ignored_entities` / `maintenance_ignored_devices`: updates on de | landed | [D07-new-opt-in-maintenance-ignored-entities.md](deltas/D07-new-opt-in-maintenance-ignored-entities.md) |
| D8 | The security summary tile distinguishes "verified" from "cannot verify": with zero unsaf | landed | [D08-the-security-summary-tile-distinguishes.md](deltas/D08-the-security-summary-tile-distinguishes.md) |
| D9 | New opt-in `battery_ignored_entities` / `battery_ignored_devices` remove entities from t | landed | [D09-new-opt-in-battery-ignored-entities-batt.md](deltas/D09-new-opt-in-battery-ignored-entities-batt.md) |
| D10 | New `no_security` entity label: keeps an entity out of the security view and its summary | landed | [D10-new-no-security-entity-label-keeps-an-en.md](deltas/D10-new-no-security-entity-label-keeps-an-en.md) |
| D11 | New opt-in `show_switches_in_rooms`: switches and outlets get their own room section ins | landed (in #259) | [D11-new-opt-in-show-switches-in-rooms-switch.md](deltas/D11-new-opt-in-show-switches-in-rooms-switch.md) |
| D12 | New opt-in `area_card_display: 'picture'` renders overview area cards with the picture a | landed | [D12-new-opt-in-area-card-display-picture-ren.md](deltas/D12-new-opt-in-area-card-display-picture-ren.md) |
| D13 | New opt-in `views_order`: tab order of the generated views, by path | landed | [D13-new-opt-in-views-order-tab-order-of-the.md](deltas/D13-new-opt-in-views-order-tab-order-of-the.md) |
| D14 | New opt-in `climate_group_by_area`: the climate view groups thermostats by area instead of by activity | landed | [D14-new-opt-in-climate-group-by-area.md](deltas/D14-new-opt-in-climate-group-by-area.md) |
| D15 | New opt-in `nested_cover_groups`: a cover group’s members follow their parent in the covers view | landed | [D15-nested-cover-groups.md](deltas/D15-nested-cover-groups.md) |
| D16 | New opt-in `climate_reactive_grouping`: the climate view re-buckets thermostats on state change instead of only at load | landed | [D16-climate-reactive-grouping.md](deltas/D16-climate-reactive-grouping.md) |
| D17 | `climate_reactive_grouping` now defaults to on: the climate view re-buckets on state change, opt out with `false` | landed | [D17-climate-reactive-default.md](deltas/D17-climate-reactive-default.md) |
| D18 | New opt-in `clock_size: small \| medium \| large` for the overview clock | landed | [D18-clock-size.md](deltas/D18-clock-size.md) |
| D19 | A referenced custom view inherits its source view's icon (upstream 516/579) | landed | [D19-reference-view-icon.md](deltas/D19-reference-view-icon.md) |
| D20 | Batch open / stop / close on room cover section headings (upstream 413/420) | landed | [D20-room-cover-batch-buttons.md](deltas/D20-room-cover-batch-buttons.md) |
| D21 | New opt-in `todos_hide_completed`: forward HA's `hide_completed` to the to-do cards (upstream 443) | landed | [D21-todos-hide-completed.md](deltas/D21-todos-hide-completed.md) |
| D22 | `garage_door` and `opening` binary sensors earn room badges (upstream 438/486/506) | landed | [D22-opening-and-garage-door-badges.md](deltas/D22-opening-and-garage-door-badges.md) |
| D23 | `button` / `input_button` entities render in room views and the editor's group picker (upstream 535) | landed | [D23-room-button-entities.md](deltas/D23-room-button-entities.md) |
| D24 | Room light groups honour `light_groups_default_expanded` like the lights view does (upstream 544) | landed | [D24-room-light-groups-expanded.md](deltas/D24-room-light-groups-expanded.md) |
| D25 | Hidden-area counts: entity-level exclusion is the mechanism, documented and pinned by test (upstream 428) | landed | [D25-hidden-areas-and-counts.md](deltas/D25-hidden-areas-and-counts.md) |
| D26 | Idle summary icon uses `--secondary-text-color`, not `--disabled-color` (upstream 472) | landed | [D26-summary-idle-icon-contrast.md](deltas/D26-summary-idle-icon-contrast.md) |
| D27 | New opt-in `switches` summary tile, counting switches that are on (upstream 459) | landed | [D27-switch-summary-tile.md](deltas/D27-switch-summary-tile.md) |
| D28 | `custom_badges` can be aimed at a room with `target_area` (upstream 538) | landed | [D28-room-custom-badges.md](deltas/D28-room-custom-badges.md) |
| D29 | Per-room custom sections: `room_view_overrides.sections` is the mechanism, now tested (upstream 317) | landed | [D29-per-room-custom-sections.md](deltas/D29-per-room-custom-sections.md) |
| D30 | New opt-in `position: top | bottom` on a custom card inside its target section (upstream 514) | landed | [D30-custom-card-position.md](deltas/D30-custom-card-position.md) |
| D31 | New opt-in `show_<kind>_view` so a summary view can outlive its tile (upstream 391/417) | landed | [D31-summary-views-decoupled.md](deltas/D31-summary-views-decoupled.md) |
| D32 | `custom_sections` accepts a native section strategy (upstream 543) | landed | [D32-section-strategies.md](deltas/D32-section-strategies.md) |
| D33 | New opt-in `after_view` places a custom view after a named view (upstream 377) | landed | [D33-custom-view-after-view.md](deltas/D33-custom-view-after-view.md) |
| D34 | A weather sensor row can carry a visibility rule (upstream 394) | landed | [D34-weather-sensor-visibility.md](deltas/D34-weather-sensor-visibility.md) |
| D35 | New opt-in `show_house_mode_card`: the house-mode dropdown tile (upstream 414) | landed | [D35-house-mode-card.md](deltas/D35-house-mode-card.md) |
| D36 | New opt-in `header_banner`: a text bar on every generated view (upstream 463) | landed | [D36-header-banner.md](deltas/D36-header-banner.md) |
| D37 | Editor settings blocks fold, and the folded set is remembered (upstream 354) | landed | [D37-editor-collapsible-sections.md](deltas/D37-editor-collapsible-sections.md) |
| D38 | New opt-in `cover_inverted_entities`: covers whose hardware reads backwards (upstream 17) | landed | [D38-cover-state-inversion.md](deltas/D38-cover-state-inversion.md) |
| D39 | One thermostat per room: Better Thermostat's real TRVs are left out of climate surfaces (upstream 21) | landed | [D39-better-thermostat-dedup.md](deltas/D39-better-thermostat-dedup.md) |
| D40 | New opt-in `bubble_reload_on_late_load`: one automatic reload when bubble-card arrives late (F7) | landed | [D40-bubble-late-load.md](deltas/D40-bubble-late-load.md) |
| D41 | New opt-in `overview_section_strategies`: overview blocks emitted as section strategies (audit P2.9) | landed | [D41-overview-section-strategies.md](deltas/D41-overview-section-strategies.md) |
| D42 | `section_visibility` rules that map 1:1 are emitted as HA-native visibility (audit P1.7) | landed | [D42-native-section-visibility.md](deltas/D42-native-section-visibility.md) |
| D43 | `show_voice_fab` uses the view's native `footer` instead of a grid row (audit P1.6) | landed | [D43-voice-fab-native-footer.md](deltas/D43-voice-fab-native-footer.md) |
| D44 | New opt-in `section_theme` / `section_background`, keyed by section (audit P1.5) | landed | [D44-section-theme-background.md](deltas/D44-section-theme-background.md) |
| D45 | The registry snapshot is one object, swapped atomically (audit P2.12, slice 1) | landed | [D45-registry-snapshot.md](deltas/D45-registry-snapshot.md) |
| D46 | Six section builders take a `RegistryReader` instead of the static Registry (audit P2.12, slice 2) | landed | [D46-registry-threading.md](deltas/D46-registry-threading.md) |
| D47 | `AreasSection` takes a registry reader and the config (audit P2.12, slice 3) | landed | [D47-areas-section-reader.md](deltas/D47-areas-section-reader.md) |
| D48 | `OverviewSection` takes a registry reader and the config (audit P2.12, slice 4) | landed | [D48-overview-section-reader.md](deltas/D48-overview-section-reader.md) |
| D49 | Nine utils take a `RegistryReader`; `src/utils/` has no static reads (audit P2.12, slice 5) | landed | [D49-utils-registry-reader.md](deltas/D49-utils-registry-reader.md) |
| D50 | Views and cards take a registry reader; no static content reads remain (audit P2.12, slice 6) | landed | [D50-views-and-cards-reader.md](deltas/D50-views-and-cards-reader.md) |
| D51 | A generate's snapshot is its own: `initialize` returns it, readers bind to it (audit P2.12) | landed | [D51-per-generate-snapshot.md](deltas/D51-per-generate-snapshot.md) |


## 5. What I will not churn, and why

- **Section/view split as the rendering model.** It matches HA's own layout engine; replacing
  it would be novelty, not improvement.
- **Registry-driven discovery** (areas, devices, entities, labels) over hand-listed entities.
  This is the product's actual value.
- **Pure `generate(): (config, hass) → config`.** Testable, cacheable, and the reason the
  corpus works at all.
- **Tile-first card vocabulary** rather than bespoke rendering per domain.

Questioning everything does not mean changing everything: it means every change has to survive
being written down next to what it replaces.
