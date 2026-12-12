# D27 — New opt-in `switches` summary tile

**State:** landed

## What changes

`show_switches_summary: true` adds a summary tile counting switches and plugs
that are on. It also appears in the editor's summary toggles and in
`summaries_order`.

## Why

Upstream 459, "neue Karte für Steckdosen Zusammenfassung". The switches *section*
shipped in D11, but there was no way to see at a glance how many were on.

## Cost / what it does not do

Off by default: most homes have switch entities that are indistinguishable from
each other, and a count of them would be noise. There is no switches view to link
to, so a tap opens the first switch that is on (`more-info`) rather than
navigating nowhere — the tile's `path` is empty on purpose.
