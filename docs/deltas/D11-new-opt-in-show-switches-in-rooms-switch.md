# D11 — New opt-in `show_switches_in_rooms`: switches and outlets get their own room section instead of being folded into `misc`

**State:** landed (in #259)

## What changes

New opt-in `show_switches_in_rooms`: switches and outlets get their own room section instead of being folded into `misc`.

## Why

Upstream 376/383/393 — the largest single theme in the census.

## Cost / what it does not do

Off by default; when on the switch moves out of `misc` rather than duplicating.
