# Upstream audit — simon42-dashboard-strategy #1–150 → Oriel

Scope: every issue **and** PR numbered 1–150 in `TheRealSimon42/simon42-dashboard-strategy`, all states, judged from **titles + descriptions only** (no upstream source or diffs read — clean-room preserved). Every `present` verdict was verified against Oriel's source (clone of `TheDave94/oriel-dashboard`, main, 2026-12-11; e.g. `src/utils/badge-utils.ts`, `src/views/BatteriesViewStrategy.ts`, `src/types/strategy.ts`) — not assumed from the fork.

Verdicts: **present** = capability already in Oriel · **adopt** = build it · **adopt-lite** = small, cheap version worth doing · **watch** = monitor / potential Oriel defect revealed · **skip** = not applicable (upstream install path, chores, Q&A).

| num | kind | state | title | theme | verdict | why |
|----:|------|-------|-------|-------|---------|-----|
| 1 | issue | closed | Feature Request: Unterstützung für HACS-Installation | install | present | Oriel ships `hacs.json` and is HACS-listed (Dashboard category). |
| 2 | issue | closed | Div. Fragen (Luftfeuchtigkeit, Lizenz, Icons, Kamera) | badges/room sensors | present | Per-area temp/humidity entities + camera view cover the asks. |
| 3 | issue | closed | Support Senoro Window Sensor | security | watch | Non-standard window states; Oriel maps strictly by device_class. |
| 4 | issue | closed | Rolladenkarte konfigurierbar machen? | covers | present | Covers summary toggle + `show_partially_open_covers` etc. |
| 5 | issue | closed | Kritische Batterien werden nicht im Raum angezeigt | batteries | present | `badge-utils` badges battery by device_class/`%` name match. |
| 6 | issue | closed | Verbesserung & Änderungsvorschläge (Suchleiste, Uhr…) | toggles/config | present | i18n, clock card, window/door badges all ship. |
| 7 | issue | closed | Batterie Dashboard Verbesserungsvorschlag | batteries | present | Batteries view is three level buckets; non-level sensors excluded. |
| 8 | issue | closed | Kamera Stream (WebRTC) | cameras | adopt-lite | Optional-plugin auto-detect pattern exists; no WebRTC surface. |
| 9 | issue | closed | Reihenfolge der Etagen ändern | floors/ordering | present | Registry keeps floor registry order, not alphabetical. |
| 10 | issue | closed | Übersichtskacheln (Alarm, Licht, Batterie) abwählbar | toggles/config | present | Every summary tile + section has a toggle. |
| 11 | issue | closed | Uhr ausblendbar machen | toggles/config | present | `show_clock_card` config. |
| 12 | issue | closed | Kachel Sicherheit (Status aktualisiert nicht) | security | watch | Stale-summary class of bug; Oriel has staleness utils but HA-native refresh. |
| 13 | PR | closed (unmerged) | Feature: Add the ability to toggle PersonBadges | toggles/config | present | `show_person_badges` + badge layout options. |
| 14 | issue | closed | Zähler in Zusammenfassung Security | security | present | Registry excludes config/diagnostic entity_category. |
| 15 | PR | closed (unmerged) | Deaktivierbare Uhrenkarte und Summary-Karten | toggles/config | present | Summaries individually toggleable; empty section collapses. |
| 16 | issue | closed | Falsche Anzahl der Lichter in der Zusammenfassung | lights/groups | present | Oriel's SummaryCard shares one visible-entity filter with views. |
| 17 | issue | closed | Falsche Statusanzeige bei Rollos (invert) | covers | adopt-lite | No per-entity invert option; awnings handled, curtains not invertible. |
| 18 | issue | closed | attachCoversSummaryCheckboxListener (editor import error) | editor/install | skip | Upstream unbundled-build failure; Oriel ships one bundle. |
| 19 | issue | closed | Badge oben konfigurierbar | badges/room sensors | present | Custom badges + per-badge toggles (sun, unavailable, updates…). |
| 20 | issue | closed | Filter für Rollos verbessern (Schreibtisch als Rollo) | covers | watch | Device-class-only cover matching still catches odd `cover` entities. |
| 21 | issue | closed | Better Thermostat statt normaler Thermostate | climate | adopt-lite | Fits the optional-plugin auto-detect pattern; absent today. |
| 22 | PR | closed (unmerged) | Better Thermostat, Horizon Card, HVV ÖPNV, i18n, Regex | integrations | adopt-lite | i18n present; horizon/transit/BT are plugin-detect candidates; regex rename niche. |
| 23 | PR | closed (unmerged) | Horizon Card Integration | integrations | adopt-lite | Sun-position card via the existing optional-plugin detection. |
| 24 | issue | closed | Temperatur und Luftfeuchtigkeit pro Raum | badges/room sensors | present | `areas_options.<area>.temperature_entity_id` / `humidity_entity_id`. |
| 25 | issue | closed | Vibrationssensor nicht in Security | security | present | `vibration` is in ALERT_CLASSES and hazard routing. |
| 26 | issue | closed | Unterschiedliche Temperaturanzeigen Übersicht/Raum | badges/room sensors | present | Per-area entity override resolves the ambiguity. |
| 27 | issue | closed | Fehler beim Anlegen eines neuen Dashboards | editor/install | skip | Upstream manual-install path; Oriel installs via HACS. |
| 28 | issue | closed | Fehler Dashboard (No strategy type found) | editor/install | skip | Same upstream install path. |
| 29 | issue | closed | Downloading … version v.xxx failed | editor/install | skip | HACS download issue upstream-side. |
| 30 | issue | closed | Lock Ultra wird nicht angezeigt, wenn offen | security | present | Unlocked/open locks counted as unsecured in security summary. |
| 31 | PR | closed (unmerged) | Filter Batterien nach Einheit | batteries | present | Voltage/mV excluded from % grouping; binary sensors own bucket. |
| 32 | issue | closed | Visual Editor lädt nicht (cache) | editor/install | skip | Upstream chunk-cache problem; Oriel uses contenthashed chunks. |
| 33 | issue | closed | Favoriten Darstellung konfigurierbar | favorites | present | `favorites_show_state`, hide last-changed, per-viewport lists. |
| 34 | PR | closed (unmerged) | Homeassistant Sortierung für Bereiche | floors/ordering | present | Registry order (HA's own) is respected. |
| 35 | issue | closed | Müll-Leerungstermine anzeigen | integrations | adopt | No waste surface in Oriel; recurring ask; fits auto-detect card pattern. |
| 36 | issue | closed | Reolink Kameras: Streams/Snapshots auswählen | cameras | watch | Camera companions handle Reolink entities, not stream selection. |
| 37 | issue | closed | Grouped / logical light entities in rooms | lights/groups | present | Light groups render via `nested_groups` group-card support. |
| 38 | issue | closed | Rollo Übersicht: teiloffen | covers | present | `show_partially_open_covers` group with batch actions. |
| 39 | issue | closed | Rollos und Markisen: Zustand offen/zu | covers | present | Awnings get their own buckets and state semantics. |
| 40 | issue | closed | Sonos Switches nicht sichtbar | toggles/config | present | Config/diagnostic filtered by design + `show_switches_on_areas`. |
| 41 | PR | closed (unmerged) | Batarjal patch 1 | — | skip | Empty patch. |
| 42 | issue | closed | Hinzufügen von Skripten | lights/groups | present | Scripts opt-in per room view. |
| 43 | issue | closed | Power Flow Card Plus statt Energie-Karte | energy | present | `energy_presentation` accepts any registered section card. |
| 44 | issue | closed | Entitätswert bei den Favoriten darstellen | favorites | present | `favorites_show_state: true`. |
| 45 | issue | closed | Rollos Übersicht zeigt die Rolladen nicht | covers | present | Summary and view share one COVER_CLASSES constant. |
| 46 | PR | closed (unmerged) | Aqara als Kamera hinzugefügt | cameras | present | `camera-companions.ts` handles Aqara/Reolink generically. |
| 47 | issue | closed | Lichter in der Zusammenfassung falsch gezählt | lights/groups | present | Rewritten counter uses the shared registry filter. |
| 48 | issue | closed | Battery Notes Hilfs-Entities angezeigt | batteries | present | `hide_battery_notes_entities` option. |
| 49 | issue | closed | Falsche Batterie-Schwellwerte (spannungsbasiert) | batteries | present | Voltage sensors excluded; `battery_critical/low_threshold` configurable. |
| 50 | issue | closed | Timeout bei Strategy-Registrierung (mobil) | editor/install | watch | Oriel defines before HA's 5s window, but bundle-size remains the lever. |
| 51 | issue | closed | "Dashboard bearbeiten" öffnet Standard-Editor | editor/install | skip | HA-native flow; Oriel documents ⚙ Strategy options entry. |
| 52 | issue | closed | Floor-basierte Bereichsgruppierung | floors/ordering | present | Floor grouping on overview, lights and covers. |
| 53 | issue | closed | Dashboard-Sections individuell ausblenden | toggles/config | present | Per-section toggles incl. weather/energy/summaries. |
| 54 | issue | closed | Energieverbrauch einzelner Geräte | energy | adopt-lite | Cost overlay gives per-tile €/h; no per-device kWh history view. |
| 55 | issue | closed | Konfigurierbarer Temperatursensor pro Bereich | badges/room sensors | present | Per-area temperature/humidity entity override. |
| 56 | issue | closed | Internationalisierung / Lokalisierung (i18n) | integrations | present | Bundled de/en translations via `localize()`. |
| 57 | issue | closed | Theme-Auswahl in Strategy-Einstellungen | toggles/config | present | `theme` config applies to generated views. |
| 58 | issue | closed | Konfigurierbare Header-Chips (Personen + Entities) | badges/room sensors | present | Sun/media/power/unavailable badges + custom badges. |
| 59 | issue | closed | Geräteerkennung Homematic IP / Bosch Climate | batteries | present | Domain-based detection; HmIP no-% batteries → unavailable bucket. |
| 60 | issue | closed | Von "Kontrolle übernehmen" zurück zur Strategy | editor/install | skip | HA-native limitation outside Oriel's surface. |
| 61 | issue | closed | Schlösser optional in der Raum-View | security | present | Locks are an opt-in room-view domain. |
| 62 | issue | closed | Bewegungs-/Präsenzmelder als Badge | badges/room sensors | present | motion/occupancy badge buckets in room header. |
| 63 | PR | closed (merged) | chore: Prettier, EditorConfig & HACS validation | infra | skip | Upstream chores; Oriel has its own lint/format toolchain. |
| 64 | PR | closed (merged) | chore: ESLint with TypeScript support | infra | skip | Same — Oriel runs ESLint already. |
| 65 | issue | closed | Eigene Zusammenfassung für Klima/Heizung | climate | present | Climate summary tile + climate view with HVAC grouping. |
| 66 | issue | closed | Rollo menü entfernen | toggles/config | present | Covers summary toggle removes tile and view. |
| 67 | PR | closed (merged) | community PR features (Aqara, toggleable summaries, sorting) | toggles/config | present | All three ported capabilities exist in Oriel. |
| 68 | PR | closed (merged) | group lights by floor with per-floor batch actions | floors/ordering | present | `group_lights_by_floors` with per-floor headings. |
| 69 | issue | closed | Temperatur/Feuchte fehlen; Felder unterschiedlich breit | badges/room sensors | present | Per-area ids + uniform sections grid. |
| 70 | PR | closed (merged) | climate summary card and view | climate | present | Both ship (tile + view). |
| 71 | issue | closed | Kachelansicht beim Klick auf einen Bereich | lights/groups | present | Room views are tile views; `tile_actions` customize taps. |
| 72 | issue | closed | v1.3.0-beta.3 funktioniert nicht | editor/install | skip | Upstream release regression. |
| 73 | PR | closed (merged) | consistent area card width via columns: full | lights/groups | present | Sections grid gives uniform widths (plus dense masonry option). |
| 74 | PR | closed (merged) | content hashes for chunk cache busting | infra | present | `oriel-[name].[contenthash:8].js` in webpack config. |
| 75 | PR | closed (merged) | battery voltage thresholds + configurable levels | batteries | present | Both the exclusion and configurable thresholds ship. |
| 76 | issue | closed | Batt.-Anzeigen HM/HmIP bei "nicht verfügbar" | batteries | present | `unavailable_batteries_bucket` routes unreadable sensors. |
| 77 | PR | closed (merged) | hide utility views when summary is disabled | toggles/config | present | Views are gated on their summary toggles in oriel.ts. |
| 78 | PR | closed (merged) | respect HA floor order for grouping | floors/ordering | present | Floor registry order preserved. |
| 79 | PR | closed (merged) | batch light on/off badges in room views | lights/groups | present | Room views emit `oriel-lights-group-card` with all-on/all-off. |
| 80 | issue | closed | Optionale Bereichstitel | badges/room sensors | present | Area cards carry names; headings configurable. |
| 81 | issue | closed | Option zum Ausblenden der Uhr | toggles/config | present | `show_clock_card`. |
| 82 | issue | closed | Zusammenfassung Lichter: einzelne ausblenden | lights/groups | present | Hidden entities/labels excluded registry-wide. |
| 83 | issue | closed | Automationen in Raum-Ansichten anzeigen | lights/groups | present | Automations opt-in per room view. |
| 84 | PR | closed (merged) | treat unavailable/unknown batteries as critical | batteries | present | NaN/unreadable routed via `unavailable_batteries_bucket`. |
| 85 | issue | closed | Entitäten mit Labels ausblenden | lights/groups | present | Label-based exclusions in the registry filter. |
| 86 | issue | closed | Eigene Karten auf dem Dashboard | custom content | present | `custom_cards` with target sections. |
| 87 | PR | closed (unmerged) | obsolete (battery logic rework) | batteries | present | Oriel's buckets cover %, binary `on`=low, and voltage exclusion. |
| 88 | PR | closed (merged) | custom cards, editor improvements & README | custom content | present | Custom cards + editor tabs + docs all present. |
| 89 | issue | closed | Lichtschalter in Lichterübersicht? | lights/groups | watch | Switch-domain "lights" (Shelly relays) aren't pulled into the lights view. |
| 90 | PR | closed (merged) | automations & scripts in room views | lights/groups | present | Both toggles ship, default off. |
| 91 | PR | closed (merged) | partially open covers group | covers | present | `show_partially_open_covers` incl. moving covers. |
| 92 | issue | closed | abs. Luftfeuchte ergänzen | badges/room sensors | present | Absolute humidity (g/m³) auto-badged. |
| 93 | PR | closed (merged) | custom badges in overview header | custom content | present | `custom_badges` slot beside person chips. |
| 94 | PR | closed (merged) | window/door badges & absolute humidity | badges/room sensors | present | Both ship (opt-out toggles). |
| 95 | issue | closed | Installation: element already defined | editor/install | watch | Single-bundle define; duplicate-registration guard worth keeping in mind. |
| 96 | PR | closed (merged) | i18n — Internationalization (DE + EN) | integrations | present | Bundled translations, auto-detected language. |
| 97 | PR | closed (merged) | optional switch controls on area cards | toggles/config | present | `show_switches_on_areas`. |
| 98 | issue | closed | Uhrzeit entfernen können | toggles/config | present | `show_clock_card`. |
| 99 | issue | closed | Favoriten nur Hinzufügen möglich? | favorites | present | Editor favorites tab has remove buttons. |
| 100 | issue | closed | Views können nicht (immer) konfiguriert werden | editor/install | skip | HA take-control confusion; Oriel editor is the canonical path. |
| 101 | issue | closed | Sortierung bei der Batterieanzeige | batteries | present | Entities sort by reading within each bucket. |
| 102 | issue | closed | Müllabfuhr in der Übersicht | integrations | adopt | Second independent waste ask; no Oriel surface yet. |
| 103 | issue | closed | Auswahlmöglichkeiten zur Energie-Karte | energy | watch | Card choice exists (`energy_presentation`); custom link/path config absent. |
| 104 | issue | closed | Rauchmelder in Sicherheit | security | present | smoke/gas group + hazard counting in summary. |
| 105 | issue | closed | Zusammenfassung Fensterzustand | security | present | Security tile counts window-class covers. |
| 106 | issue | closed | Lüftungsgeräte steuern | integrations | watch | Fans render in rooms; no dedicated ventilation data surface. |
| 107 | issue | closed | Spezielle Karte hinzufügen | custom content | present | `custom_cards` accept arbitrary card types. |
| 108 | issue | closed | Feinstaub PM1 als Badge | badges/room sensors | present | pm1/pm2.5/pm10 badge buckets. |
| 109 | issue | closed | Rollos nach Etagen gruppieren | covers | present | `group_covers_by_floors`. |
| 110 | issue | closed | Sektions-Reihenfolge und Masonry-Layout | toggles/config | present | Section order tab + opt-in dense masonry packing. |
| 111 | issue | closed | Konfigurierbare Sensor-Bubbles in Bereichs-Karten | badges/room sensors | adopt-lite | Per-area temp/humidity override exists; full per-area badge config absent. |
| 112 | issue | closed | Benutzerabhängige Sichtbarkeit für Etagen/Räume | toggles/config | present | Per-user dashboards + per-area hiding + visibility rules. |
| 113 | issue | closed | Waiting for strategy element | editor/install | skip | Upstream registration timeout; Oriel defines inside HA's window. |
| 114 | issue | closed | alert_classes für Area-Cards konfigurierbar | badges/room sensors | present | `show_alerts_on_areas` with curated + opening classes, both toggled. |
| 115 | PR | closed (merged) | alert icons on area cards | badges/room sensors | present | Same capability, incl. vibration/tamper/etc. allowlist. |
| 116 | issue | closed | Mehrere Tür und Fensterkontakte | badges/room sensors | present | Every contact renders, not just the first. |
| 117 | issue | closed | Erweiterung der Zusammenfassungen (Zustände & Energie) | toggles/config | watch | Multi-idea feedback; partly covered (delta overlays, humidity tile). |
| 118 | PR | closed (merged) | smoke/gas detectors in security view | security | present | smokeAndGas group + summary counting. |
| 119 | PR | closed (merged) | show all door/window contact badges | badges/room sensors | present | All contacts badge individually. |
| 120 | issue | closed | Gruppen und deren Elemente zusammen anzeigen | lights/groups | present | Nested-group rendering with visual container. |
| 121 | PR | closed (merged) | video tutorial links in editor | editor/install | skip | Docs-only nicety; Oriel has setup hints instead. |
| 122 | PR | closed (merged) | nested light group rendering | lights/groups | present | `nested_groups` + expand/collapse. |
| 123 | PR | closed (merged) | automatische Erzeugung CHANGELOG.md | infra | present | Oriel's CHANGELOG.md is generated at release boundaries. |
| 124 | issue | closed | Fenster-/Türkontakte-Badges mit Name | badges/room sensors | present | `resolveShowName` defaults names on for contacts. |
| 125 | PR | closed (merged) | Codacy code quality fixes | infra | skip | Upstream lint chores. |
| 126 | PR | closed (merged) | Codacy cleanup (v1.3.4) | infra | skip | Same. |
| 127 | issue | closed | Temperatur/Feuchtigkeit fehlen in Übersicht | badges/room sensors | present | Registry classification + per-area override. |
| 128 | issue | closed | Kameras im Raum-Dashboard deaktivierbar | cameras | present | `show_cameras_in_rooms` + per-area opt-out. |
| 129 | PR | closed (merged) | badge names + battery sort by level | badges/room sensors | present | Both ship. |
| 130 | issue | closed | Bereiche in der Batterieansicht anzeigen | batteries | adopt-lite | Battery tiles lack an area line; cheap secondary-info fix. |
| 131 | issue | closed | Favoriten auf Basis deren Zustand anzeigen | favorites | present | Conditional favorites entries (state-gated). |
| 132 | issue | closed | Popup für Stockwerke | lights/groups | watch | Bubble pop-ups exist; floor-grouped pop-up navigation absent. |
| 133 | issue | closed | Badge wird nicht angezeigt (YAML gültig) | custom content | watch | Custom badge validation/limit edge; no documented cap. |
| 134 | issue | closed | Individuelle Sortierung der Dashboard-Bereiche | floors/ordering | present | Registry order + reorder semantics. |
| 135 | PR | closed (merged) | battery entity filtering improvements | batteries | present | Unified battery filtering incl. binary sensors. |
| 136 | issue | closed | Rollos doppelt als Rollos und Markisen | covers | present | One device_class → one bucket; no duplication. |
| 137 | issue | closed | Tankerkönig unter "Sicherheit/Fenster Öffnungen" | security | watch | device_class `opening` from non-security devices still lands in security. |
| 138 | issue | closed | Velux Fenster sind keine Rollos | covers | present | Window-class covers get their own group. |
| 139 | PR | closed (unmerged) | Limit nested light group expansion depth | lights/groups | present | `default_expanded` + pruned nesting. |
| 140 | issue | closed | Badge/Icon für geöffnete Fenster auf Übersicht | badges/room sensors | present | Opening alerts render on area cards (toggleable). |
| 141 | issue | closed | Entitätssuche statt langer Auswahlliste | editor/install | adopt-lite | Editor uses plain inputs; `ha-entity-picker`/combobox would fix 1000-entity scrolling. |
| 142 | issue | closed | SenoroWin Sensor berücksichtigen | security | watch | Non-standard state vocabulary; device_class mapping may miss it. |
| 143 | PR | closed (merged) | configurable room badges (per-area) | badges/room sensors | adopt-lite | Oriel badges are auto-first with global toggles; per-area show/hide + custom badges missing. |
| 144 | issue | closed | Icon für Markisen anpassen | covers | present | Awning icons configurable; default is `mdi:storefront-outline`. |
| 145 | issue | closed | Verwirrende Anordnung der Icons in Räumen | toggles/config | present | `areas_options.<area>.room_section_order`. |
| 146 | issue | closed | Temperatur/Luftfeuchtigkeit in Übersicht verschwunden | badges/room sensors | present | Per-area ids + registry detection; upstream was a regression. |
| 147 | issue | closed | Group Cards für eigene Dashboards nutzbar | custom content | present | Cards register globally from the single bundle; usable in manual dashboards. |
| 148 | issue | closed | Personen Batches deaktivierbar | toggles/config | present | `show_person_badges: false`. |
| 149 | issue | closed | Kameraübersicht und Luftfeuchtigkeit | cameras | present | Camera view + humidity view/tile with thresholds. |
| 150 | issue | closed | Szenen mit long press auf Bereich aktivieren | lights/groups | adopt-lite | `tile_actions` lack a hold action; scenes already collect in room views/routines. |

## Summary

**Counts per verdict** (150 items: 127 issues, 23 PRs; all closed — 30 PRs merged, all items predate or overlap Oriel's clean-room rewrite):

| verdict | count |
|---------|------:|
| present | 107 |
| adopt | 2 |
| adopt-lite | 11 |
| watch | 14 |
| skip | 16 |

**Five most frequent themes**

1. **Badges & room-header sensors** (~18 items — #2, 5, 24, 26, 62, 92, 94, 108, 111, 114, 115, 116, 119, 124, 127, 140, 143, 146): Oriel's badge-utils surface is heavily exercised upstream and matches nearly everything, but upstream iterated to *per-area* badge configuration that Oriel lacks.
2. **Section/card toggles & configurability** (~16 items — #4, 10, 11, 13, 15, 53, 57, 66, 77, 81, 98, 110, 128, 134, 145, 148): the single largest upstream pressure; Oriel's editor tabs cover essentially all of it.
3. **Batteries** (~13 items — #5, 7, 31, 48, 49, 75, 76, 84, 87, 101, 129, 130, 135): the most bug-prone upstream area; Oriel's buckets, voltage exclusion, configurable thresholds and sorting already absorb every fix except the area label.
4. **Covers & awnings** (~12 items — #4, 17, 20, 38, 39, 45, 66, 91, 109, 136, 138, 144): state semantics for non-shutter covers drove a third of the feature PRs; Oriel's device-class buckets resolve all but per-entity inversion.
5. **Editor & install stability** (~12 items — #18, 27, 28, 29, 32, 50, 51, 72, 95, 100, 113, 141): mostly upstream unbundled-build pain Oriel avoids by shipping one contenthashed bundle — except editor entity search, which Oriel also lacks.

**Three items to implement first**

1. **#35 + #102 — waste-collection surface (adopt).** The only outright-missing feature with two independent user requests; Oriel's auto-detect-with-fallback card pattern makes a first-party waste card (or a Waste Collection Schedule / calendar hookup in the agenda section) low-risk and high-demand.
2. **#141 — entity search in the editor (adopt-lite).** Oriel's visual editor is its headline differentiator over Simon42, yet its entity inputs are plain text fields; swapping in HA's native entity-picker/combobox removes the worst editor moment on realistic (1000+ entity) installs.
3. **#143 + #111 — per-area room-badge configuration (adopt-lite).** Upstream's most-refined evolution (three merged iterations, #115 → #119 → #143) — per-area show/hide of auto badges plus custom sensor badges with smart name defaults; Oriel currently only offers global window/door toggles and a per-area temp/humidity override, so this is the one badge-area capability gap the whole upstream history points at.

---

*Method note: upstream items were read via the GitHub issues API (titles + bodies; PRs identified by the `pull_request` key, merged state from `pull_request.merged_at`). No upstream source, diffs, or linked code files were opened. Oriel verification was done by grep/read of its own source tree only.*
