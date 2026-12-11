# Clean-room oracle

The rewrite replaces every inherited implementation, so "it still works" cannot be
argued from the tests that shipped with that implementation. This directory holds an
oracle that stands outside it.

**`golden/*.json`** — the strategy's complete output for three fixed dashboards
(`minimal`, `rich`, `german`), recorded from released behaviour (4.30.0). Each file
contains the dashboard strategy's views plus every view strategy rendered on its own:
overview, two room views, lights, covers, security, batteries, climate, camera,
humidity, maintenance.

**`fixtures.ts`** — the house those renders run against: two floors, five areas, and
one entity per domain the strategy groups, summarises or special-cases, plus the
exclusion shapes (hidden, disabled, `no_dboard`, diagnostic) and the failure shapes
(stale, unavailable). Authored independently of `tests/fixtures/hass.ts` so the oracle
does not inherit the assumptions of the suite it judges.

## Recording vs checking

```bash
# check (the default; runs in `npm test`)
npx vitest run tests/cleanroom/corpus.test.ts

# re-record — ONLY from released behaviour, never from a half-rewritten tree
ORIEL_GOLDEN_RECORD=1 npx vitest run tests/cleanroom/corpus.test.ts
```

A re-record is a deliberate act with a reason in the commit message. If a slice
changes output, that is a finding: either the slice is wrong, or the corpus was
recorded before the behaviour it now tests.

## Rules

- Byte equality, not "looks the same". Key order counts — it is the emission order the
  rewrite has to reproduce.
- Determinism is asserted: the same input rendered twice must produce identical bytes.
- The corpus is recorded from `main`, never from the branch under rewrite.
