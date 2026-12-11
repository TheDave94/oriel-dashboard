# D13 — New opt-in `views_order`: tab order of the generated views, by path

**State:** landed

## What changes

New opt-in `views_order`: tab order of the generated views, by path.

## Why

Upstream 545 — the largest single navigation ask in the census; tab order was fixed by generation order.

## Cost / what it does not do

Unset = generated order. Listed paths move to the front; everything else follows in generated order, so a stale or partial list cannot drop a view.
