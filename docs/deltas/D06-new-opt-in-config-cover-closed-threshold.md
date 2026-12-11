# D6 — New opt-in config `cover_closed_threshold`

**State:** landed

## What changes

New opt-in config `cover_closed_threshold` (percent): a cover at or below that position counts as closed in the covers groups. Default 0 = previous behaviour.

## Why

Upstream 549: shutters that stop a few percent short read as open forever.

## Cost / what it does not do

Only affects someone who sets it. A moving cover is never reclassified, so the boundary fix from D4 still holds.
