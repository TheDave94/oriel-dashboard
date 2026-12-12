# D38 — New opt-in `cover_inverted_entities`

**State:** landed

## What changes

```yaml
cover_inverted_entities:
  - cover.garage
```

A listed cover is grouped, counted and judged by the *inverted* reading of its
state and position.

## Why

Upstream 17: some integrations report `closed` while the cover stands open, with
the position mirrored (0 % = open). Home Assistant passes the integration's word
through, and nothing in the frontend can tell which convention a device uses — so
a dashboard that groups covers puts the open garage under "closed", and the
security view calls it shut.

## Cost / what it does not do

It is opt-in per entity, because guessing is destructive: a wrong guess inverts
every cover whose hardware is fine. It affects what **Oriel decides** — the covers
view's grouping, the covers summary count, and the security view's open/closed
split. It cannot rewrite HA's own tile text, which renders the raw state; that is
the frontend's line to draw, and it is named here rather than papered over.
