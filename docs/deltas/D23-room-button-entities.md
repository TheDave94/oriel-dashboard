# D23 — `button` and `input_button` entities appear in room views

**State:** landed

## What changes

A `button` or `input_button` assigned to an area renders as a tile in that room's
misc group, and the editor's per-area entity picker gains a **Buttons** group so
they can be hidden or ordered like every other domain.

## Why

Upstream 535. A button has no state to control, so it had no domain block at all
and was invisible in the room it belonged to — "start the coffee machine" or
"cycle the irrigation" had to live on a hand-built card.

## Cost / what it does not do

The tile carries no feature: the whole tile is the press, which is exactly how a
button entity behaves, and no `state_content` is attached because a button has no
meaningful state beyond when it was last actioned. Buttons ride in misc rather
than getting their own section, so no existing section order changes.
