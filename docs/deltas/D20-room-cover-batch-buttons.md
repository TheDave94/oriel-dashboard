# D20 — Batch open / stop / close on room cover headings

**State:** landed

## What changes

In a room view, the covers, curtains and windows sections get three buttons on
their heading — open all, stop, close all — acting on that section's entities.

## Why

Upstream 413 (a request) and 420 (the closed PR that shows the shape). The covers
*view* has had batch buttons on its group headings; a room that shows its blinds
as plain tiles had no way to move them together.

Stop is included because 420 added it and the existing covers-view groups never
had it — a blind halfway down is the state you most often want to interrupt.

## Cost / what it does not do

Nothing appears for a single cover: acting on one blind is what the tile already
does, so a batch button there is noise. The buttons target only the entities in
that heading, never the whole house, and they are native `perform-action`
buttons so services and state feedback come from HA itself.
