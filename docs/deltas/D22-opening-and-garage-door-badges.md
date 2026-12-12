# D22 — Garage doors and generic openings earn room badges

**State:** landed

## What changes

`binary_sensor` entities with `device_class: garage_door` or `opening` are now
room-badge candidates, coloured like door/window contacts (teal) and showing
their name by default.

## Why

Upstream 438, 486 and 506 — three reports of one omission. Both classes already
drove the area cards and the security view, so a garage door showed up on the
security page but could not tell you, in its own room, that it was open.

## Cost / what it does not do

Nothing else moves: the classes are added to an explicit set, so no other binary
sensor starts appearing by accident (asserted). Name-by-default matches door and
window, because a room can have several contacts and an unlabelled teal badge
says nothing.
