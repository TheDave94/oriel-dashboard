# Backlog — community signal, verified against our code

The three lane files (`bugs.md`, `features.md`, `prs.md`) are machine reads of upstream's
title/description text with verdicts from a small model. **This file is the part that has
been checked by hand**: every item below was confirmed against Oriel's source before it was
ranked, and two lane claims were wrong when checked (noted per item).

Status vocabulary: `ABSENT` (grep found nothing), `PARTIAL` (some of it exists),
`PRESENT` (the lane was wrong).

## Ranked

| # | Item | Sources | Verified status | Effort | Where it lands |
|---|---|---|---|---|---|
| 1 | **Switches / outlets as a first-class group** — dedicated room section, summary tile, nav entry | feat 376, 393, 459; prs 383, 408, 418 | **PARTIAL.** Switches already render as tiles inside the room's `misc` section (`RoomViewStrategy.ts:775`), and area cards can show a switch count behind `show_switches_on_areas` (`AreasSection.ts:61`). There is **no** dedicated section, no summary card, no switch view. The lane's "no switches representation anywhere" was wrong. | M | new section builder + `SummaryCard` type + optional view |
| 2 | **Cover closed-threshold** — decide when a cover counts as closed by position, not by state | feat 549 | **ABSENT.** No `closed_threshold` in `src/`. Covers bucket on `state` plus `current_position` 0/100 boundaries. | S | `CoversGroupCard` grouping + one config key |
| 3 | **Area card pictures** — `display_type: picture` using the area's HA picture | prs 380, 386 | **ABSENT.** `area.picture` is never read (`AreaCard.ts`, `AreasSection.ts`). | S–M | `AreaCard` + one config key per area |
| 4 | **Maintenance ignore list** — exclude unavailable devices/entities from maintenance | prs 431, 485 | **ABSENT.** No `maintenance_ignored*` key. | S | `MaintenanceSection` + editor picker |
| 5 | **Cover batch controls** — open/stop/close all covers of a room or view | feat 413; prs 420 | **PARTIAL.** Individual tiles carry `cover-open-close`; the covers view groups by state but has no batch action. | S | `CoversGroupCard` header actions |
| 6 | **Quick actions on room cards** — lock/button entities as one-tap actions | feat 568 | **ABSENT.** No `button` domain handling and no quick-action surface. | M | room view header + editor |
| 7 | **Nested cover groups** | feat 536 | **PARTIAL.** Lights have `nested_light_groups`; covers only group by floor. | M | `CoversGroupCard` |
| 8 | **Badge picker parity** — editor candidates mirror the runtime, and un-badging stops hiding entities | prs 416, 418 | **PARTIAL — half fixed.** The dashboard-wide hiding half is D3 (#243). The editor still offers config/diagnostic candidates the runtime filters out. | S | `StrategyEditor` candidate list |
| 9 | **Scoped exclusions as one mechanism** — `no_security` label, battery exclude list, maintenance ignore list | feat 522, 492, 395 | **ABSENT** as a mechanism; item 4 is one instance of it. | M | label + list pattern, editor pickers |
| 10 | **Camera live-view dedup** — prefer the live camera over a per-device snapshot in de-dup | prs 382 | **UNVERIFIED** — needs the camera fixture to check; not ranked higher until then. | ? | `camera-companions` |

## What the lanes got wrong (so the next reader trusts this file, not them)

- **"Oriel has no switches representation anywhere"** — false: switches render as room tiles today. The gap is a *dedicated* group, not basic support.
- **Radon (#464)** — the mechanism was right, the detail was not: the report framed it as a missing `device_class`, but the common real-world shape is *no class at all*, only a `Bq/m³` unit. Both are handled now.
- The lanes' `adopt-lite` rows (36 features, 59 PRs, 11 bugs) are unverified leads by construction; several will collapse into items 1, 4 and 9 on inspection.

## Sequencing

1 and 2 are the highest ratio: item 1 is the most-requested theme in both lanes, item 2 is a
one-key fix for a complaint users can see. 4 and 9 are the same mechanism — build it once.
3 is cheap and visible. 5 and 8 are small corrections to things that already exist.

Deliberately not adopted: the 59 `adopt-lite` PR rows and 76 `skip` rows (`prs.md` §chores) —
release, dependency and CI churn is not functionality, and most of the rest would add config
surface for one home's preference.
