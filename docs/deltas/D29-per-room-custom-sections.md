# D29 — Per-room custom sections: already there, now proven

**State:** closed as already shipped

## The row

Upstream 317 asked for `custom_sections` scoped to a single room.

## What already existed

`areas_options.<area>.room_view_overrides.sections` is a per-room section list,
with an editor YAML box and an `append_default` switch. It is the same feature
under a different name, and more general: the sections are raw Lovelace section
configs, so they are not limited to what `custom_sections` can express.

## What landed

`tests/views/per-room-custom-sections.test.ts` — four assertions pinning the
scoping: it lands in the configured room, appends by default, replaces the
generated sections when `append_default: false`, and never leaks into another
room. The mechanism had no such test; that is the gap the census row was really
pointing at.
