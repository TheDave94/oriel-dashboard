# D45 — The registry snapshot is one object, swapped atomically

**State:** landed (first slice of audit P2.12)

## What changes

The fourteen static fields the registry index lived in are now one
`RegistrySnapshot` object. A rebuild assembles it locally and assigns it in a
single step; `Registry.snapshot` exposes it read-only.

## Why

Audit P2.12. A rebuild wrote its fields one after another, so a reader between two
writes saw a snapshot whose entity list was new and whose area index was not —
a state that never existed in the home. It also meant nothing could *hold* the
registries it generated from; every reader had to ask the class again later, which
is what keeps the singleton in place.

## Cost / what it does not do

The public static API is unchanged, so no builder had to change and the behaviour
is identical by construction — five assertions pin the parts that matter: a
rebuild replaces the object rather than patching it, an unchanged registry keeps
the same object, a held old snapshot stays coherent, and reset returns to the empty
one.

It does **not** yet thread the snapshot through the builders. That is the rest of
P2.12: the snapshot is now the thing to pass, where before there was nothing to
pass.
