# D18 — New opt-in `clock_size`

**State:** landed

## What changes

The overview clock can be `small` (default, unchanged), `medium` or `large`.

## Why

Upstream 520 and 574, two independent requests for the same thing: the clock card
was emitted with `clock_size: 'small'` hardcoded, and on a wall panel that is the
element people read from across the room.

## Cost / what it does not do

Nothing changes unless asked. An unrecognised value falls back to `small` rather
than being passed to HA, so a typo cannot blank the card. It does not affect the
date card or the `show_clock_card` toggle, which keep their own behaviour.
