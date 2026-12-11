# Rewrite decisions — what may change, and what must not drift

## 1. The rule, corrected

The previous wording — "the corpus judges everything" — made the oracle a veto. It is not.
The oracle exists to catch **accidental drift**, not to protect **deliberate choices**.

Two kinds of slice, never mixed:

| Kind | Rule | Evidence in the commit |
|---|---|---|
| **Parity slice** | Output must be byte-identical for equivalent input | corpus unchanged |
| **Delta slice** | Output may change, and the change is named in §4 | corpus re-recorded, delta ID cited, old vs new excerpt in the PR |

A parity slice whose corpus shifts is a bug in that slice. A delta slice that re-records the
corpus *without* citing a delta ID is drift wearing a decision's clothes. That distinction is
the whole mechanism; without it, "question everything" and "match 4.30.0" both become excuses.

Deltas are enumerated in §4 with an ID (`D1`, `D2`, …). Each is a product decision with a
cost, a benefit and a rollback (revert the commit; the previous corpus is still in git).

## 2. What is genuinely on the table

Measured configuration surface today: **151 top-level keys, 51 of them `show_*` booleans**,
plus `hide_*` flags, `*_presentation` enums, per-area overrides and per-domain hidden lists.
A five-area house renders **14 views**.

That size is the real design question. Not "is the code clean" — it is — but "is this the right
product for someone who installs it and expects a dashboard".

## 3. Questions, with a recommendation for each

**Q1 — Should a domain be a view, or a section?**
A 14-view dashboard is a lot of top-level navigation for a small home. HA's sections view now
supports per-section visibility, themes, backgrounds and a sticky footer, so "one Home view
with domain sections" is technically possible where it was not when the layout was chosen.
*Recommendation: keep views.* Deep-linkable URLs and per-view navigation are worth more than
fewer entries in a sidebar, and mobile nav needs the granularity. But merge the two
system-health views (batteries + maintenance) into one — they answer the same question.

**Q2 — Keep 151 flat keys, or group them?**
`show_light_summary` next to `lights_sort_by` next to `light_favorite_entities` is three
different mental models in one namespace.
*Recommendation: group by section* — `sections.lights: { enabled, sort, favorites }` — with
defaults documented in one place. Cost: the editor is rewritten anyway. Benefit: the YAML in
the docs becomes readable, and "which keys apply to lights" stops being a grep.

**Q3 — Keep the custom cards?**
Thirteen cards, 137 KB of source. Native equivalents exist for two of them (area card,
possibly the section-height recorder once HA sizes sections itself).
*Recommendation: retire `oriel-area-card` and `oriel-section-metrics` if the native behaviour
holds; keep summary/sparkline/pollen/air-watch/zone-presence, which encode logic HA cannot
express. That is roughly 15 KB of bundle and one integration surface less.

**Q4 — What does a zero-config install look like?**
Today: everything on, every area becomes a room view.
*Recommendation: an opinionated default* — weather, summaries, areas, no room views until
there is more than one area — and a "make it mine" path from the editor. The current default
is a demo, not a decision.

**Q5 — Is the editor the product?**
4,547 lines, 24 % of code, and it is how nearly every option is reached. If Q2 lands, the
editor becomes mostly generated forms over a grouped schema — smaller and more consistent.
*Recommendation: rebuild it as schema-driven forms + three bespoke controls* (entity picker,
section order, live preview), instead of one hand-written control per option.

**Q6 — Naming.** `oriel-*` element names are fine and stable. No change.

**Q7 — i18n.** Values re-authored; numbers/dates move to `Intl` rather than string
concatenation; keep en/de as the shipped pair.

**Q8 — Extension API.** Keep `window.oriel.registerSection(...)`, but state its stability
contract (versioned, additive-only within a major) so third parties can rely on it.

## 4. Delta ledger

Filled in as deltas are decided. Empty until a slice proposes one; every entry needs a
commit, a reason, and the user-visible consequence.

| ID | Change | Why | Cost | State |
|---|---|---|---|---|
| **D1** | Every `en`/`de` string re-authored (323 en / 376 de values differ). Dashboard title `Dynamic Dashboard` → `Oriel dashboard`; heading labels made uniform. | Clean-room rule 3: inherited strings cannot be edited, only rewritten. | Section keys are derived from heading text, so keys like `Other Areas#0` become `Other areas#0` once; the measured-height store is keyed per view, so persisted measurements reset once. Six inherited test pins moved to the new copy (same intent). | landed, `3af2288` |
| **D2** | Radon sensors (`device_class: radon`, or a `Bq/m³` / `pCi/L` unit on an unclassed sensor) now reach the room view as a badge and the editor's candidate list. | Upstream #464: they were dropped silently — no branch matched, so the entity vanished without a warning. Same "entity silently missing" class as four other reports. | A purple badge may appear in rooms that previously showed nothing for that sensor. No other entity changes classification. | landed |
| **D3** | `areas_options.<area>.groups_options.badges.hidden` no longer feeds the dashboard-wide hidden set; it only suppresses that room's badge. | Upstream 416/418: un-badging an entity silently removed it from every view, because the registry folded all `groups_options.*.hidden` lists together and `badges` is not an entity group. | An entity the user un-badged keeps its tiles and summary counts; a real entity group's hidden list still excludes everywhere. | landed |
| **D4** | Covers no longer vanish at the grouping boundaries: opening at 0 % joins the open group, closing at 100 % joins closed, and state `unknown` is listed under closed. | Upstream 481/454/474: with `show_partially_open` on, a moving cover matched neither group while in transit, and `unknown` matched nothing — invisible and uncounted. | A cover briefly missing mid-travel now shows; an unknown-state cover appears among the closed ones, where its tile still reports unknown. `unavailable` stays out. | landed |
| **D5** | Device-area resolution walks the `via_device_id` chain, so entities on sub-devices (a plug behind a hub, a sensor behind a bridge) join the area assigned to the device they hang off. | Upstream 475: only the direct parent device was consulted, so those entities had no area and dropped out of room views, area cards and grouped lists even though the user had assigned the parent. | Entities that previously had no room now appear in one. A device chain that loops is walked once and then stops rather than being trusted. | landed |
| **D6** | New opt-in config `cover_closed_threshold` (percent): a cover at or below that position counts as closed in the covers groups. Default 0 = previous behaviour. | Upstream 549: shutters that stop a few percent short read as open forever. | Only affects someone who sets it. A moving cover is never reclassified, so the boundary fix from D4 still holds. | landed |
| **D7** | New opt-in `maintenance_ignored_entities` / `maintenance_ignored_devices`: updates on deliberately-off devices can be kept out of the maintenance row. | Upstream 395/431/485: an update on a camera behind a switch, or a seasonal device, can never be taken, so the row becomes a permanent false alarm. | Only affects someone who sets it; with nothing configured the row is byte-identical. Ignoring every pending update returns no section at all, as an empty row would. | landed |
| **D9** | New opt-in `battery_ignored_entities` / `battery_ignored_devices` remove entities from the batteries view and its summary only. | Upstream 492/508: the only existing way to drop a meaningless battery was to hide the entity everywhere, which costs its room, tiles and history. | Only affects someone who sets it. The entity keeps every other surface — asserted, because that is the whole point. | landed |
| **D10** | New `no_security` entity label: keeps an entity out of the security view and its summary, and nothing else. | Upstream 522/523: the only existing lever was `no_dboard`, which removes the entity from the whole dashboard — too blunt for a test rig or a spare contact. | An entity labelled `no_security` disappears from the security count and list while keeping its room, its tiles and its history. `no_dboard` still means everywhere. | landed |
| **D8** | The security summary tile distinguishes "verified" from "cannot verify": with zero unsafe entities but one or more monitored entities unreadable, it shows a grey "Cannot verify" instead of green "Everything secure". | Upstream 593: a false all-clear on a safety surface is the worst failure mode; unavailable contacts were silently treated as safe. | A tile that used to claim safety while blind now says so. A real unsafe entity still wins (yellow count), so nothing is downgraded to grey that previously had a real finding. | landed |
| **D11** | New opt-in `show_switches_in_rooms`: switches and outlets get their own room section instead of being folded into `misc`. | Upstream 376/383/393 — the largest single theme in the census; `switches` were tiles inside `misc`, mixed with fans, valves and sirens. | Off by default, so every existing room keeps its layout. When on, the switch moves (never duplicates) and `misc` keeps everything else. | landed |
| **D13** | New opt-in `views_order`: tab order of the generated views, by path. | Upstream 545 — the largest single navigation ask in the census; tab order was fixed by generation order. | Unset = generated order. Listed paths move to the front; everything else follows in generated order, so a stale or partial list cannot drop a view. | landed |
| **D11** | New opt-in `show_switches_in_rooms`: switches and outlets get their own room section instead of being folded into `misc`. | Upstream 376/383/393 — the largest single theme in the census. | Off by default; when on the switch moves out of `misc` rather than duplicating. | landed (in #259) |
| **D12** | New opt-in `area_card_display: 'picture'` renders overview area cards with the picture already assigned to the area; areas without one stay compact. | Upstream 380/386: `display_type` was hardcoded to 'compact' and `area.picture` was never read. | Off by default; a configured 'picture' falls back per area rather than blanking a card with no picture. | landed |

## 5. What I will not churn, and why

- **Section/view split as the rendering model.** It matches HA's own layout engine; replacing
  it would be novelty, not improvement.
- **Registry-driven discovery** (areas, devices, entities, labels) over hand-listed entities.
  This is the product's actual value.
- **Pure `generate(): (config, hass) → config`.** Testable, cacheable, and the reason the
  corpus works at all.
- **Tile-first card vocabulary** rather than bespoke rendering per domain.

Questioning everything does not mean changing everything: it means every change has to survive
being written down next to what it replaces.
