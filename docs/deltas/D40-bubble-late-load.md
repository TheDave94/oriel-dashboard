# D40 — F7: a bubble-card that loads after the dashboard generated

**State:** landed, opt-in

## What changes

`bubble_reload_on_late_load: true` makes Oriel wait for a `bubble-card` that is
still loading and then reload the page **once per session**, which is the reload
the user was doing by hand. A `sessionStorage` flag makes a second automatic pass
impossible.

## Why it is opt-in

The first version reloaded whenever drawers were requested, and the strict-CSP
browser test proved why that is wrong: a plugin arriving mid-session would reload
a page somebody is using — and any automated run with it. A surprise reload is a
worse default than a missing drawer on a first visit, and the missing drawer has a
visible console line explaining itself (shipped earlier).

So: off by default, one line to turn on, and the console says which path was taken
either way.

## Cost / what it does not do

A reload is a visible act, so it is bounded four ways: only when the dashboard
asked for drawers, only when this key is on, only when the element was genuinely
absent at generate time, and only once per browser session. If storage is
unavailable the reload does not happen at all — without the one-shot flag it could
loop, and a loop is worse than the bug.

It cannot be verified against a cold-cache Home Assistant from here; the guard
logic is unit-tested (one reload, never twice, never on an unrelated element, no-op
when already defined), and the live-instance check belongs with the estate's HA
test setup.
