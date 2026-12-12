# D50 — Views and cards take the reader; the singleton is no longer read
# (audit P2.12, slice 6 — complete)

**State:** landed

## What changes

All eleven view strategies use `Registry.reader()` captured once per generate,
instead of static getters scattered through generate and its helpers. The five
cards take a reader **at the point of use**, because a card is constructed by
Home Assistant from its config, never handed one by us.

`Registry` is now touched in three ways only: `initialize` (the strategy entry
points), `reader()` / `snapshot` (callers binding to a snapshot), and
`initialized` (a status check). No code reads an index through a static getter any
more.

## Why the cards differ

A view runs inside our code, so it can capture one reader and pass it to helpers.
A card does not: HA instantiates it, sets `hass`, and asks it to render. The honest
shape there is to take the reader when you read — which after D45 is a *coherent*
object, not fourteen fields half-updated.

## Cost / what it does not do

`Registry.reader()` allocates a small object with five bound closures per call; the
cards call it once per method. If that ever shows up in a profile the fix is a
memoised reader per snapshot, not a return to statics.

The static getters still exist — the editor, the section-metric card and a few
tests use them — so this is not the removal of `Registry`, it is the removal of
every *content* read from it. Retiring the class itself is a separate question and
one that needs the per-generate context to be genuinely per-generate (two passing
readers at once), which no caller needs today.

## Proof

899 tests, tsc clean, corpus unchanged, attestation PASS, build green
(core 83/84 KB).
