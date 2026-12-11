# Clean-room plan — Oriel Dashboard

Status: **executed.** Every slice landed on `cleanroom/strategy-rewrite` and the whole
branch was squash-merged to `main` as PR #230 (`466e763`); the branch is gone. This file
is kept as the record of what was planned and why, not as a description of current work.
What a user needs is in [docs/rewrite.md](rewrite.md).

## 0. Decision record (2026-12-12)

**Clean slate.** The rewrite targets Home Assistant **2026.12** and nothing older. Older
versions may work by accident; they are not a requirement and not a test target.

Consequences, all deliberate:

- **Floor moves to 2026.12.0** in `hacs.json`, and the version-marker script's pin moves with it.
- **No migration machinery.** `src/utils/migrations.ts` and the editor's "apply migration"
  banner do not survive the rewrite.
- **No compatibility branches.** Legacy key aliases, deprecated flags and "old shape still
  works" paths are deleted rather than ported (~50 markers measured in `docs/audit-2026-12.md`).
- **No grandfathering of stored configs.** A config that worked on 4.30.0 may need editing. The
  rewrite defines the schema it wants, then documents it; it does not accept three spellings of
  the same option.
- **The editor's internal vocabulary does not leak into the user-facing contract.** The
  canonical custom-card key becomes `card` (the name a YAML author would reach for), not
  `parsed_config`.
- **The behavioural oracle still applies** — see §3. Clean slate is about the *API surface*,
  not about inventing different output. For a config expressed in the new schema, the rendered
  result must match what 4.30.0 renders for the equivalent old config.

## 1. What gets replaced

70 paths exist at identical upstream paths. Only 4 are byte-identical, all boilerplate.
Inheritance is confined to these 70 — no other local file exceeds 0.20 line-overlap with any
upstream file (measured).

**Code (47 files, 728 KB, 41.9 % of code bytes)**

| Group | Files |
|---|---|
| types | `types/{homeassistant,lovelace,registries,strategy}.ts` |
| utils | `utils/{localize,name-utils,view-builder,entity-filter,debug,badge-utils,badge-builder}.ts` |
| registry | `Registry.ts` |
| sections | `{Overview,WeatherEnergy,Areas,Persons,Plants,Agenda,Todos,Vacuums,Maintenance}Section.ts` |
| views | `{Overview,Room,Lights,Covers,Security,Batteries,Climate,Maintenance}ViewStrategy.ts` |
| cards | `{LightsGroup,CoversGroup,Summary,Camera}Card.ts` |
| editor | `editor/StrategyEditor.ts` |
| i18n | `translations/{en,de}.json` (574 leaves each) |
| tests | 10 inherited test files + one snapshot |
| scripts | `scripts/lint-translations.mjs` |

**Boilerplate (23 files)** — rewritten as Oriel's own, or regenerated mechanically:
`LICENSE`, `CHANGELOG.md`, `CLAUDE.md`, `info.md`, `hacs.json`, `package.json`,
`package-lock.json`, `tsconfig.json`, `vitest.config.ts`, `eslint.config.mjs`,
`.editorconfig`, `.gitignore`, `.prettierrc`, `.codacy.yml`, 4 issue/PR templates,
5 workflows.

## 2. Rulings taken

1. **Oracle = this repository's released behaviour**, recorded before the rewrite. No upstream
   install, no Docker harness: the target is Oriel 4.30.0's output, not upstream's.
2. **Translations: values re-authored wholesale, key names kept.** Keys are a functional
   identifier consumed by 54 call sites and the editor schema.
3. **Inherited tests are inherited code → replaced.** Their coverage moves to corpus assertions
   and newly written tests.
4. **`CHANGELOG.md` pre-fork history stays** (squashed history, and it is Oriel's own release log).

## 3. Instruments

| Instrument | What it proves | Where |
|---|---|---|
| **E1** repo suite | nothing else broke | `npx vitest run` on Node 22 |
| **E2** golden corpus | no *accidental* drift: parity slices must stay byte-identical, delta slices re-record with a named delta ID | `tests/cleanroom/` (36 artefacts, 212 KB); policy in `docs/rewrite-decisions.md` §1 |
| **E3** DOM snapshots | cards still render the same structure | to be added with the card slices |
| **E4** gates | lint, translation parity, version markers, bundle budget, build | `gate-manifest.json` |
| **E5** demo-HA browser run | rendering in a real HA | CI job `Browser E2E (demo HA)` |

E5 no longer carries an "upstream comparison" claim — that was dropped with ruling 1.

## 4. Slices

Each slice: one theme, corpus must stay identical unless the slice is explicitly a schema
change (then the corpus is re-recorded in the same commit, with the reason).

| # | Slice | Becomes | Proof |
|---|---|---|---|
| S0 | oracle | `tests/cleanroom/` fixtures, recorder, comparator | suite green, determinism asserted |
| S1 | types | four modules split by concern; `strategy.ts` no longer a kitchen sink; canonical `card` key | `tsc`, E2 |
| S2 | utils | one module per concern; gated logger replaces 32 `console.*`; no compat aliases | E2, E1 |
| S3 | Registry | per-generate context replaces the static singleton; `shouldRegenerate()` used | E2, registry churn bench |
| S4 | sections | pure builders, one file per section, native `visibility` where 1:1, no legacy flags | E2 |
| S5 | views | one file per view; section strategies introduced | E2, E5 |
| S6 | cards | `card`/`config` canonical; DOM snapshots added | E2, E3 |
| S7 | editor | split by tab; no migration banner; ≤600 lines per file | E1 editor tests, E3 |
| S8 | i18n | values re-authored; parity + placeholder checks | translation lint, E2 (german corpus) |
| S9 | inherited tests retired | corpus-bound replacements | suite count |
| S10 | boilerplate/CI | floor 2026.12, workflows rewritten against actual jobs | CI green |
| S11 | attestation | re-run the overlap measurement; target: 0 code paths with content overlap | measurement in the PR body |

## 5. Non-goals

- Not rewriting what upstream did well *as a pattern*; rewriting how it is expressed.
- Not porting the legacy branches to keep the 2025.5 floor (see §0).
- Not chasing native replacements where the native card cannot express the same thing
  (`oriel-sparkline-card`, `oriel-summary-card`) — see the audit's "what not to do".
- Not changing behaviour for equivalent config; the corpus decides.
