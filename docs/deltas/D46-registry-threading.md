# D46 — Section builders take a registry reader (audit P2.12, slice 2)

**State:** landed

## What changes

Six section builders — todos, persons, vacuums, plants, agenda, maintenance — no
longer import `Registry`. They take a `RegistryReader`: five lookups bound to one
snapshot.

```ts
createTodosSection(registry, hass, enabled, entities, hideHeading)
```

`Registry.snapshotReader(snapshot)` binds a reader to a snapshot you hold;
`Registry.reader()` binds one to whatever is current; `registryReaderFor(hass,
config)` initializes and hands one back in a single call, so a builder can never
receive a reader for a snapshot that was never built.

## Why

Audit P2.12. The point of the refactor is that a builder should be a function of
the data it was given, not of a global that a later generate can replace. Six
builders now are.

## Cost / what it does not do

The static getters stay, because twenty-odd other files still use them; the
migration is per-builder and each slice leaves no dual path *inside* the builders it
moved. The remaining builders need more than the reader — `AreasSection` and
`OverviewSection` also read `Registry.config`, so they need the config threaded too,
which is the next slice.

Behaviour is unchanged: the reader is a lookup on the same snapshot the statics
read, and the suite (899 tests) is the net.
