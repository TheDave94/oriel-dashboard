# D15 — New opt-in `nested_cover_groups`

**State:** landed

## What changes

With `nested_cover_groups: true`, the covers view keeps a cover group's members directly after their parent instead of wherever the state sort puts them. Off by default: the flat order is what every existing dashboard shows.

## Why

Upstream 536. A cover group (a HA group helper, or an integration group) exposes its members through its own `entity_id` attribute. Flat sorting scatters them, so a group and its members read as unrelated covers.

Only members **already selected** by the group's own rules are nested — an unavailable or class-filtered member is not resurrected, so nesting never overrides the group filter. Membership cycles are walked once.

## Cost / what it does not do

Off by default, so nothing changes unless asked. Nesting reorders, it does not filter: every id present before is present after (asserted). It does not add indentation or collapse/expand — that is a rendering change nobody asked for yet.
