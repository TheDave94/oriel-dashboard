# D26 — The idle summary icon is legible in dark themes

**State:** landed

## What changes

An idle summary tile paints its icon in `--secondary-text-color` instead of
`--disabled-color`.

## Why

Upstream 472. `--disabled-color` is deliberately low-contrast, and on a dark
theme an idle tile — "Lights off", "Windows closed" — had an icon you could
barely see. Idle is a real state, not a disabled control, so it belongs in the
text palette.

## Cost / what it does not do

Active states keep their own colours, so an "on" tile is still orange/purple/etc.
Nothing else reads the disabled token in this card. A test pins that every
palette entry maps to a theme variable, so a future raw colour cannot slip in.
