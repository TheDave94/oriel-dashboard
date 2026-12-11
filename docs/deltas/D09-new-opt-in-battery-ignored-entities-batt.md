# D9 — New opt-in `battery_ignored_entities` / `battery_ignored_devices` remove entities from the batteries view and its summary only

**State:** landed

## What changes

New opt-in `battery_ignored_entities` / `battery_ignored_devices` remove entities from the batteries view and its summary only.

## Why

Upstream 492/508: the only existing way to drop a meaningless battery was to hide the entity everywhere, which costs its room, tiles and history.

## Cost / what it does not do

Only affects someone who sets it. The entity keeps every other surface — asserted, because that is the whole point.
