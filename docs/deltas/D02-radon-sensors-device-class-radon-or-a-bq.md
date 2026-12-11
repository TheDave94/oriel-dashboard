# D2 — Radon sensors

**State:** landed

## What changes

Radon sensors (`device_class: radon`, or a `Bq/m³` / `pCi/L` unit on an unclassed sensor) now reach the room view as a badge and the editor's candidate list.

## Why

Upstream #464: they were dropped silently — no branch matched, so the entity vanished without a warning. Same "entity silently missing" class as four other reports.

## Cost / what it does not do

A purple badge may appear in rooms that previously showed nothing for that sensor. No other entity changes classification.
