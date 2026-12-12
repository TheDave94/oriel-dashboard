# D51 — A generate's snapshot is its own (audit P2.12, the actual fix)

**State:** landed

## What changes

`Registry.initialize(hass, config)` now **returns** the snapshot it resolved, and
`registryReaderFor(hass, config)` binds the reader to *that* snapshot instead of to
the current pointer. A reader also filters by the `hass` it was built for, not by
whatever the process saw last.

Nine view strategies collapsed their two-step `initialize` + `reader()` into the
single call; the two that never initialize (lights, covers) bind a reader to their
own `hass` and config.

## Why this was still wrong after D50

D50 removed the static *reads*. It did not remove the shared *pointer*: a view
could bind a reader from `current`, and a second generate running at the same time
could move `current` between the bind and the read.

That is the multi-dashboard case in one page — a dashboard plus its editor's live
preview, a room view generated while the dashboard is still generating, two
dashboards in one document. Two people in two browsers were never affected: each
browser has its own heap. The hazard was always *within one page*.

## Proof — three tests

Each reader resolves against the `hass` it was created for · a config-scoped
exclusion in one generate does not appear in the other · a room view generated for
home A still describes home A after home B generates.

## Cost / what it does not do

An **empty** config still inherits the previous one, deliberately: a view strategy
generating under a dashboard passes nothing and must keep the dashboard's
exclusions. That is why the isolation test passes two real configs — claiming more
would be claiming a behaviour change nobody asked for.

`Registry.current` remains, for the editor and the section-metric card, which exist
outside a generate. No generate reads it any more.
