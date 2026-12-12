# D43 — The voice FAB uses the view's native footer

**State:** landed

## What changes

`show_voice_fab: true` now emits the card as the view's `footer` instead of
appending a full-width grid row to the sections.

## Why

Audit P1.6. A grid row at the end of the sections scrolls away with everything
else; HA's sections view has a **footer**, one card that stays above the scrolling
content until you reach the bottom. That is the affordance the FAB was imitating
with a row and a `rows: 0` hint.

## Cost / what it does not do

The card itself is unchanged — same element, same behaviour — so nothing about the
FAB depends on this. The view gains one key and loses one section, which is also
one fewer lazy-mount wrapper on a view that has many. The sticky-lock affordance
stays where it is: it is a tile *feature* inside the room-mode tile, not a card
that could move to a footer.
