# D4 — Covers no longer vanish at the grouping boundaries: opening at 0 % joins the open group, closing at 100 % joins closed, and state `unknown` is listed under closed

**State:** landed

## What changes

Covers no longer vanish at the grouping boundaries: opening at 0 % joins the open group, closing at 100 % joins closed, and state `unknown` is listed under closed.

## Why

Upstream 481/454/474: with `show_partially_open` on, a moving cover matched neither group while in transit, and `unknown` matched nothing — invisible and uncounted.

## Cost / what it does not do

A cover briefly missing mid-travel now shows; an unknown-state cover appears among the closed ones, where its tile still reports unknown. `unavailable` stays out.
