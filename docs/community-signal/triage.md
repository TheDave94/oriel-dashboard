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

**Medium:** all six landed — 543 (D32), 377 (D33), 394 (D34), 414 (D35), 463 (D36),
354 (D37).

**Bugs rather than requests:**

| # | Row | Status |
|---|---|---|
| 546 | climate tiles do not regroup live | **closed by D16/D17.** |
| 17 | cover state shown inverted for some hardware | **blocked on evidence.** Needs one reporter's `device_class` and raw `state`/`current_position` for a cover that reads backwards. Oriel reads HA's own state; without knowing which attribute is inverted, an "invert" option would guess, and a wrong guess silently breaks everyone whose covers are fine. |
| 21 | Better Thermostat entities treated as normal thermostats | **blocked on evidence.** BT exposes an ordinary `climate` entity with no documented marker, so "detect BT" has no reliable predicate. What would settle it: whether the duplicate the reporter saw was BT + its underlying TRV (a de-duplication question, solvable) or something else. |
| F7 | bubble-card not registered at `generate()` time | **half-shipped.** The diagnostic landed (D-report: one console line naming F7). The guarded re-generation is the fix, and it cannot be verified without a cold-cache HA; shipping a rebuild loop unverified is worse than the reload. |

## What this pass changes

Nothing by itself — it is a map. What it established, and what has since been done with it:

1. **Three pairs are one feature** (520+574, 516+579, 506+438+486), so the real count of new work
   was 32 rows ≈ 26 features. Each pair shipped as one delta.
2. **Two rows were half-shipped** (459's tile, 546's reactive grouping) and would otherwise have
   been reported as done. Both are closed now: D27 and D16/D17.
3. **Two rows cannot be answered without one reporter's data** (17, 21). They stay open with what
   would settle them written down, rather than being guessed at — an invert flag for the wrong
   attribute breaks every dashboard whose covers are currently correct.
