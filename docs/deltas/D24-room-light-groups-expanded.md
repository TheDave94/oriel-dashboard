# D24 — Room light groups honour `light_groups_default_expanded`

**State:** landed

## What changes

A room view's lights card now reads `light_groups_default_expanded`, the key the
lights view has always read. Set it to `false` and nested light groups start
collapsed in rooms too.

## Why

Upstream 544 asked for nested light groups to start collapsed in room views. The
room view hardcoded `default_expanded: true`, so the existing key worked in the
lights view and silently did nothing in a room. The inconsistency is the defect;
the default is a preference.

## Cost / what it does not do

The default stays expanded, so no dashboard changes unless it asks to. A user who
wants the upstream behaviour sets the key they already have, rather than a new
room-specific one. Unset and `true` behave identically, as before.
