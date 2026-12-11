# Inherited test inventory — retirement map (S9a)

Branch `cleanroom/s9a-test-inventory`, from local `cleanroom/strategy-rewrite`
(`d88450f`). Scope is exactly the ten inherited files named in the S9 brief.
This document was written by reading those files in the local worktree and by
probing the clean-room corpus output. No upstream repository was opened or
fetched for this inventory.

## How the corpus was judged

`tests/cleanroom/corpus.test.ts` renders three fixed dashboards (`minimal`,
`rich`, `german`; corpus.test.ts lines 49–79) against its own house fixture
(`tests/cleanroom/fixtures.ts`) and byte-compares the JSON output in
`tests/cleanroom/golden/{minimal,rich,german}.json` (1803, 3689 and 1912
lines). Each dashboard renders 12 artefacts: the dashboard itself, overview,
two room views, and the lights, covers, security, batteries, climate, camera,
humidity and maintenance views.

Facts about the corpus that decide most rows below, all measured in the
golden files and the corpus configs:

- The corpus only calls strategy `generate()` functions and serialises their
  output. It never mounts a custom card element, so element contracts
  (`setConfig` validation, `getGridOptions()`, `getStubConfig()`, picker
  registration, DOM tile pooling, private counting methods) are unobserved.
- No corpus config sets `favorite_entities`, `use_bubble_drawers`,
  `bubble_drawers`, `alarm_entity`, `weather_sensors`, `custom_cards`,
  `unavailable_batteries_bucket`, `security_extra_entities`, or disables
  weather, energy, or the clock card. The string `bubble` occurs 0 times in
  every golden file. The house fixture has one weather entity
  (`weather.home`), two persons with friendly names (`person.alex`,
  `person.sam`), no alarm entity, and no custom cards.
- `rich` does set `show_search_card: true`, `show_clock_card: true`,
  `show_routines_section: true`, `dense_section_placement: true`,
  `show_partially_open_covers: true`, a custom `summaries_order`, and
  `tile_actions`. In the test environment `search-card` is not installed, so
  the golden shows the markdown search tip (the fallback branch).
- Present-key localisation is covered: English headings in `minimal`/`rich`
  (including `Routines` in `rich`) and German headings in `german`
  (`Übersicht`, `Zusammenfassungen`, `Wetter`, `Energie`).

Method note: each of the eight test files was also run once, singly, on
Node 22 (`npx vitest run tests/<file>`); all 86 tests pass at the base
commit. The full suite was not run, per the brief. Assertion counts below
are static counts from reading the files.

## Categories and the headline rule

Categories are the three from the brief, verbatim: `covered by corpus`,
`rewrite as focused test`, `delete, no longer meaningful in the new schema`.

The per-file table gives one headline category per file, using a
weakest-link rule: if any still-meaningful behaviour in the file is not
covered by the corpus, the headline is `rewrite as focused test` (meaning:
keep only the uncovered assertions, rewritten clean-room; drop assertions
the corpus already makes). `delete, ...` appears at describe level where a
behaviour is dead or its schema is gone; no file is delete-only overall.
The per-describe table then gives the category for every describe block, so
nothing is lost in the headline simplification.

## Per-file table (10 rows)

| File | Behaviours asserted (one phrase per describe block) | Covered by corpus? | Suggested replacement | Justification |
|---|---|---|---|---|
| `tests/cards/CoversGroupCard.test.ts` | **setConfig:** accepts open/closed/partially_open, `density="compact"` reflected to host attribute; **LovelaceCard contract:** `getGridOptions()` is full/auto with no max_rows; **bubble_drawers rewiring:** navigate tap_action emitted when true, none when omitted; **picker:** absent from `window.customCards`, `getStubConfig()` returns open; **tile pooling:** tiles reused on state-only pushes and rebuilt on registry rename, floor heading cards always receive fresh hass | No — corpus emits group-card configs (open/closed, plus partially_open in rich) but never mounts the element | rewrite as focused test | Element contract, bubble rewiring and pooling are invisible to a generate()-only JSON corpus |
| `tests/cards/LightsGroupCard.test.ts` | **setConfig:** throws on missing/invalid group_type, accepts on/off/all, density reflected; **LovelaceCard contract:** `getGridOptions()` full/auto, no max_rows; **bubble_drawers:** navigate tap_action when true, none when omitted or false; **picker:** absent from `window.customCards`, stub returns all; **tile pooling:** reuse/rebuild on rename, nested floor children survive pool cleanup, floor headings get fresh hass | No — same emission-only coverage as covers (on/off group configs in golden) | rewrite as focused test | Validation throws, pooling reconciliation and bubble rewiring need a mounted element the corpus never creates |
| `tests/cards/SummaryCard.test.ts` | **setConfig:** throws on missing/unknown summary_type, accepts lights/covers/security/batteries/climate, density reflected and cleared; **LovelaceCard contract:** `getCardSize()` 1, grid options 6/1/min 3/min 1; **picker:** absent from customCards, stub returns lights; **batteries count:** unavailable bucketed good by default or critical on request, recount on setConfig, yesterday-baseline `_isStateActive` thresholds; **security count:** extra entities counted and watched; **show_delta lifecycle:** yesterday baseline re-arms after detach/reattach | Partial — golden emits summary_type configs (four in minimal, plus climate in rich/german, custom order in rich) but never mounts the card or calls its counters | rewrite as focused test | Counting semantics, bucket config and the delta lifecycle live in private element code the corpus cannot reach |
| `tests/fixtures/hass.ts` | No describe or assertion — `makeHass(spec)` builds states/entities/devices/areas/floors records, mirrors `hidden` from `hidden_by`, supports state-only entities, language/components/version | Yes, for the corpus — `tests/cleanroom/fixtures.ts` (`makeFixtureHass`) independently replaces it and says so in its header | covered by corpus | Its corpus role is already replaced; but 38 other files import it (grep of import paths), so delete only after those consumers migrate |
| `tests/sections/OverviewSection.test.ts` | **createCustomCardsSection:** null for no/empty/unparsed cards, heading-first rendering, custom heading and icon, per-card title headings; **createOverviewSection:** grid shape plus default and clock-off snapshots; **favorites bubble rewiring:** navigate tap_action for actionable domains only, native visibility state-gating, none when toggle off or bubble-card absent; **search-card gate:** custom card when installed, markdown tip otherwise and for tip variant; **alarm guard:** tile emitted when entity exists, dead alarm omitted without forcing the heading; **summary passthrough:** forwards unavailable-batteries bucket and security extras | Partial — default snapshot shape matches the minimal golden overview section; everything else (custom cards, favorites, bubble, alarm-present, installed search-card, passthrough values, clock-off) never occurs in corpus configs or fixture | rewrite as focused test | One covered snapshot must not retire the uncovered guard branches that the corpus configs never switch on |
| `tests/sections/WeatherEnergySection.test.ts` | **weather_sensors existence guard:** gone sensor dropped from the row, present sensor kept; **createWeatherSection:** null when no weather entity or show_weather false, heading plus daily weather-forecast card; **createEnergySection:** null when show_energy false, heading plus energy-distribution card, link_dashboard honoured | Partial — every golden has the Weather heading with daily forecast for `weather.home` and Energy with `link_dashboard: true`; no golden disables weather/energy, omits weather, drops a gone sensor, or sets link_dashboard false | rewrite as focused test | Happy paths are corpus-covered; the null and existence guards are not, and they are the point of the file |
| `tests/sections/__snapshots__/OverviewSection.test.ts.snap` | No code — two snapshot exports: default-config overview section, and the same section with `show_clock_card: false` (no clock, no Overview heading) | Partial — the default export is superseded by section 0 of the minimal golden overview (modulo undefined keys JSON drops); the clock-off export has no golden equivalent, all three dashboards render a clock | rewrite as focused test | Retiring this file blind would silently drop the clock-off behaviour; keep one focused clock-off assertion, then delete the snapshot |
| `tests/utils/entity-filter.test.ts` | **collectPersons:** empty when no persons, friendly name plus isHome per person, slug fallback without friendly_name; **findWeatherEntity:** undefined when none, first visible otherwise; **findDummySensor:** first usable sensor, skips unavailable/unknown, falls back to a light, then to `sun.sun` | Partial — person badges (Alex, Sam) and the weather section exercise the happy paths in every golden; empty, slug-fallback and undefined branches never occur | rewrite as focused test | Happy paths are covered, guard branches are not — and the findDummySensor block is delete-only, see per-describe table |
| `tests/utils/localize.test.ts` | **localize() miss-semantics:** present key returns its translation, missing key returns empty string (not the key), `localize(key) or fallback` idiom fires on miss, unknown language falls back to English but still empty on miss, uninitialised localize returns empty, computeLabel-style idiom falls back to the field name | Partial — present en/de keys and `Routines` are in the golden; the miss contract is never exercised because corpus rendering always initialises localize with a valid language and no golden string is a missing key | rewrite as focused test | The file header calls this a required-gate guard for raw keys leaking into the UI; a rewrite of the new localize module must re-prove miss-to-empty |
| `tests/utils/view-builder.test.ts` | **densePlacement:** flag only when explicitly enabled, empty fragment when false/absent/undefined; **createOverviewView wiring:** sets `dense_section_placement` when enabled, omits the key entirely otherwise | Yes — rich golden has `dense_section_placement: true` on the overview and every other view; minimal and german omit it (explicit false is the same code path as absent, an identity check against true) | covered by corpus | Both observable branches (present-true and absent) are byte-pinned in the golden for every view |

## Per-describe detail (33 units)

Root/container `describe` blocks (`oriel-covers-group-card`,
`createOverviewSection — emit-time guards`, and similar) are groupings only
and are not counted as units. The two non-test files are included as special
units so every row of the per-file table is accounted for.

| File | Describe block | Corpus? | Replacement | Justification |
|---|---|---|---|---|
| CoversGroupCard.test.ts | setConfig | No | rewrite as focused test | Acceptance and density reflection need a mounted element; corpus only emits config |
| CoversGroupCard.test.ts | LovelaceCard contract | No | rewrite as focused test | `getGridOptions()` sizing is an element method HA calls at runtime, not in generate output |
| CoversGroupCard.test.ts | bubble_drawers tile rewiring | No | rewrite as focused test | `bubble` occurs 0 times in every golden file; no corpus config enables bubble drawers |
| CoversGroupCard.test.ts | picker integration | No | rewrite as focused test | `window.customCards` absence and stub config are never asserted by the corpus |
| CoversGroupCard.test.ts | tile pooling and hass propagation | No | rewrite as focused test | Pool reuse/rebuild and heading hass forwarding are DOM/Registry-identity behaviour invisible to JSON output |
| LightsGroupCard.test.ts | setConfig | No | rewrite as focused test | Throws-on-invalid and density reflection are element behaviour; golden only shows emitted group_type values |
| LightsGroupCard.test.ts | LovelaceCard contract | No | rewrite as focused test | Same element-sizing gap as covers |
| LightsGroupCard.test.ts | bubble_drawers tile rewiring | No | rewrite as focused test | No bubble config or bubble output anywhere in the corpus |
| LightsGroupCard.test.ts | picker integration | No | rewrite as focused test | Picker registration is not part of strategy generate output |
| LightsGroupCard.test.ts | tile pooling and reconciliation | No | rewrite as focused test | Includes the nested-floor-child survival case, which needs mounted DOM plus Registry |
| SummaryCard.test.ts | setConfig | Partial | rewrite as focused test | Golden emits the five summary types but never calls setConfig; density attribute is never emitted (undefined in JSON) |
| SummaryCard.test.ts | LovelaceCard contract | No | rewrite as focused test | `getCardSize()` and grid options are element methods, not generate output |
| SummaryCard.test.ts | picker integration | No | rewrite as focused test | CustomCards absence and stub type are unasserted by the corpus |
| SummaryCard.test.ts | batteries count unavailable-bucket alignment | Partial | rewrite as focused test | Golden batteries *view* tiles the 18 percent fixture battery, but summary bucket config, recount-on-setConfig and the yesterday baseline never run (no bucket key in any golden) |
| SummaryCard.test.ts | security count extra entities | No | rewrite as focused test | `security_extra_entities` is absent from every corpus config and golden |
| SummaryCard.test.ts | show_delta lifecycle | No | rewrite as focused test | History fetch, timers and detach/reattach lifecycle have no counterpart in a pure generate corpus |
| OverviewSection.test.ts | createCustomCardsSection | No | rewrite as focused test | No custom_cards in any corpus config; rewrite must use the canonical `card` key (cleanroom-plan section 0, slice S1) — the parsed_config spellings themselves are deleted |
| OverviewSection.test.ts | createOverviewSection (direct its) | Partial | rewrite as focused test | Default snapshot is covered by the minimal golden overview section; the clock-off snapshot is not (all dashboards render a clock), so one focused clock-off test remains |
| OverviewSection.test.ts | favorites bubble tap_action rewiring | No | rewrite as focused test | No favorite_entities or use_bubble_drawers in corpus configs; visibility gating also absent (0 in golden) |
| OverviewSection.test.ts | search card install gate | Partial | rewrite as focused test | Rich golden covers the not-installed markdown fallback; the installed custom:search-card branch and tip-variant branch need a stubbed customElements registry |
| OverviewSection.test.ts | alarm_entity existence guard | No | rewrite as focused test | Fixture has no alarm entity and no config sets alarm_entity; present-tile and heading-forcing contrast are unobserved |
| OverviewSection.test.ts | summary card config passthrough | No | rewrite as focused test | Both forwarded keys are absent (dropped as undefined) in every golden; non-default forwarding is unproven |
| WeatherEnergySection.test.ts | weather_sensors existence guard | No | rewrite as focused test | No weather_sensors config in the corpus; the gone-sensor drop needs a configured-but-missing entity |
| WeatherEnergySection.test.ts | createWeatherSection | Partial | rewrite as focused test | Heading plus daily forecast are in every golden; null-when-none and null-when-disabled are not |
| WeatherEnergySection.test.ts | createEnergySection | Partial | rewrite as focused test | Golden covers heading plus energy-distribution with link_dashboard true only; null and false branches are absent |
| entity-filter.test.ts | collectPersons | Partial | rewrite as focused test | Badges cover friendly-name happy path; empty list and slug fallback do not occur (note: the isHome field it asserts is consumed nowhere in src — drop that assertion in the rewrite) |
| entity-filter.test.ts | findWeatherEntity | Partial | rewrite as focused test | First-visible weather is covered via the weather section; the undefined branch needs an empty fixture the corpus never uses |
| entity-filter.test.ts | findDummySensor | No | delete, no longer meaningful in the new schema | Dead plumbing: its result is passed as `someSensorId`, which `createOverviewSection` does not even destructure (the name occurs once in OverviewSection.ts, in the params interface) — there is no observable output to preserve |
| localize.test.ts | localize() miss-semantics | Partial | rewrite as focused test | Present-key translations are in the golden; miss-to-empty, unknown-language, uninitialised and fallback-idiom branches are not exercised by always-valid corpus rendering |
| view-builder.test.ts | densePlacement | Yes | covered by corpus | Rich sets the flag on every view, minimal/german omit it; explicit false takes the identical branch as absent |
| view-builder.test.ts | createOverviewView dense wiring | Yes | covered by corpus | Overview view in rich carries the flag, in minimal/german it does not — both branches byte-pinned |
| hass.ts (special unit) | makeHass fixture builder (no describe) | Yes | covered by corpus | Replacement already exists as cleanroom `makeFixtureHass`, authored independently; retire this file only after its 38 importing suites migrate |
| OverviewSection.test.ts.snap (special unit) | snapshot file, 2 exports (no describe) | Partial | rewrite as focused test | Default export superseded by minimal golden; clock-off export needs one focused test before the snapshot can be deleted |

## Assertion totals per file

Assertions are counted as static `expect(...)` sites in the file as read
(loops execute some sites more than once at runtime, so runtime assertion
executions exceed these numbers; the two `toMatchSnapshot()` assertions in
OverviewSection.test.ts are included in its count). Lines are `wc -l`.

| File | Lines | describe() blocks | it() tests | expect() sites (assertions) |
|---|---|---|---|---|
| tests/cards/CoversGroupCard.test.ts | 227 | 6 | 9 | 18 |
| tests/cards/LightsGroupCard.test.ts | 288 | 6 | 13 | 24 |
| tests/cards/SummaryCard.test.ts | 268 | 7 | 16 | 33 |
| tests/fixtures/hass.ts | 130 | 0 | 0 | 0 |
| tests/sections/OverviewSection.test.ts | 396 | 7 | 21 | 37 |
| tests/sections/WeatherEnergySection.test.ts | 93 | 3 | 8 | 12 |
| tests/sections/__snapshots__/OverviewSection.test.ts.snap | 117 | 0 | 0 | 0 |
| tests/utils/entity-filter.test.ts | 109 | 3 | 9 | 9 |
| tests/utils/localize.test.ts | 59 | 1 | 6 | 9 |
| tests/utils/view-builder.test.ts | 41 | 2 | 4 | 8 |
| **Total** | **1728** | **35** | **86** | **150** |

The snapshot file holds 2 snapshot exports and no executable assertions;
they are asserted by the two `toMatchSnapshot()` calls counted in
OverviewSection.test.ts above.

## Category counts

Per file (headline, weakest-link rule, 10 files):

| Category | Count | Files |
|---|---|---|
| covered by corpus | 2 | tests/fixtures/hass.ts (fixture role only), tests/utils/view-builder.test.ts |
| rewrite as focused test | 8 | CoversGroupCard, LightsGroupCard, SummaryCard, OverviewSection, WeatherEnergySection, OverviewSection snapshot, entity-filter, localize |
| delete, no longer meaningful in the new schema | 0 | — (no file is delete-only at headline level; delete applies per describe below) |
| **Total** | **10** | |

Per describe block / special unit (33 rows in the detail table):

| Category | Count | Where |
|---|---|---|
| covered by corpus | 3 | view-builder: densePlacement, createOverviewView wiring; hass.ts fixture builder |
| rewrite as focused test | 29 | all 5 covers blocks, all 5 lights blocks, all 6 summary blocks, all 6 overview blocks, all 3 weather/energy blocks, collectPersons, findWeatherEntity, localize miss-semantics, snapshot special unit |
| delete, no longer meaningful in the new schema | 1 | entity-filter: findDummySensor (dead plumbing, see detail table) |
| **Total** | **33** | |

Retirement order implied by this inventory: view-builder.test.ts can be
retired against the corpus first; findDummySensor can be deleted outright;
the snapshot file and hass.ts need their caveats honoured (one clock-off
assertion; 38 importing suites) before deletion; every other file needs a
clean-room focused rewrite that keeps only its corpus-uncovered assertions,
with createCustomCardsSection re-expressed on the canonical `card` key
instead of `parsed_config`.
