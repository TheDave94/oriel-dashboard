# D5 — Device-area resolution walks the `via_device_id` chain, so entities on sub-devices

**State:** landed

## What changes

Device-area resolution walks the `via_device_id` chain, so entities on sub-devices (a plug behind a hub, a sensor behind a bridge) join the area assigned to the device they hang off.

## Why

Upstream 475: only the direct parent device was consulted, so those entities had no area and dropped out of room views, area cards and grouped lists even though the user had assigned the parent.

## Cost / what it does not do

Entities that previously had no room now appear in one. A device chain that loops is walked once and then stops rather than being trusted.
