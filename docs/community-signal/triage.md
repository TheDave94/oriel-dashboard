# Triage — the 101 `adopt-lite` rows, read by hand

The census left 101 rows rated `adopt-lite`. This file answers one question about them: **which
are genuinely new work, and which are instances of a mechanism we now have?**

The `adopt` list is complete (D1–D15). Nothing here is urgent; this is the map for whatever
comes next.

## How they sort

| Category | Rows | Meaning |
|---|---|---|
| instances of an existing mechanism | 55 | scoped exclusion, area context, opt-in layout variant, name handling |
| **closed by work already done** | 5 | the census was written before D1–D15 landed |
| translation | 9 | more locales; translator work, not code |
| **genuinely new** | 32 | the list below |

## Closed by what already shipped (5)

| # | Row | Closed by |
|---|---|---|
| 418 | badge candidates mirror the runtime | D3 — un-badging no longer hides the entity |
| 536 | nested cover groups | D15 |
| 546 | climate tiles do not regroup live | **not closed** — see below; area grouping (D14) is a different thing |
| 459 | switch summary card | D11 covers the *section*, the **summary card is still missing** |
| 544 | nested light groups collapsed by default | still open, small |

Two of those are half-done rather than done, which is exactly the sort of thing a triage pass is
for: the census says "adopt-lite", the code says "half of it shipped".

## Genuinely new, grouped by cost

**Small, self-contained (each its own delta, ~1 test file):**

| # | Row | Where it lands |
|---|---|---|
| 520 + 574 | clock size configurable (the pair is one feature) | overview clock tile |
| 516 + 579 | referenced views inherit their source icon | `oriel.ts` reference resolution |
| 544 | nested light groups collapsed by default | `LightsGroupCard` default |
| 443 | to-do tile hides completed entries | `TodosSection` pass-through |
| 428 | hide floors globally / wrong count | `group_by_floors` + counts |
| 472 | summary icon in dark themes | `SummaryCard` token |
| 535 | buttons on the dashboard | room view `misc` (button domain, currently unhandled) |
| 506 + 438 + 486 | garage-door / generic `opening` contacts as badges in rooms | classification tables |

**Medium (a mechanism we do not have yet):**

| # | Row | Why it is not a config key |
|---|---|---|
| 317 | per-room `custom_sections` | a second custom-content path scoped by area |
| 354 | collapse sections in the editor, remember state | editor persistence |
| 377 | move custom views between rooms | editor operation |
| 391 + 417 | summary views without their summary tile | view composition, not a toggle |
| 394 | conditional weather sensors | reuse the visibility engine inside a section |
| 414 | house-mode selector card | new card |
| 463 | banner/notification bar in view headers | new card |
| 514 | position within a target section (`top`/`bottom`) | custom-card ordering |
| 538 | custom badges in room views | extend the custom-content path |
| 543 | native section strategies | the audit's P2 item; largest single item left |

**Bugs rather than requests:**

| # | Row | Status |
|---|---|---|
| 546 | climate tiles do not regroup live | **open, real.** Our climate view buckets at `generate()` time; HA never re-runs it on state changes, so a thermostat that starts heating stays in "idle" until a reload. Lights and covers solve this with reactive group cards; climate has none. |
| 17 | cover state shown inverted for some hardware | needs a fixture to confirm |
| 21 | Better Thermostat entities treated as normal thermostats | integration detection |

## What this pass changes

Nothing by itself — it is a map. But three things fall out of it that the census could not say:

1. **Two rows are half-shipped** (459, 546) and would otherwise be reported as "done".
2. **Three pairs are one feature** (520+574, 516+579, 506+438+486), so the real count of new work
   is 32 rows ≈ 26 features.
3. **One real bug hides in the `adopt-lite` column** (546): climate grouping is static by
   construction, and no config key fixes that — it needs a reactive card like
   `LightsGroupCard`/`CoversGroupCard`.
