# D25 — Hiding an area's entities removes them from the counts

**State:** landed (documentation + proof; no behaviour change)

## The report

Upstream 428: "Etagen global ausblenden / Anzahl falsch berechnet" — 38 covers
counted where 18 existed.

## The decision

Home Assistant's area registry has no `hidden` flag. An integration that "hides"
a floor does so in its own state, and there is nothing in the registry for Oriel
to honour — so an area-level hide cannot be implemented honestly, and inventing
`hidden_areas` would be a second, parallel truth beside HA's own.

The mechanism that already exists and works everywhere is entity-level
exclusion: `areas_options.<area>.groups_options.<domain>.hidden`, or the
`no_dboard` label. Both are applied in the Registry's single exclusion pipeline
and consumed by every view *and* by the summary tiles, so the count cannot read a
wider list than the page it links to.

The second half of the report — empty floor headings — was already suppressed.

## What landed

- `tests/registry/hidden-area-counting.test.ts`: three assertions pinning that
  labelled entities, config-hidden entities, and the room view all resolve to the
  same visible list.
- A README section telling users which lever to pull, since "hide the area" is
  not one that exists.
