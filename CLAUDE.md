# Oriel Dashboard — developer notes

Oriel is a Home Assistant Lovelace strategy written in TypeScript. Given a
dashboard config and the live `hass` object, it generates the whole dashboard:
an overview built from sections, summary views per domain, and a room view per
area. Discovery comes from HA's metadata (areas, devices, entities, labels)
rather than hand-listed entities, and a visual editor exposes the options so
nobody has to write YAML. Oriel grew out of the
[simon42-dashboard-strategy](https://github.com/TheRealSimon42/simon42-dashboard-strategy)
auto-generation core; the two projects target different users, and
[MIGRATION.md](MIGRATION.md) covers switching between them.

## Current state: the clean-slate rewrite landed in 4.31

The rewrite is merged to `main` (PR #230); there is no separate rewrite branch any
more. What a user sees is written down in [docs/rewrite.md](docs/rewrite.md) — why it
happened, what changed, what did not. The plan and its rulings stay in
[docs/cleanroom-plan.md](docs/cleanroom-plan.md); read §0 before touching anything
behaviour-shaped. The headline decisions there:

- **Home Assistant floor is 2026.12.** `hacs.json` declares
  `"homeassistant": "2026.12.0"`, README and `info.md` state the same minimum,
  and the plan's clean-slate ruling targets 2026.12 only — older versions are
  not a requirement or a test target.
- **No migration machinery and no compatibility branches.** The plan drops
  legacy key aliases, deprecated flags and the old migration paths instead of
  porting them; a config written for 4.30.0 may need editing for the new
  schema.
- **Same output for equivalent config.** Clean slate applies to the API
  surface, not to inventing different rendering. Whether a given slice may
  change output at all is governed by the parity/delta rule under
  [Testing](#tests-corpus-and-gates); the oracle is the recorded behaviour of
  released 4.30.0, kept in `tests/cleanroom/`.

## Repo map

Browse `src/` rather than trusting any list here — it changes as slices land.
The directories, in the order generation touches them:

- `src/oriel.ts` — entry point. Registers the `ll-strategy-dashboard-oriel`
  strategy element and lazy-loads cards, features and views from `generate()`.
- `src/Registry.ts` — a single snapshot of HA's entity, device, area and floor
  registries, copied into lookup maps and grouped lists by `initialize()`.
  Everything downstream reads from that snapshot instead of re-walking the raw
  records.
- `src/types/` — HA-facing shapes and Oriel's own config/view/card types.
- `src/sections/` — builders for the overview's sections (areas, weather and
  energy, people, plants, agenda, todos, vacuums, maintenance, presence
  zones, and the overview/custom-cards sections).
- `src/views/` — one strategy per generated view: overview, room, lights,
  covers, security, batteries, climate, camera, humidity, maintenance.
- `src/cards/` — the `oriel-*` custom elements the generated views emit.
  Most are LitElements; `CameraCard` and `SectionMetricsCard` are plain
  `HTMLElement`s because they only forward `hass` and never re-render on
  state changes.
- `src/features/` — LitElement tile features (sticky lock, cost overlay).
- `src/editor/` — the strategy editor: `StrategyEditor.ts` (by far the
  largest source file, roughly 4,000 lines), a `tabs/` directory of
  per-topic panels, and `LivePreview.ts`.
- `src/onboarding/` — setup-wizard support: feature detection, hints and
  persona presets.
- `src/extension/` — installs the `window.oriel` plugin entry point when
  `src/oriel.ts` loads, before any strategy lifecycle runs.
- `src/translations/` — `en.json` and `de.json` string catalogues, read via
  `src/utils/localize.ts`. Languages are imported explicitly, so adding one
  means a new JSON file plus an import and catalogue entry there;
  `scripts/lint-translations.mjs` checks the directory against `en.json`.
- `src/utils/` — shared helpers: entity filtering, naming, badges, camera
  companions, view building, section packing, density, health and so on.

## How a dashboard is generated

1. The entry module registers the strategy element immediately and keeps every
   heavy dependency behind dynamic imports, so registration completes fast;
   `generate(rawConfig, hass)` then loads cards, features and views before
   building anything.
2. `generate()` calls `Registry.initialize(hass, config)`. The registry copies
   the four registry collections off `hass` into maps once and reuses the
   snapshot while those collections are still the identical objects HA handed
   over (a reused snapshot still refreshes the stored `hass`/config — see the
   lifecycle notes at the top of `src/Registry.ts`).
3. Visibility exclusions are applied once, in this order: the `no_dboard`
   entity label, ids listed in any area/group `hidden` option in the config,
   the registry `hidden` flag, and finally a config/diagnostic
   `entity_category`. One deliberate exception: the update-entity listing
   keeps category-carrying `update` entities (firmware arrives that way) while
   still applying the first three. An entity's area is its own `area_id` when
   set, otherwise its device's area.
4. Section builders assemble the overview; view strategies produce the summary
   and room views. The result is plain Lovelace config objects
   (`LovelaceConfig` in `src/types/lovelace.ts`). At runtime HA pushes fresh
   `hass` objects into the emitted cards, which is why most of them gate
   re-rendering on relevant changes instead of rebuilding on every push.

## Build output

Webpack (`webpack.config.cjs`) bundles `src/oriel.ts` to `dist/oriel.js` and
splits the rest into content-hashed async chunks — `lit` (the framework),
`core` (registry, utils, translations, sections, types, cards, features and
the overview view), `views` (the remaining view strategies) and `editor`
(editor sources plus `js-yaml`, loaded only when the editor opens). Gzip and
Brotli variants are produced alongside. `dist/` and `node_modules/` are
gitignored build artefacts, never committed; release builds rebuild them from
source. For local live testing, copy a build into a Home Assistant instance's
`www/community/oriel-dashboard/` directory (the layout
`docs/RELEASE-INFRASTRUCTURE.md` stages for its install check) and hard-refresh
the dashboard.

## Commands

`package.json` requires Node ≥ 20; the local gates and CI run Node 22 (see
`gate-manifest.json`, `node_version: "22"`).

| Command | What it does |
|---|---|
| `npm run build` | production bundle into `dist/` |
| `npm run build-dev` | development bundle (source maps) |
| `npm run watch` | development bundle, rebuilt on change |
| `npx vitest run` | the unit suite — the primary local gate |
| `npm run lint` | ESLint over `src/**/*.ts` |
| `npx tsc --noEmit` | type check without emitting |
| `npm run format:check` | Prettier check over `src/**/*.ts` (write with `npm run format`) |
| `npm run e2e:api` / `e2e:browser` / `e2e` | live-HA test layers; local and manual only (see below) |

## Tests, corpus and gates

- **Unit suite.** Vitest tests live under `tests/`. The corpus (next bullet)
  covers generated output; element behaviour (validation, rendering, pooling,
  lifecycle) still needs focused tests that mount the element, because the
  corpus only serialises `generate()` output.
- **Golden corpus.** `tests/cleanroom/corpus.test.ts` renders three fixed
  dashboards (`minimal`, `rich`, `german`) against the house fixture in
  `tests/cleanroom/fixtures.ts` and byte-compares the JSON against
  `tests/cleanroom/golden/*.json`, recorded from released 4.30.0 behaviour.
  Re-record only deliberately, with
  `ORIEL_GOLDEN_RECORD=1 npx vitest run tests/cleanroom/corpus.test.ts`.
  `tests/cleanroom/README.md` explains the oracle in full.
- **Parity vs delta.** Every rewrite slice is one kind or the other
  (`docs/rewrite-decisions.md` §1). A *parity* slice must leave the corpus
  byte-identical — a shift is a bug in that slice. A *delta* slice may change
  output, but only as a named decision: a `D`-numbered entry in §4 of that
  file, the corpus re-recorded in the same commit, and old-vs-new excerpts in
  the PR. Never mix the two in one slice.
- **Local gates.** `gate-manifest.json` mirrors the locally runnable CI checks:
  unit tests, ESLint, translation lint (`node scripts/lint-translations.mjs`),
  the HA version-marker check (`node scripts/check-ha-version-markers.mjs`),
  `npm audit`, and the bundle-size budget against `dist/`. The overlap
  attestation (`node tools/cleanroom-overlap.mjs`, method in
  `docs/attestation.md`) additionally fails when any non-allowlisted file that
  also exists upstream exceeds 0.20 line-set similarity.
- **Live-HA e2e stays local.** The API smoke (`tests/e2e/`) and browser specs
  (`tests/e2e-browser/`) run manually via `.github/workflows/e2e.yml`'s
  dispatch or locally; `HA_URL`/`HA_TOKEN` credentials are deliberately not
  GitHub Actions secrets. Rationale and revisit trigger:
  [DEFERRED.md](DEFERRED.md).

## Secrets for the live-HA test layer

Only the test layer needs credentials — builds, lint, type checks and the
unit suite touch no HA API. Copy `.env.example` to `.env.local` (gitignored)
and fill in `HA_URL` and `HA_TOKEN` there; `source .env.local` before running
the e2e layers. Treat the token value as a secret: never commit it, print it,
or paste it into logs or chat — verify loading by length or by an API
round-trip instead.

## Branches and housekeeping

- Work on branches; `dist/`, `node_modules/`, coverage output and `.env.local`
  are gitignored and stay out of commits.
- Before deleting branches in bulk, check
  [docs/protected-branches.md](docs/protected-branches.md): a branch heading an
  open PR in the upstream repository closes that PR when deleted, and the
  file lists the currently protected heads. The workflow
  `.github/workflows/protect-upstream-pr-branches.yml` alarms after the fact.
- Releases are automated: release-please maintains the release PR from
  conventional commits on `main` (version bump + changelog), merging it tags
  and publishes the GitHub Release, and `release-build.yml` then builds
  `dist/` for that release. Setup and rotation details:
  [docs/RELEASE-INFRASTRUCTURE.md](docs/RELEASE-INFRASTRUCTURE.md). Do not
  hand-edit version numbers or changelog entries for a release.
- When a doc claim stops matching the code, treat it as an audit finding and
  fix the doc in the same change — instructions get used as references, so
  stale guidance fails under exactly the conditions it exists for.

## Documents worth reading first

| File | Why |
|---|---|
| [docs/cleanroom-plan.md](docs/cleanroom-plan.md) | the rewrite plan: clean-slate ruling (§0), instruments (§3), slice list (§4) |
| [docs/rewrite-decisions.md](docs/rewrite-decisions.md) | parity/delta rule (§1), open product questions (§3), delta ledger (§4) |
| [docs/attestation.md](docs/attestation.md) | how the 0.20 overlap measurement works and how the gate exempts boilerplate |
| [docs/audit-2026-12.md](docs/audit-2026-12.md) | the audit against HA 2026.12 behind the clean-slate ruling |
| [PRINCIPLES.md](PRINCIPLES.md) | product principles every feature is measured against |
| [CONVENTIONS.md](CONVENTIONS.md) | working rules earned by specific failures; packaging claims about HACS get verified against `hacs/integration` source there |
| [EXTERNAL_COUPLING.md](EXTERNAL_COUPLING.md) | the contract with the HA-config repo's dashboards, mirrored in both repos — read before renaming anything Oriel reads from HA entities |
| [DEFERRED.md](DEFERRED.md) | decisions deliberately held back, each with its revisit trigger |
| [ROADMAP.md](ROADMAP.md) | product roadmap; companion to DEFERRED for non-product deferrals |
| [MIGRATION.md](MIGRATION.md) | what changes when a simon42 user switches to Oriel |
| [docs/RELEASE-INFRASTRUCTURE.md](docs/RELEASE-INFRASTRUCTURE.md) | how releases ship and why the GitHub App setup exists |
| [docs/protected-branches.md](docs/protected-branches.md) | snapshot of branch heads that must not be deleted |
| [tests/cleanroom/README.md](tests/cleanroom/README.md) | the behavioural oracle: what the corpus contains and how it is recorded |
