# D30 — New opt-in `position` on a custom card

**State:** landed

## What changes

A custom card gains `position: top | bottom`. `top` places it directly under its
target section's heading, above that section's generated cards; `bottom` is the
default and behaves exactly as before. The editor's card tab gains a selector.

## Why

Upstream 514. A card aimed at a section always landed after the generated cards,
so "a note above the area cards" or "a shortcut above the covers" was impossible
without moving the card elsewhere.

## Cost / what it does not do

Unset means bottom, so no existing card moves — and clearing the setting in the
editor deletes the key rather than writing `position: bottom`. A top card is
inserted *after* the section's own heading cards, not at index 0: a card above
its own section title would read as belonging to the previous section.
