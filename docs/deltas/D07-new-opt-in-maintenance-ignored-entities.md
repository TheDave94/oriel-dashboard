# D7 — New opt-in `maintenance_ignored_entities` / `maintenance_ignored_devices`: updates on deliberately-off devices can be kept out of the maintenance row

**State:** landed

## What changes

New opt-in `maintenance_ignored_entities` / `maintenance_ignored_devices`: updates on deliberately-off devices can be kept out of the maintenance row.

## Why

Upstream 395/431/485: an update on a camera behind a switch, or a seasonal device, can never be taken, so the row becomes a permanent false alarm.

## Cost / what it does not do

Only affects someone who sets it; with nothing configured the row is byte-identical. Ignoring every pending update returns no section at all, as an empty row would.
