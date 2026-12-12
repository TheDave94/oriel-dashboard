# Known Issues

A live queue of confirmed defects to fix, with file location, severity, and
acceptance. This is **not** a wishlist (`ROADMAP.md` holds intended feature work)
and **not** a deferral log (`DEFERRED.md` holds explicitly-held-back items).
Entries leave this file when the fix ships (note the version in `CHANGELOG.md`).

**Provenance:** these were surfaced on 2026-06-02 by building oriel into a
populated demo HA (the `ha-demo-harness` project) and exercising the full render
surface — overview sections, the sparkline, bubble drawers, the pollen card, i18n
fallbacks. The immutable "what was caught and when" record is in
`ha-demo-harness/FINDINGS.md` (§ "Demo-exercise findings"). This file is the
actionable half.

---

## Open

*None.*

## Fixed

### F7 — bubble emission races bubble-card registration  · severity: low-medium · ✅ FIX SHIPPED (opt-in) — see below

- **Status:** **fix shipped in v5.12.1 as an opt-in** — `bubble_reload_on_late_load:
  true` waits for `customElements.whenDefined('bubble-card')` and reloads once per
  session (delta D40). The diagnostic stays on by default, so a first visit still
  explains itself in the console without acting on its own. The original
  deferral reasoning is kept below as the record of why the default is the
  cautious one.
- **Where:** `src/views/OverviewViewStrategy.ts` bubble-drawer emission (the
  `isBubbleCardInstalled()` gate evaluated at strategy `generate()` time), the
  per-view strategies (lights/covers/climate/room — each evaluates the same gate
  independently), and the asynchronous load of the `bubble-card` HACS resource.
- **Mechanism (confirmed):** `bubble-card` is an **async HACS resource**; every
  bubble surface gates on a synchronous `customElements.get('bubble-card')` at
  strategy `generate()` time. HA **never re-invokes `generate()`** on resource
  load, and HA's `whenDefined`→`ll-rebuild` rescue net lives **below** strategies
  — it upgrades emitted-but-undefined cards, but **cannot rescue configs a
  strategy never emitted**. Per-view strategies each evaluate the gate
  independently and their output is **cached for the session**; the overview
  pop-up emission does an `await import()` first, giving `bubble-card`
  asymmetrically more time to register than the per-view paths.
- **Evidence — demo (cold, harness v0.1.4):** on a fresh-cache load, after HA's
  ~9s bootstrap auto-reload, drawers were absent **4/4 runs** even though
  `bubble-card` registered ~400ms into the document; **one explicit reload
  recovers fully (35 pop-ups)**. Resource registration itself is clean and fast
  every time.
- **Evidence — production (warm, 2026-06-07):** read-only diagnostic confirmed
  `bubble-card` registered (`/hacsfiles/Bubble-Card/bubble-card.js`, 200) and
  `use_bubble_drawers: true`; browser-console tile audit on a warm session:
  Lights view **19/19** actionable tiles carry `#bubble-`, room view **20/20**,
  non-actionable tiles correctly lack it. **Warm / steady-state sessions are
  unaffected.**
- **Affected population:** first-ever visit, new device, cleared cache,
  kiosk-after-cache-purge. **Zero field reports to date.**
- **Fix shape (recorded, NOT built):** *Option 1* — when `use_bubble_drawers` is
  true **AND** `bubble-card` is present in the lovelace resource list but not yet
  registered, `customElements.whenDefined('bubble-card')` → trigger **one**
  guarded re-generation so drawers appear without a manual reload. Must cover the
  overview **and** the per-view strategies (asymmetric timing); must be
  loop/flash-guarded; must **not** regress genuinely-not-installed users (the
  resource-list gate ensures `whenDefined` is never awaited for them). Medium
  regression risk (render timing).
- **Why deferred:** self-heals on any reload; steady-state users unaffected; zero
  reports; medium-risk render-timing change for a first-load-only wart. Revisit
  if a user reports it or when next touching the bubble emission code.
- **Linked latent race (same root, no separate F-number):** the `floorplan_view`
  gate (`src/oriel.ts`, `customElements.get('floorplan-card')` at `generate()`
  time) has the **identical** latent race — any F7 fix should treat both, and any
  reclassification covers both.

### F4 — ApexCharts sparkline renders invisible (0×0)  · severity: medium · USER-FACING · ✅ FIXED v4.17.1 (#114)

- **Where:** `src/cards/SparklineCard.ts` (the `use_apexcharts: true` render
  path).
- **Bug (root cause):** the apex render path bound config via the lit `.config=`
  **property**, but `apexcharts-card` (RomRider) has **no `set config()`
  accessor** — it configures only via its **`setConfig()` method**. The property
  bind was a silent no-op, so the delegate was never configured and rendered an
  empty **0×0** shadow, leaving the chart **invisible** to any user who enables
  `use_apexcharts`. (The earlier "missing `<ha-card>` wrapper" diagnosis was
  **wrong** — `apexcharts-card` renders its own `ha-card` once configured.)
- **Fix (shipped v4.17.1, #114):** configure the delegate imperatively via
  `setConfig()`, cache + reuse the element, and update `.hass` per render.
  Regression-guarded by `tests/cards/SparklineCard.test.ts` (required gate) +
  `tests/e2e-browser/sparkline-apex.spec.ts` (e2e — asserts a nonzero bounding
  box on the live demo).

### F2 — `localize()` miss-semantics return the key (root fix)  · severity: medium · ✅ FIXED v4.17.4 (#123)

- **Root fix shipped v4.17.4 (#123):** `localize()` now returns `''` on a miss
  (`src/utils/localize.ts:50-61`), so the `localize(key) || 'fallback'` idiom
  fires everywhere. Covered by `tests/utils/localize.test.ts` ("miss-semantics
  (F2-root)"), and the no-raw-key-in-DOM guarantee by
  `tests/e2e-browser/no-raw-localization-keys.spec.ts`. The notes below are the
  historical record of the bug and the interim v4.17.1 stopgap.
- **Symptom already fixed (v4.17.1, #114):** raw localization keys no longer leak
  into the rendered UI, and that's guarded by
  `tests/e2e-browser/no-raw-localization-keys.spec.ts`. The concrete leak (F1's
  missing `sections.routines`) is closed.
- **What had remained open (now closed):** the underlying `localize()`
  miss-semantics. On a missing key, `localize()` returned the key-string
  (truthy), so the `localize(...) || 'fallback'` idiom never fired. Fixed in
  v4.17.4 (#123): `src/utils/localize.ts` returns `''` on a miss.
- **Done:** a missing key yields the intended fallback (`''`), and the "no raw
  key in DOM" guarantee is enforced by the e2e guard above.

### F3 — custom-card schema field is `parsed_config`, not `card`/`config`  · severity: medium · ✅ FIXED v4.17.2 (#118)

- **Fix (shipped v4.17.2, #118):** `card` and `config` are accepted as
  render-time aliases for `parsed_config`, normalized once at strategy entry
  (`src/utils/normalize-custom.ts`, wired in `src/oriel.ts:208-209`), with
  precedence `parsed_config ?? card ?? config` so editor output always wins. An
  entry with none of the three now warns instead of failing silently. Covered by
  `tests/utils/normalize-custom.test.ts`.
- **Where:** `src/types/strategy.ts` (CustomCard schema).
- **Bug (historical):** the field was named `parsed_config`. YAML-direct users
  hand-writing the strategy reached for the natural `card:`/`config:`, which was
  ignored — the card **silently didn't render**. Editor-internal terminology had
  leaked into the user-facing contract.
- **Done:** a hand-written custom card using `card:`/`config:` renders, and an
  entry with no config surfaces a `[oriel]` warning instead of silence.

### F1 — `sections.routines` translation key missing  · severity: minor (i18n) · ✅ FIXED v4.17.1 (#114)

- **Where:** `src/translations/en.json`, `src/translations/de.json`.
- **Bug:** `sections.routines` was absent, so the Routines section header rendered
  the literal key string instead of "Routines". (Only *visible* because F2
  swallowed the fallback.)
- **Fix (shipped v4.17.1, #114):** added `sections.routines` to **both** locales
  (`en.json` → "Routines", `de.json` → "Routinen"); translation-lint enforces
  parity. The Routines header now renders its translated label in all shipped
  locales.

---

## Enhancement (not a defect)

### F6 — no knob to scope bubble-drawer pop-up emission  · enhancement

- **Where:** bubble-drawer emission path, active under `use_bubble_drawers: true`.
- **Observation:** oriel emits pop-ups for **all** actionable entities (35 in the
  demo) with no way to scope (e.g. favorites-only). Heavy DOM on entity-rich
  homes. Not a bug — by design — but worth a scoping option or a doc note about
  the cost.
- **Resolved 2026-12-12** by the second option: the trade-off is now recorded in
  the README ("Bubble Card drawers, and their cost"), which is what this entry
  said would close it. A scoping knob stays unshipped because the useful scope
  (favorites? by area? by domain?) is a product decision, and a knob nobody asked
  for is worse than a documented cost.

---

## Not an issue (recorded so it isn't rediscovered)

- **F5 — "bubble-card elements not emitted" was a test artifact.** An early DOM
  walk reported 0 emitted; a clean re-test found all 35. The walker bailed at a
  shadow-DOM boundary. **No oriel bug.** Lesson for the e2e suite: verify the DOM
  walker pierces shadow roots before concluding non-emission. Full context:
  `ha-demo-harness/FINDINGS.md`.

- **Test-coverage gap — `bubble-tile-tap-action.spec.ts` silently skips on the
  demo. ✅ FIXED in #125.** `tests/e2e-browser/bubble-tile-tap-action.spec.ts`
  gated on a precondition reading `panel.lovelace.config.strategy.use_bubble_drawers`,
  but on a *rendered* demo the panel config is already **expanded** to
  `{ title, views }` (no `strategy` key), so the precondition was always false and
  the spec **skipped** rather than ran — coverage masquerading as a pass.
  **Not a product bug.** Resolved in **PR #125**: the spec now detects bubble
  state from the *expanded* config (`card_type: 'pop-up'`) and runs via a
  reload-after-registration flow (mirroring the F6/Rung-0 spec), so it actually
  exercises a tap-action → `#bubble-` hash navigation instead of skipping.
  Surfaced while building the F6/Rung-0 e2e.

- **GUI editor and `card:`/`config:` alias entries — preserved on save, not data
  loss.** After F3 (v4.17.2) made render-time accept the `card:`/`config:`
  aliases for `custom_cards`, the open question was whether saving via the GUI
  strategy editor *destroys* a hand-written alias entry. It does **not**:
  verified stored → loaded (`setConfig`) → emitted (`config-changed`)
  byte-identical through the real (minified) `oriel-editor` — the save serializer
  (`_fireConfigChanged`) shallow-copies entries and retains unknown keys, so
  `card:`/`config:` survive a round-trip intact. **Not a product bug.** The only
  gap is cosmetic: the YAML textarea binds `card.yaml`, so an alias entry (which
  has no `yaml` field) renders an **empty** box — the content is preserved but
  not *displayed* or *editable* in the GUI. Editor-backfill (hydrate
  `yaml`/`parsed_config` from the alias on load so it shows + edits) is therefore
  **deferred polish**, not a fix: no ecosystem precedent (peer strategies ship no
  GUI editors) and zero demand (no issues/discussions touch it). **Wake
  condition:** a user reports alias entries showing **empty in the editor** —
  that report revives the backfill as wanted work.
