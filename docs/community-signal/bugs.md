# Community signal — upstream bug reports since 2026-07-01

What breaks for real users of the upstream strategy
(`TheRealSimon42/simon42-dashboard-strategy`), and whether Oriel's clean-room
rewrite carries the same latent defect. Oriel snapshot checked:
`main@7182530` (v4.31.1, HA floor 2026.12).

## Method and scope

- Pulled every upstream issue created **2026-07-01 → 2026-12-11** (105 issues).
  Note: the brief's suggested query returns 0 results — GitHub search has no
  `state:all`; the corrected query (`type:issue created:>=2026-07-01`) was used.
- In-scope rows: the **47 issues labelled `bug`**, plus **#340** (unlabelled
  breakage report: custom cards with third-party elements render as config
  errors). 48 rows total. Remaining period issues are feature requests and are
  covered by the sibling lanes, not here.
- Read issue **titles and bodies only**. No upstream source code and no PR
  diffs were opened. Several reporters pasted code pointers into their own
  bodies; verdicts below rest on symptoms as reported plus a read of **Oriel's
  own source** (`src/`, `webpack.config.cjs`, workflows) to test exposure.
- Verdict vocabulary: `already in Oriel` = protected / already fixed by design;
  `adopt` = exposed, fix properly; `adopt-lite` = exposed, small/targeted fix;
  `watch` = unclear or low-evidence, revisit; `skip` = not Oriel's to fix.
  The "why" column states **exposed / protected** explicitly.

## Rows

| # | state | title | theme | verdict | why |
|---|-------|-------|-------|---------|-----|
| 590 | open | Wartungsseite: TypeError "(t.model ?? "").toLowerCase is not a function" bei show_maintenance_summary (v1.5.0) | Crash on unexpected type | already in Oriel | **Protected.** Oriel never reads a device `model` anywhere in the maintenance path (zero `model` hits in `MaintenanceSection`/`MaintenanceViewStrategy`/`health.ts`); the upstream crash code path does not exist here. |
| 554 | closed | Kameras: seit HA Core 2026.12.0 nichts mehr anklickbar (camera_live_toggle) | Camera overlay | already in Oriel | **Protected.** Oriel's `CameraCard` is a plain wrapper around HA's native picture cards; only a small corner toggle button intercepts clicks (`stopPropagation` on itself). No full-surface overlay, no `camera_live_toggle` option. Residual risk only if HA 2026.12 player controls land under that corner button. |
| 552 | closed | ChunkLoadError über HA-Marketplace: Chunks fest unter /hacsfiles/ gesucht | Chunk loading / packaging | adopt | **Exposed, identical.** `webpack.config.cjs` hard-codes `publicPath: '/hacsfiles/oriel-dashboard/'`. Marketplace/manual installs under `/local/community/...` 404 every async chunk. Fix: `publicPath: 'auto'`. |
| 550 | closed | Fehler bei Dashboard-Strategy Erstellung (screenshot only) | Load failure, no evidence | watch | Body is screenshots only; symptom class is the registration-timeout/chunk family (#518/#400/#552). Oriel registers synchronously at module load and retries chunk loads, so the timing half is mitigated; the `publicPath` half is covered by #552. |
| 546 | closed | Klima-Ansicht: Kacheln werden bei Statuswechsel nicht live neu gruppiert | Static grouping | adopt | **Exposed, identical architecture.** `ClimateViewStrategy.generate()` buckets `climate.*` tiles once at generation time; HA never re-runs `generate()` on state changes, so tiles stay in the wrong section until reload. Lights/Covers use reactive group cards; climate has no equivalent. Fix shape already proven in-house by `CoversGroupCard`. |
| 541 | closed | Prevent SONOFF TRVZB Thermostat Switch in Areas (no_dboard label ignored) | Hide/exclusion ignored | already in Oriel | **Protected for the labelled case.** Oriel applies the `no_dboard` exclusion once, globally, at Registry snapshot time (step 1 of 4); area shortcut switches are built only from visible entities, so a labelled TRVZB switch cannot appear or be toggled from the area card. Unlabelled thermostat-companion switches still show as area switches by design. |
| 540 | closed | Kachelnamen zeigen Gerät + Entity-Name statt Entity-Einstellungen-Namen (HA 2026.11) | Naming (HA 2026.11) | adopt-lite | **Exposed by default, half-mitigated.** `tileName()` + opt-in `use_entity_name` can already emit HA's `{type:'entity'}` name object (the correct 2026.11 behaviour), but the default path still writes a `friendly_name`-derived string via `stripAreaName()`, and group cards/battery view/editor still read `friendly_name` directly. With Oriel's 2026.12 floor, make the entity-name object the default and route remaining readers through one helper. |
| 534 | closed | Nur ein Präsenz-/Occupancy-Badge pro Raum sichtbar (pinned) | First-match grouping | adopt-lite | **Exposed on the auto path.** `buildRoomBadges()` takes `entities[0]` for occupancy (and pm/co2/voc/illuminance/battery/motion/smoke/gas) — only window/door iterate all matches. Manual `additional` badges do work in Oriel (upstream's editor add failed too). Fix: iterate all occupancy matches like window/door. |
| 531 | closed | Unable to move area after adding new area | Editor reorder | already in Oriel | **Protected.** The editor renders **all** areas (configured order first, unlisted included) each `draggable` with drag handlers; a newly created area appears in the list and can be reordered immediately. |
| 530 | open | Zufälliger Sensor im Batch (unremovable numeric sensor on overview) | Default badge pick | already in Oriel | **Protected.** Area-card `sensor_classes` derive only from the area's explicit temperature/humidity fields; room badges pick registry-order first matches deterministically. There is no arbitrary numeric-sensor picker to misfire or strand an unremovable badge. |
| 527 | closed | HACS-Download schlägt fehl: "Got more than 8190 bytes" (.br chunk) | Packaging / HACS download | watch | **Same exposure shape.** Oriel's release uploads every `dist/` file (incl. `.br`/`.gz`) as individual assets, which is exactly the asset class HACS failed to fetch upstream. Upstream closed it stale; likely HACS-side. Re-test a real HACS install of an Oriel release before spending effort. |
| 526 | closed | Werte für Temperatur und Luftfeuchte werden nicht bei allen Räumen angezeigt | Assigned-sensor drop | adopt-lite | **Plausibly exposed.** Room temp/humidity badges come only from the area's assigned sensors, and `assignedSensorIfPresent()` drops them when `isEntityExcluded()` — which includes config/diagnostic `entity_category`. Aqara-style sensors registered as diagnostic therefore vanish from the room badge even though HA assigns them to the area. Fix: exempt explicitly area-assigned sensors from the category exclusion. |
| 518 | closed | Fehler beim zweiten Aufruf: Timeout waiting for strategy element to be registered | Registration timing | already in Oriel | **Protected (timing half).** Entry module imports only the extension hook + logger synchronously and calls `customElements.define()` at eval time — explicitly designed to beat HA's registration timeout; chunk loads retry once per `generate()`. If the main file itself fails to load, see #552. |
| 513 | closed | Update badge wird nicht immer angezeigt | Category exclusion | already in Oriel | **Protected by deliberate exception.** Oriel's update-entity listing keeps category-carrying `update` entities (firmware arrives as config/diagnostic) while still applying label/config/hidden exclusions — the exact population an intermittent badge would miss. |
| 505 | closed | Area-Badges: device_class garage_door wird nicht berücksichtigt | Classification gap | adopt-lite | **Split: protected in summary/security, exposed in badges.** `garage_door` is in `OPENING_CLASSES`/`SECURITY_COVER_CLASSES` and cover-domain openings count in security — but room badges reject `cover.*` entirely and `BINARY_SENSOR_BADGE_CLASSES` lacks `garage_door`, and area alerts scan only `binary_sensor.*`. Fix: admit `garage_door` covers (already-open state) into the badge/alert paths. |
| 500 | closed | Batteriestatus zählt falsch (chip zeigt kritisch, keine kritische Batterie) | Counting | already in Oriel | **Protected by default.** View tiers and summary chip share the single `getBatteryEntities()` source and identical predicates; unreadable batteries default to the healthy tier (`unavailable_batteries_bucket` unset ⇒ not critical), so a phantom-critical count cannot arise by default. Opting into the critical bucket is documented behaviour. |
| 499 | open | ChunkLoadError beim Casten auf Google Nest Hub (cast.home-assistant.io) | Chunk loading / Cast | adopt | **Exposed, identical root cause as #552.** Hard-coded origin-relative `publicPath` resolves chunks against the Cast receiver origin. Same one-line `publicPath: 'auto'` fix; counts once with #552. |
| 498 | closed | Intermittierender Fehler "entities.filter" beim Laden (1000+ entities, mehrere Geräte) | Race on unsynced registry | adopt-lite | **Core protected, edges exposed.** `Registry` guards `hass.entities ?? {}` (and devices/areas/states) at snapshot build, so the main path survives an unsynced registry. But secondary readers dereference unguarded: `entity-filter.ts` (`hass.entities[id]` ×2), person-badge filter, `Object.values(hass.areas)` in name-utils/group cards. On a slow 1000-entity sync these throw the same crash class. Fix: `?? {}` / optional chaining at those sites. |
| 491 | closed | Offenes Fenster wird nicht auf Bereichskarte angezeigt | Area-card alerts | already in Oriel | **Protected as opt-in.** `show_window_alerts_on_areas` feeds `alert_classes` on the native area card from binary window/door/opening/garage_door contacts. Default off — worth a docs pointer, not a code change. |
| 472 | closed | Zusammenfassungs-Symbol im Ruhezustand in dunklen Themes unsichtbar (--disabled-color) | Theme CSS var | adopt-lite | **Exposed, identical.** `SummaryCard` paints the resting state `grey: 'var(--disabled-color)'` (and `PollenCard` uses it too); themes that darken `--disabled-color` render the neutral icon near-black on dark. "All OK" is neutral, not disabled. Fix: fall back to `--state-icon-color`/`--secondary-text-color`. |
| 468 | closed | Thermostate in idle werden als active gezählt | Counting semantics | adopt-lite | **Exposed, identical predicate.** Climate view buckets correctly separate idle, but the summary chip counts `state !== 'off'` — an `idle` thermostat still counts as active. Fix: count only heating/cooling `hvac_action` (or relabel the chip to what it counts). |
| 464 | closed | Radon-Sensoren werden in Raum-Views nicht angezeigt (keine device_class, Einheit Bq/m³) | Classification gap | adopt | **Exposed, identical.** No radon branch exists in `placeSensorInBucket()`, `isBadgeCandidate()`, the colour map, or `AIR_POLLUTANTS`: a `Bq/m³` sensor falls through every check and is dropped from the room view and the editor candidate list — silently, exactly as reported. Fix following the existing `g/m³` precedent: `device_class === 'radon'` **or** unit `Bq/m³`/`pCi/L`, own bucket + colour + editor candidacy. (Adjacent latent case from the same body: `volatile_organic_compounds_parts` without "voc" in the id also falls through.) |
| 461 | closed | Hinzufügen-Knopf für zusätzliche Badges liegt in schmalen Dialogen außerhalb des sichtbaren Bereichs | Editor CSS | adopt-lite | **Exposed, identical CSS and handler.** `.badge-add-section{display:flex}` (no wrap), `.badge-entity-picker{flex:1}` (no `min-width:0`), options labelled `${name} (${entity_id})`, add only via button click with silent `return` on empty lookup. On narrow dialogs the `<select>`'s intrinsic min-width pushes the button off-screen. Fix is the reporter's one-liner: `min-width: 0` on the picker (plus optionally commit on change). |
| 460 | closed | Rollo Zusammenfassung: springt sofort in "geschlossen", erst bei 100% gewünscht | Grouping preference | watch | Oriel's closed group includes the `closing` state immediately (unless `show_partially_open` separates mid-travel covers), so the reported preference is only partially served. This is a grouping-semantics choice (upstream's #549 asks the same); decide with product, don't code against one report. |
| 452 | closed | Ausblenden des "Zuletzt geändert"-Status bei Favoriten wird ignoriert | Option not wired | already in Oriel | **Protected.** `favorites_hide_last_changed` is defined, edited in FavoritesTab, and consumed in `OverviewSection` (line 229: `last_changed` omitted from `state_content` when set) — the exact wiring upstream lacked. |
| 451 | closed | Homematic IP HmIP-STHD fehlt in Bereichen als Sensor (Temp/Humidity) | Assigned-sensor drop | adopt-lite | **Same latent path as #526.** Oriel never auto-detects temp/humidity (deliberate: area-assigned sensors only) and drops assigned sensors carrying a category; HmIP-STHD display sensors are typical diagnostic-category candidates, and its `climate.*` attributes are never consulted. Fix bundled with #526: category exemption for area-assigned sensors. The climate-attribute fallback is optional polish. |
| 447 | closed | Heizungsthermostate werden nicht alle angezeigt (nur mit Switch-Entität) | Discovery condition | already in Oriel | **Protected.** Room climate bucket and climate view include every visible `climate.*` (plus state-only in the view) unconditionally; no switch-sibling condition exists anywhere in the climate paths. |
| 439 | closed | Raffstores werden nicht mit Rollläden angezeigt (Overkiz) | Cover class list | watch | **Mostly protected.** Oriel's cover classes include `blind` (venetian/raffstore) and `shade`, and class-less covers are included by fallback when multiple classes are configured. Residual gap: exotic classes (`damper`, `gate` — present in area shortcuts, absent from the group-card fallback list). Needs the reporter's actual `device_class` to act; none given. |
| 437 | closed | Fenster-Sensoren nicht in Bereich erkannt (Security findet sie) | Discovery inconsistency | already in Oriel | **Protected.** Room badges iterate **all** window contacts from the same visible lists the security view reads; there is no second, narrower filter to disagree with security. |
| 435 | closed | Rollladensteuerung verschwindet beim Fahren (Stoppen unmöglich) | Moving-state grouping | already in Oriel | **Protected by design.** `CoversGroupCard.matchingCovers()` explicitly matches `opening` into the open group and `closing` into the closed group (or partially-open when separated), so a moving cover always renders somewhere controllable — the reactive-card architecture upstream lacked for this view. |
| 429 | closed | "Aufgaben" wird nicht angezeigt wenn nur Eigene Karten für Bereich vorhanden sind | Section coupling | already in Oriel | **Protected.** Todos section emptiness depends only on visible `todo.*` entities; custom cards render through their own section builder (`createCustomCardsSection`) and are not gated on todo presence. (Custom cards explicitly targeted at a section still follow that section's existence, which is the correct coupling.) |
| 428 | closed | Etagen global ausblenden / Anzahl falsch berechnet (38 statt 18 Rollos) | Hidden-area counting | adopt-lite | **Split.** Empty floor headings are suppressed (`floorsWithAreas` filter) — protected half. But entities in display-hidden areas still enter domain-wide summary counts (Registry exclusions are label/config/hidden/category, never area-display hiding), reproducing the inflated count for Magic-Areas-style setups. Fix: decide and implement one semantics — exclude display-hidden areas' entities from summary counts, or document label-based hiding as the mechanism. |
| 412 | closed | Reolink Omvi 3i: zweiter Stream (fluent_2) fehlt in Security-Ansicht | Camera enumeration | already in Oriel | **Protected.** Security cameras and the camera view enumerate **every** visible `camera.*` entity with a state, secondary streams included; there is no primary-stream-only filter. |
| 410 | closed | Sicherheitsrelevante Informationen fehlen wenn Bereich nicht angezeigt werden soll | Hidden-area filtering | already in Oriel | **Protected.** Security groups by device kind from all visible entities; area display hiding only renames tiles (`applyAreaContextToSections`), it never filters the entity set. The by-area omission mode upstream does not exist here. |
| 407 | closed | Jalousien Steuerung verschwindet beim Fahren | Moving-state grouping | already in Oriel | **Protected**, same mechanism as #435 (reactive `CoversGroupCard` keeps moving covers matched and stoppable). |
| 403 | closed | Timmerflotte (IKEA) werden nicht in der Klimazusammenfassung angezeigt | Domain boundary | watch | Oriel's climate summary counts `climate.*` only; a temp/humidity `sensor.*` device is out of that domain by construction (its values surface via area-assigned room badges instead). Semantics decision, not a defect — revisit only if users expect sensors in the thermostat summary. |
| 402 | closed | Homematic Rauchmelder nicht unter Batterieübersicht (stale, waiting-for-feedback) | Battery discovery | watch | Body has no entity details. Oriel's battery scan deliberately includes diagnostic-category entities and both percent sensors and binary `battery` flags, but requires `device_class: battery` (+ `%` unit for sensors; volt batteries excluded by design). If the HmIP entity lacks the class or reports volts, Oriel misses it too. Needs a concrete entity dump. |
| 400 | closed | Home Assistant OS 18.2: Load Timeout waiting for strategy element | Registration timing | already in Oriel | **Protected (timing half)**, same as #518: synchronous registration at module eval + chunk retry. Residual load failures trace to #552. |
| 397 | closed | Schalter wird nicht angezeigt (in Raumkonfiguration wählbar, nie gerendert) | Picker/render inconsistency | watch | Body gives no entity metadata. Oriel renders all visible switches in rooms, so a never-rendered-but-selectable switch implies a visibility/category split between editor lists and render lists — plausible but unverified in Oriel's rewritten editor (its picker and renderer share Registry visible lists). Revisit only with a repro entity. |
| 396 | closed | Default Bereichs Batches funktionieren nicht richtig (Leistung/Licht) | Default badges / first-match | adopt-lite | **Exposed on auto-detection.** Power sensors have no room bucket at all (`placeSensorInBucket` has no power branch) despite `isBadgeCandidate()` accepting them for the editor, and light sensors show first-match only with no median/multi option. Manual `additional` badges are the only path. Fix: add a power bucket (and decide multi-light-sensor semantics). The reported badge↔energy-block coupling does not exist in Oriel (separate builders). |
| 392 | closed | Frosted Glass Theme support | Theming | skip | Feature/theming request, not a defect. Oriel's tiles are native HA cards (theme-inherited); glass effects are the theme's job via card-mod. No Oriel code change justified. |
| 381 | closed | Dashboard Strategy not shown in "Add Dashboard" dialog on HA 2026.7.2 | Picker registration | already in Oriel | **Protected.** Oriel registers in HA's dialog via `window.customStrategies.push({type:'oriel', strategyType:'dashboard', ...})` (the HA 2026.5+ API) in addition to the `ll-strategy-dashboard-oriel` element — the registration upstream v1.3.5 lacked. |
| 378 | closed | Ring Doorbell Live View fehlt bei Kameras | Camera enumeration | watch | Oriel enumerates all visible camera entities with state. Gap vs. climate view: camera views do **not** include state-only entities (no registry entry), while `ClimateViewStrategy` does. If Ring's live entity is state-only at generation time, Oriel drops it the same way. Body lacks entity details; cheap hardening candidate (mirror the climate precedent). |
| 366 | closed | Reihenfolge der Bereichs-Icons pro Raum unterschiedlich | Ordering determinism | already in Oriel | **Protected.** Area shortcut controls render in a fixed canonical list (`SHORTCUT_CONTROLS`: light, fan, switch, covers…) regardless of entity iteration order — the comment in `detectAreaControls()` names this exact requirement. |
| 362 | closed | Neue Editor-Abschnitte lassen Entitäten-Dropdown verschwinden | Editor rendering | watch | Screenshot-only body, no repro steps. Oriel's editor is a rewritten tabbed Lit UI with a native `<select>` picker; conditional section rendering could in principle hide it, but nothing in the read code reproduces the upstream mechanism. Needs a browser repro before action. |
| 341 | closed | no-dboard ohne Einfluss auf Raum-Karte (Schalter wird trotzdem geschaltet) | Hide/exclusion ignored | already in Oriel | **Protected.** The `no_dboard` exclusion is applied once in the Registry snapshot and every downstream surface (room tiles, area shortcut switches, counts) consumes only visible entities — a labelled switch cannot be shown, counted, or toggled from the area card. Same family as #541. |
| 340 | closed | Custom Cards feature doesn't render custom card elements (e.g. flower-card) | Custom card emission | already in Oriel | **Protected.** Custom-card configs are emitted verbatim (after the `parsed_config ?? card ?? config` normalisation) as native sections / through `hui-card` in `LazyCard`, leaving third-party element resolution to HA's own card factory. No resource interception exists to break `custom:` elements. |
| 313 | closed | Energy Card flippt eine Zeile tiefer nach Update / braucht ganze Spalte | Layout estimation | watch | Oriel sizes cards via `section-packing` estimates (`estimateCardGridSize`/`densePlacement`); a mis-estimated energy card could in principle flip rows the same way. No evidence in the body (screenshot only) and the rewritten packing layer differs from upstream's. Needs a visual repro on a live instance. |

## Totals

48 rows: **22 already in Oriel** (protected / fixed by design), **4 adopt**,
**11 adopt-lite**, **10 watch**, **1 skip**.

Adopt: #552 + #499 (one root cause), #546, #464.
Adopt-lite: #540, #534, #526, #505, #498, #472, #468, #461, #451, #428, #396.

## Top 5 themes by frequency

1. **Entity silently invisible or misclassified** — 11 reports (#464 radon,
   #505 garage_door, #526/#451 assigned temp/humidity, #403, #437, #447,
   #439, #396 power, #378, #412). The dominant failure class: strict
   device_class/domain whitelists swallow real-world variants.
2. **Dashboard fails to load** — 7 reports (#590, #552, #550, #518, #499,
   #498, #400). Only two root causes are exposed in Oriel (hard-coded
   chunk `publicPath`; unguarded registry reads on slow syncs).
3. **Counts and first-match grouping wrong** — 6 reports (#534 pinned,
   #500, #468, #428, #396, #366). Mostly protected in Oriel; the exposed
   residue is first-match badge selection and idle-counts-as-active.
4. **Live regrouping while state changes** — 4 reports (#546 climate,
   #435/#407 covers vanishing while moving, #460 threshold preference).
   Oriel's reactive cover card already solves the cover half; climate is
   the exposed half.
5. **Hide/exclusion semantics inconsistent** — 5 reports (#341, #541,
   #452, #410, #428-counts). Oriel's single global Registry exclusion
   protects the label paths; area-display hiding vs. counting is the
   remaining semantic gap.

## Implement first

1. **`publicPath: 'auto'` in `webpack.config.cjs`** (#552 + #499) — one line;
   unblocks HA-Marketplace/manual installs and Cast, which are currently
   broken for everyone not on HACS.
2. **Reactive climate grouping** (#546) — build a `ClimateGroupCard` on the
   `CoversGroupCard` pattern (shared classifier with the summary count);
   fixes stale sections on every thermostat state change.
3. **Sensor-discovery bundle** (#464 radon+Bq/m³, #396 power bucket,
   #505 garage_door badge, #534 all-occupancy badges) — four small branch
   additions following existing bucket patterns; closes the dominant
   "entity silently missing" class.

## Caveats

- Verdicts rest on code-path reading, not live reproduction; screenshot-only
  or details-free reports (#550, #403, #402, #397, #362, #313) are marked
  `watch` for exactly that reason.
- Oriel has no user base yet, so exposure was judged structurally ("does the
  rewritten code contain the same failing mechanism?"), not by field reports.
- Upstream issues closed as `stale` may already be fixed upstream; they are
  included because the question is Oriel exposure, not upstream status.
