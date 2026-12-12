# D33 — New opt-in `after_view` on a custom view

**State:** landed

## What changes

A custom view can name the view it follows:

```yaml
custom_views:
  - title: Living room notes
    path: living-notes
    after_view: living_room
```

## Why

Upstream 377, "Verschieben der Custom Views innerhalb der Räume". Custom views
could be reordered among themselves but always landed at the very end, so a view
about the living room could not sit beside the living room.

## Cost / what it does not do

Unset means the end, exactly as before — and so does an anchor that names no
view, so a stale key degrades to the old behaviour instead of hiding the view.
Several views aimed at the same anchor keep their declared order. The editor's
view tab gains the field, and clearing it deletes the key.
