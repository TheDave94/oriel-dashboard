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

## Closed (17 rows)

| # | Row | Closed by |
|---|---|---|
| 418 | badge candidates mirror the runtime | D3 — un-badging no longer hides the entity |
| 536 | nested cover groups | D15 |
| 546 | climate tiles do not regroup live | **D16/D17** — the reactive climate group card, on by default since D17 |
| 459 | switch summary card | D11 for the section, **D27** for the tile |
| 544 | nested light groups collapsed by default | **D24** |
| 520 + 574 | clock size configurable | **D18** |
| 516 + 579 | referenced views inherit their source icon | **D19** |
| 443 | to-do tile hides completed entries | **D21** |
| 428 | hide floors globally / wrong count | **D25** — entity-level exclusion documented and pinned |
| 472 | summary icon in dark themes | **D26** |
| 535 | buttons on the dashboard | **D23** |
| 506 + 438 + 486 | garage-door / generic `opening` contacts as badges | **D22** |
| 413 + 420 | cover batch buttons in room views | **D20** |
| 317 | per-room `custom_sections` | **D29** — `room_view_overrides.sections`, now tested |
| 538 | custom badges in room views | **D28** |
| 514 | position within a target section | **D30** |
| 391 + 417 | summary views without their summary tile | **D31** |

Every row above is closed by a shipped delta; the two that were half-done when this map was
written (459, 546) are named with the delta that finished them.

## Genuinely new, grouped by cost

**Small, self-contained:** every row in this bracket has landed (D18–D31); the
shipped list is the table above.

**Medium (a mechanism we do not have yet):**

| # | Row | Why it is not a config key |
|---|---|---|
| 354 | collapse sections in the editor, remember state | editor persistence |
| 377 | move custom views between rooms | editor operation |
| 394 | conditional weather sensors | reuse the visibility engine inside a section |
| 414 | house-mode selector card | new card |
| 463 | banner/notification bar in view headers | new card |
| 543 | native section strategies | the audit's P2 item; largest single item left |

**Bugs rather than requests:**

| # | Row | Status |
|---|---|---|
| 546 | climate tiles do not regroup live | **closed by D16/D17.** The reactive climate group card re-buckets on state change and is on by default; this row's old text claimed no such card existed, which was true when written and false by D16. |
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
