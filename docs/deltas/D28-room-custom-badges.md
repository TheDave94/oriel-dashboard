# D28 — `custom_badges` can be aimed at a room

**State:** landed

## What changes

A custom badge gains `target_area`. When set, the badge renders in that room's
header instead of the dashboard header. The editor's Custom badges tab gains an
area selector per badge.

## Why

Upstream 538. `custom_badges` only ever landed in the dashboard header, but a
badge is often about one room — a garage door, a humidity probe, a pump switch —
and there was no way to put it where it belongs.

## Cost / what it does not do

Unset means the dashboard header, exactly as before: no existing badge moves. Room
badges are appended after the auto-detected ones, so a curated badge is never
pushed out of the header by the sensors the room happens to have. An entry whose
YAML never parsed is skipped rather than rendered as a broken badge.
