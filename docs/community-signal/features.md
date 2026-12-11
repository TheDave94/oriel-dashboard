# Community signal — feature requests (enhancements) since 2026-07-01

Upstream: [TheRealSimon42/simon42-dashboard-strategy](https://github.com/TheRealSimon42/simon42-dashboard-strategy).
Oriel checked against its own source at `main` 7182530 (this lane's branch:
`research/features-community-signal`).

## Method and scope

- Window: issues created **2026-07-01 or later**, `state: all` (open + closed).
  105 upstream issues fall in that window; **53 carry the `enhancement`
  label** and are the rows below, plus 2 untagged feature requests that are
  enhancements in everything but label (#514 custom-card position, #379 area
  picture display type) — **55 rows total**, one per issue.
- GitHub's search endpoint returned `total_count: 0` for this repo during the
  pull (verified live against issues that exist), so the same data was pulled
  via `repos/{repo}/issues?state=all` paginated until the window ended —
  identical fields (number, state, labels, created_at, title, body).
- Only issue **titles and descriptions** were read. No upstream source code
  and no PR diffs were opened; several issue bodies themselves sketch
  implementation ideas, and those were treated as user text, not consulted
  as code. Oriel's own source was read freely for the "already in Oriel"
  checks cited in the `why` column.
- Verdicts: `already in Oriel` / `adopt` / `adopt-lite` / `watch` / `skip`.
  `adopt-lite` = the capability is worth adopting in a reduced or
  config-scoped form (often: the backend exists and only the editor surface,
  per PRINCIPLES §3, or one missing config step, is missing). Every
  `adopt`/`adopt-lite` row names where it would live in Oriel.

## Rows

| # | state | title | theme | verdict | why |
|---|---|---|---|---|---|
| 568 | open | Individuelle Schnellaktionen auf Raumkarten (z. B. Türschlösser und Button-Entitäten) | area cards | adopt | Oriel auto-detects area-card shortcut controls (light/fan/opt-in switch/covers, `AreasSection.detectAreaControls`) but takes no user-picked entity, icon, action or confirm. Lives as `areas_options.<area>.quick_actions` on the existing `oriel-area-card` wrapper (precedent: the scene hold menu in AreasSection). |
| 562 | closed | Eigenes Hintergrundbild für jeden Bereich | area cards | adopt-lite | Only a dashboard-wide `background` exists (stamped on views that have none, oriel.ts); no per-area background. Lives as `areas_options.<area>.background` (or auto-use `area.picture`) stamped on that room view. |
| 553 | closed | Feature Request: Einstellbare Spaltenanzahl (max_columns) für die Übersicht | column layout | adopt-lite | `density` presets cap columns at 4 (`compact`) / 3 (`cozy`) / HA default, dashboard-wide; no free or 5-column setting for the overview. Lives as a `max_columns` key in the density overlay (oriel.ts) + editor. |
| 549 | closed | Vorschlag: Einstellung zum festlegen ab wann Rolladen als geschlossen gezeigt werden sollen? | room group controls | adopt | Closed/open bucketing is state/position-derived in `CoversGroupCard.matchingCovers` with no threshold — a roller parked at 88–92% reads open forever. Lives as a percent key (e.g. `covers_closed_below_pct`) forwarded to the card. |
| 548 | closed | Slovak translation (sk.json) | i18n | adopt-lite | Catalogues are en/de only; adding a language is the documented two-line import (`localize.ts`). Lives as `src/translations/sk.json` + catalogue entry, contingent on the translator's file being reviewed like any contribution. |
| 544 | closed | verschachtelte Lichtgruppen in Raum-Views standardmäßig eingeklappt (nested_light_groups) | room group controls | adopt-lite | The lights view honours `light_groups_default_expanded`, but the room lights card hardcodes `default_expanded: true` (RoomViewStrategy). Lives by passing the config value through in the room section — a one-line-class change. |
| 542 | closed | Schalter & Steckdosen in Raum-Ansichten optional nicht schaltbar (Status An/Aus bleibt sichtbar) | switches & outlets | adopt-lite | Switch tiles in room views are plain toggle tiles filed under misc; `tile_actions` could lock switches but only in every view, not room-only. Lives as a room-only read-only switch tile (no toggle tap) behind a new opt-in, alongside the #376 section. |
| 539 | open | Anzeigenamen in Übersichtsseiten anpassen. | summary grouping & naming | already in Oriel | `show_area_in_summaries` (SummariesTab) qualifies tile names with `Area • Name` in the lights/covers group cards and in battery/security/climate/maintenance views (`applyAreaContextToSections`) — exactly the unreadable-name case reported since HA 2026.10 de-emphasised area prefixes in device names. |
| 538 | open | Custom Badges in Raumansichten | room badges | already in Oriel | Per-area room header badges are editable in the editor (`groups_options.badges`: additional entities, per-badge name visibility, hidden list — StrategyEditor badges group). Arbitrary YAML badge configs per room remain overview-only. |
| 537 | open | PTZ controls in CCTV | camera view | adopt-lite | Camera cards are picture-glance/picture-entity; companion discovery covers light/motion/siren/battery/doorbell, not PTZ presets. PTZ button size is HA's dialog rendering, outside Oriel. Lives as a `preset` companion kind (camera-companions) shown on CameraViewStrategy cards. |
| 536 | closed | Verschachtelte Gruppen Rollos | room group controls | adopt | `CoversGroupCard` has no nesting (the lights card does: `nested_groups` tree building). Lives as `nested_cover_groups` in CoversGroupCard, mirroring the lights behaviour functionally. |
| 535 | closed | Buttons zu Dashboard hinzufügen | room entity coverage | adopt-lite | The `button` domain falls through `categorizeAreaEntities`' switch and never reaches room views (`input_button` likewise unhandled there) — button-only devices (e.g. IR blasters) are invisible. Lives as a button bucket + tile in room misc/opt-in section, beside automations/scripts. |
| 533 | closed | Feature-Request: Baby-Dashboard in Stategy mitaufnehmen | onboarding presets | adopt-lite | No baby-monitor preset exists, though `camera_hero` (whose doc comment cites the baby monitor) plus room overrides make it hand-buildable today. Lives as a persona in `src/onboarding/personas.ts`. |
| 525 | open | Feature Request: CO₂-Werte optional auf Bereichskarten der Übersicht anzeigen | area cards | adopt-lite | Overview area cards emit only `temperature`/`humidity` sensor classes from the area's assigned sensors (AreasSection); room badges already surface CO₂ in the room view. Lives by adding a discovered `carbon_dioxide` sensor class behind an opt-in — HA's area registry carries no co2_entity_id in Oriel's types, so discovery (device_class) is needed. |
| 522 | closed | Label zum Ausblenden einzelner Entitäten aus Security-View und Security-Kachel | scoped exclusions | adopt-lite | Only `no_seclog` exists and it silences just the logbook; `collectGroups` and the security summary count ignore labels, so an interior contact inflates the count. Lives as a `no_security` label honoured in SecurityViewStrategy + SummaryCard's security case (same pattern as `no_seclog`). |
| 520 | closed | Größe der Uhr konfigurierbar machen | overview header | adopt-lite | The clock card is emitted with hardcoded `clock_size: 'small'` (OverviewSection); only on/off is configurable. Lives as a `clock_size` key forwarded to the HA clock card + OverviewTab select. |
| 517 | closed | Saug&Mähroboter Überschrift ausblenden | section headings & auto-hide | already in Oriel | `hidden_section_headings` accepts `vacuums`, and the editor's SectionOrderTab exposes every heading key (`ALL_HEADING_KEYS`). |
| 516 | closed | Referenzierte Dashboards Icon übernehmen | custom content placement | adopt-lite | Referenced-view resolution strips the source view's icon and requires the user's own (oriel.ts ref handling; CustomViewsTab icon field). Lives as falling back to the referenced `icon` when `cv.icon` is empty. |
| 515 | open | Reihenfolge IN den Raumblöcken | editor ordering | adopt-lite | The backend honours `groups_options.<group>.order` (`applyGroupsOptions`), but the AreasTab picker only edits visibility — entity order inside a group is YAML-only, against PRINCIPLES §3. Lives as up/down controls in the per-area entity lists writing that key. |
| 514 | closed | Eigene Karten: Position innerhalb der Ziel-Section (position: top\|bottom für custom_cards) | custom content placement | adopt-lite | The headline case is covered: `overview_top`/`summaries` targets place cards above/inside the overview core. A general `position: top\|bottom` for other target sections does not exist. Lives as `CustomCard.position` applied in `assembleSectionsInOrder`. |
| 512 | open | Klima/Heizungs-Features ausbauen | climate & heating | adopt-lite | The climate view buckets by HVAC activity only (no area/floor axis), tiles carry hvac-modes only (setpoint via more-info), and no heating-plant aggregate exists. Lives as a grouping axis in ClimateViewStrategy + SummariesTab; the plant-overview half stays on watch. |
| 511 | closed | Rollos in Fenster umbenennen | summary grouping & naming | already in Oriel | Window-class covers already get their own `windows` room section and their own covers-view groups with localised headings (RoomViewStrategy, CoversViewStrategy). Only device_class-misclassified covers would still read as shutters. |
| 510 | open | Support kiosk_mode | access & per-user presentation | adopt-lite | `panel_mode: wall` gives screensaver/idle behaviour but cannot hide HA chrome per user; root-level passthrough has precedent (`decluttering_templates` forwarded in generate()). Lives as a forwarded `kiosk_mode` block in the generate() return + editor field, so per-user kiosk hiding works for the tablet user. |
| 504 | open | Eigene Karten und Sortierung auch bei Sicherheit | custom content placement | adopt-lite | SecurityViewStrategy emits fixed sections; only the activity logbook can move (`security_activity_position`). No custom_cards target reaches this view. Lives as `target_section: 'security'` cards inserted top/end in SecurityViewStrategy. |
| 497 | closed | Kalenderauswahl für die Agenda | overview content sections | adopt-lite | `agenda_calendar_entities` works in YAML (AgendaSection) but has no editor picker — the exact gap the reporter hit, and PRINCIPLES §3 says YAML-only is incomplete (`todos_entities` has the same gap). Lives as a calendar multi-select in the editor's section settings. |
| 492 | closed | Einzelne Batterien vom Status ausschließen | scoped exclusions | adopt-lite | Battery filtering is platform/registry-level only (`getBatteryEntities`: mobile-app/notes opt-outs; `no_dboard` removes everywhere, which is the reporter's complaint). Lives as `battery_exclude_entities` in entity-filter + a SummariesTab picker. |
| 470 | open | Nina integration | warning sources | adopt-lite | `notification_triggers` banners show static configured text; entity attributes (where NINA puts warning text) are never read. Lives as an attribute-fed message option in NotificationCard — generic, with NINA staying the user's integration. |
| 467 | closed | Klima-Zusammenfassung gruppieren | climate & heating | adopt-lite | `show_area_in_summaries` prefixes area names on climate tiles, but grouping is by HVAC bucket, not area/floor — indistinguishable devices stay indistinguishable in structure. Lives as a `group_climate_by` axis in ClimateViewStrategy (mirroring covers' floor grouping) + SummariesTab. |
| 466 | closed | Verwirrende Abgrenzung zwischen hide_unavailable_entities und hide_unavailable_in_rooms | unavailable handling | already in Oriel | Oriel has only `hide_unavailable_in_rooms` (unavailable-only, room lists, AreasTab) — the confusing global twin does not exist. Residual difference: `unknown`-state entities still show in rooms. |
| 465 | open | Zentrale Übersicht aller Shelly-Temperatursensoren (Intern Platine) | device diagnostics | watch | Diagnostic-category sensors are excluded from visible lists by design, so board temperatures never surface; a maintenance-view diagnostic section is plausible, but this is a single-vendor, single-install signal (PRINCIPLES §5). Revisit if a second report lands. |
| 459 | open | neue Karte für Steckdosen Zusammenfassung. | switches & outlets | adopt | No switches summary kind exists (`SummaryType` = lights/covers/security/batteries/climate). Lives as a new `switches` SummaryType: SummaryCard counting/tile, a SwitchesViewStrategy, overview tile, SummariesTab toggle. |
| 458 | open | Farbänderung der Schrift ermöglichen | theming | skip | Text colour over a custom background is HA theming's job (`theme:` + `--primary-text-color`); Oriel already stamps a theme on every generated view. A bespoke colour knob would fight the theme model. |
| 457 | closed | Custom Badges umsortierbar machen | editor ordering | adopt-lite | CustomBadgesTab supports add/remove/YAML only; the `array-reorder` up/down util already exists and is used for views/sections. Lives as move buttons in CustomBadgesTab (the CustomCardsTab/WeatherSensorsTab lists lack them too). |
| 444 | closed | Zusammenfassungen: Rollos nicht nach offen und geschlossen gruppieren | summary grouping & naming | adopt-lite | The covers view is fixed open/closed state sections; `group_covers_by_floors` only subdivides inside a state. Lives as a grouping-mode choice (`state\|floor\|area`) in CoversViewStrategy. |
| 443 | closed | To-Do Listen Kachel: Erledigte Einträge ausblenden | overview content sections | adopt-lite | Todo-list cards are emitted bare (`{type: 'todo-list', entity}`); HA's built-in `hide_completed` is never forwarded. Lives as `todos_hide_completed` in TodosSection + editor toggle. |
| 441 | closed | Präsenzsimulation wie Alarmo hinzufügen | security view extras | already in Oriel | `security_extra_entities` pins arbitrary entities into both the security tile's watched set and the security view's extras section — an Alarmo presence-simulation switch can be pinned today; it is just not Alarmo-branded. |
| 427 | closed | Sicherheit-Zusammenfassung übersichtlicher machen | summary grouping & naming | adopt-lite | The security view groups by type × attention/calm (area names only via `show_area_in_summaries`); there is no area-grouped, attention-first variant. Lives as an optional area grouping in SecurityViewStrategy reusing the existing attention/calm partition. |
| 426 | closed | Wartungskarte ausblenden, wenn alles OK? | section headings & auto-hide | already in Oriel | `createMaintenanceSection` returns null when nothing is pending, and empty maintenance-view sections render nothing (`titledSection`). |
| 414 | closed | Übersicht: Haus-Modus-Auswähler (input_select-Dropdown, z. B. Smart Home / Gast / Babysitter) | overview header | adopt-lite | `house_mode_entity` renders a header badge (tap = more-info), not the prominent dropdown tile requested. Lives as a select-options tile in the overview core (OverviewSection) when the entity is set. |
| 413 | closed | Raumansicht: Sammel-Buttons zum Hoch-/Runterfahren aller Rollos im Raum | room group controls | adopt | Room covers render as plain tiles under a heading with no batch action (the covers *summary* card and the lights room card do batch). Lives as up/down heading buttons in the room covers/curtains sections calling open/close on the section's entities. |
| 409 | closed | Licht-Tab um als Licht gekennzeichnete Switch-Entitäten erweitern | switches & outlets | adopt-lite | The lights pool is `light` domain only (`LightsGroupCard` visible()) in both the view and summary counting; labels are only read for exclusions. Lives as including switches carrying a configurable label in the lights pool (LightsGroupCard + SummaryCard lights case). |
| 406 | closed | Area Informationen einheitlich | summary grouping & naming | adopt-lite | The grouping axis today is floor (`group_*_by_floors`); area-qualified *names* exist (#539) but no group-by-area heading level in lights/covers/batteries summaries. Lives as a `group_by_areas` option in the group cards + BatteriesViewStrategy. |
| 404 | open | Belegte Räume optional zuerst anzeigen (occupancy-first Sortierung) | area cards | adopt-lite | Area order is static (`areas_display` order or HA default); occupancy/motion detection already exists for alert badges (AreasSection ALERT_CLASSES). Lives as an `occupancy_first` sort mode in `getVisibleAreas` + AreasTab, applied at generate time only (no live reshuffle under the user's finger). |
| 395 | closed | Filterliste zum Ignorieren von `unavailable` Entitäten auf Maintenance-Page | scoped exclusions | adopt-lite | The maintenance-view unavailable-device listing has no ignore mechanism short of global `no_dboard`. Lives as `maintenance_ignore_entities` filtered in MaintenanceViewStrategy + editor picker (SummariesTab maintenance block). |
| 394 | closed | Zusätzliche Wettersensoren - bedingte Sichtbarkeit ergänzen (`conditional visibility`) | overview content sections | adopt-lite | Weather sensors render as one combined markdown row (`makeSensorRow`) with no per-sensor conditions; favorites/tiles already support HA `visibility`. Lives as `WeatherSensorConfig.visibility` splitting the row in WeatherEnergySection + a WeatherSensorsTab field. |
| 393 | closed | Steckdosen (Outlets) analog zu Lichtern als Zusammenfassung und in der Navbar anzeigen. | switches & outlets | adopt | Same gap as #459: no switches summary tile or view. Lives as the new `switches` SummaryType + view (tile in the overview core, tab icon when summary views are shown) + SummariesTab toggle. |
| 391 | closed | Alle Zusammenfassungsseiten auch ohne Buttons verfügbar machen (wie bei Batterien) | summary page availability | adopt-lite | Only batteries are decoupled (`show_battery_view`); lights/covers/security/climate views are generated only when their tile flag is on (oriel.ts utilityViewDefs). Lives as `show_<kind>_view` keys reusing the batteries subview pattern + SummariesTab toggles. |
| 379 | closed | Feature-Wunsch: Bereichsfoto (display_type: picture) für Area-Karten | area cards | adopt-lite | `display_type: 'compact'` is hardcoded in `makeAreaCard` (AreasSection) although `area.picture` is already in the registry types. Lives as `area_display_type: compact\|picture` (global or per-area) in AreasSection + AreasTab. |
| 377 | closed | Verschieben der Custom Views innerhalb der Räume | custom content placement | adopt-lite | Custom views can be reordered among themselves (up/down exists) but are always appended after all generated views (oriel.ts). Lives as a per-view position/`after_area` honoured during view assembly alongside roomConfigs. |
| 376 | closed | Dedicated Switch/Outlet Section in Room Views | switches & outlets | adopt | Switches are bucketed (`rooms.switches`) then dissolved into misc (`buildMiscCards`); there is no switches RoomSectionKey. Lives as a `switches` room section (RoomSectionKey + RoomViewStrategy + room_section_order editor lists); the summary-tile half is #393/#459. |
| 365 | closed | Umschalten auf 2 Spaltiges Layout | column layout | adopt-lite | Same mechanism as #553: density caps are 4/3/HA-default with no explicit 2-column cap (and LivePreview is structural-only; visual preview is ROADMAP-deferred). Lives as `max_columns: 2` via the proposed key. |
| 364 | closed | Lücken im Layout durch eigene Karten innerhalb der Standard Abschnitte füllen | custom content placement | already in Oriel | Custom cards can target built-in sections (`target_section`, incl. weather/energy slots) with orphan rescue in assembly, and `dense_section_placement` fills masonry gaps. Within-section position is bottom-only — that residual is #514. |
| 363 | closed | Benutzerdefinierte Sichtbarkeit der Views | access & per-user presentation | already in Oriel | Per-user/per-role overrides (`users`/`users_by_role`, PerUserTab) deep-merge config per user — including `areas_display.hidden` and the `show_*` toggles — and `room_visibility`/`section_visibility` gate by entity state. There is no single-view ACL primitive beyond those combinations. |
| 354 | closed | Abschnitte in Settings UI ein-/ausklappen und letzten Zustand merken | editor ordering | adopt-lite | The editor has tab navigation and in-memory area/group collapse in AreasTab, but tab sections are not collapsible and nothing persists across editor sessions (no localStorage in the editor). Lives as collapsible section headers in StrategyEditor with persisted state. |
| 315 | closed | Batterie Seite bitte immer verfügbar machen | summary page availability | already in Oriel | `show_battery_view` is explicitly decoupled from the tile (strategy config; oriel.ts keeps the view as a subview when the tile is off) with a SummariesTab toggle. |

## Totals

55 rows: **already in Oriel 10 · adopt 7 · adopt-lite 36 · watch 1 · skip 1**
(open 14, closed 41). The long adopt-lite tail is mostly *small*: backend
behaviour exists and the missing piece is an editor surface (PRINCIPLES §3),
one config key forwarded to a card Oriel already emits, or one hardcoded
value made configurable.

## Top 5 themes by frequency

Four themes tie at 5 issues each; the fifth is at 4.

1. **switches & outlets** (5) — #376, #393, #459, #542, #409. The `switch`
   domain has no first-class representation anywhere in Oriel: no room
   section (dissolved into misc), no summary tile/view, no labelled-as-light
   inclusion, no read-only mode for wall tablets.
2. **summary grouping & naming** (5) — #406, #427, #444, #511, #539. Users
   keep hitting the same wall from different sides: summary pages identify
   devices by name alone when HA 2026.10 stopped prefixing area names, and
   grouping axes are fixed (state, then floor) with no area level.
3. **custom content placement** (5) — #364, #377, #504, #514, #516. Custom
   cards/views/sections exist and are orderable *among themselves*, but
   placement relative to generated content (inside a section at the top, a
   custom view between two room views, cards in the security view) is the
   recurring friction.
4. **area cards on the overview** (5) — #379, #404, #525, #562, #568. The
   generated area card is compact-only, temp/humidity-only, statically
   ordered, with auto-detected (not user-chosen) shortcut controls.
5. **room group controls** (4) — #413, #536, #544, #549. Group cards exist
   for lights/covers in summary views but room-view groups lack the same
   batch actions, nesting options and position semantics.

Near misses: scoped exclusions (3), editor ordering (3), overview content
sections (3) — small counts, but each is one reusable mechanism serving
several rows (see below).

## Implement first

1. **Switches & outlets first-class** (#376 room section + #393/#459 summary
   tile/view, then #542 read-only tiles and #409 labelled switches) — the
   joint-top theme, a coherent hole in Oriel's domain coverage, and the room
   section alone is a small RoomSectionKey addition reusing the vacuums
   opt-in pattern.
2. **Area-card display upgrades** (#379 `display_type: picture`, #525 CO₂
   sensor class, #562 per-area background) — three tiny config keys in
   AreasSection over data Oriel already carries (`area.picture`, CO₂
   discovery by device_class); the cheapest way to answer a 5-issue theme.
3. **One scoped-exclusion mechanism** (#522 `no_security` label, #492
   battery exclude list, #395 maintenance ignore list) — three independent
   requests that are all "hide this from *that* view only, not everywhere";
   building the label/list pattern once (with editor pickers) closes all
   three and pre-empts the next variant.

Quick wins spotted along the way, if a one-issue slot opens up: #544
(pass the existing collapsed setting into the room lights card), #549
(cover closed-threshold), #443 (forward `hide_completed`), #514's general
`position` (the overview half already exists as `overview_top`).
