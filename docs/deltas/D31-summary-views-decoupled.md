# D31 — New opt-in `show_<kind>_view` for lights, covers, security, climate

**State:** landed

## What changes

Four keys, each letting that summary view exist without its summary tile:

```
show_light_view / show_covers_view / show_security_view / show_climate_view
```

## Why

Upstream 391 and 417. Only the batteries view could outlive its tile; the other
four were tied to the tile flag, so a dashboard without the lights tile had no
lights page at all — even though the page is useful on its own, particularly on a
wall panel reached by deep link.

## Cost / what it does not do

Default follows the tile, exactly as before. Setting one of these `false` while
the tile is on is deliberately ignored: the tile's tap target would be a dead
link. The keys only ever *add* a page, never remove one somebody is using.
