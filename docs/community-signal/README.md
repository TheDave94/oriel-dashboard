# Community signal — full census of upstream, and what it means for Oriel

Oriel has few users of its own, so **upstream's issue and pull-request traffic is the best
available evidence of what the community wants and what breaks**. This directory holds a
census of *every* item in `TheRealSimon42/simon42-dashboard-strategy`, numbered 1–593.

## What is here

| File | Scope | Items |
|---|---|---|
| `audit-1-150.md` … `audit-451-593.md` | the full census, split into four ranges | 592 rows (#183 no longer exists upstream) |
| `bugs.md`, `features.md`, `prs.md` | the earlier July-onward pass, with per-item "why" | 105 issues, 189 PRs |
| `backlog.md` | the hand-verified shortlist, ranked with effort | 10 |

Read the census for coverage, `backlog.md` for what to do next. Where they disagree, the
census is newer but the backlog is the one whose rows I checked myself.

## Census totals

| verdict | count |
|---|---|
| `present` — Oriel already has it | 325 |
| `adopt` — missing, worth building | 29 |
| `adopt-lite` — missing, small or niche | 105 |
| `watch` — wait for our own user signal | 43 |
| `skip` — no user functionality | 106 |

`skip` is dominated by upstream chores: 26 version bumps, 13 dependency bumps, CI repairs and
release PRs. Recorded rather than deleted, so theme frequency is not mistaken for demand.

## The 29 `adopt` items, deduplicated by theme

| Theme | Items | What it is | Status |
|---|---|---|---|
| **Batteries** | 240, 272, 492, 508 | Area names on battery tiles; entity/device battery blocklist | absent |
| **Maintenance** | 395, 431, 485, 495 | Ignore list for unavailable entities/devices, with the "N ignored" hint | absent |
| **Covers** | 413, 460, 549, 584 | Batch open/stop/close in rooms; position-based "closed"; summary bucket | **partly shipped** — closed-threshold landed as D6 (#249) |
| **Switches & outlets** | 376, 383, 393 | Dedicated room section, summary tile, nav entry | absent as a *group*; tiles exist in `misc` |
| **Area cards** | 380, 386, 568 | `display_type: picture` from `area.picture`; user-picked shortcuts | absent |
| **Security** | 522, 523, 593 | `no_security` label; "verified safe" vs "cannot verify" | absent |
| **Names** | 540, 564 | User-given entity names without the device prefix on HA 2026.11+ | absent — Oriel bakes `friendly_name` |
| **Climate** | 467, 528 | Opt-in grouping of the climate view by area | absent |
| **Integrations** | 35, 102 | Waste-collection schedule surface | absent |
| **Views** | 545 | User-defined tab order (`views_order`) | absent |
| **Lighting** | 547 | Nest members of integration groups exposing `group_entries` | partial |

## What we have already taken from this material

| Item | Where |
|---|---|
| `publicPath` hard-coded to the HACS path (#552/#499 in `bugs.md`) | #238 |
| Radon sensors dropped silently (#464) | #241 |
| Un-badging hid an entity dashboard-wide (#416/#418) | #243 |
| Covers vanishing at 0 %/100 %; `unknown` uncounted (#481/#454/#474) | #245 |
| Sub-device areas not inherited (#475) | landed inside #248 |
| Cover closed-threshold (#549/#584) | #249 |

## How much to trust this

- **The census rows are model-generated verdicts, not measurements.** They were produced with
  `glm-5.3-flash` from titles and descriptions only — never upstream source or diffs, so the
  clean room holds. `present` verdicts were checked against Oriel's source by grep, which is
  why the `present` share (325/592) is high and plausible.
- **Earlier lanes were wrong twice** (switches "not supported at all"; radon's mechanism), and
  one lane ran in the wrong checkout before recovering. Treat any row as a lead.
- **The rows I have verified myself** are marked in `backlog.md`, and every fix shipped above
  passed the repo's gates, so the shipping record — not the census — is the trustworthy part.
- **Upstream's own numbers are not our demand.** A request with 12 votes on a 200-user project
  is a data point, not a mandate; items that only one home would use are `adopt-lite`/`watch`
  by design.
