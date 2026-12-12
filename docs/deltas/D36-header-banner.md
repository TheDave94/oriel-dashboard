# D36 — New opt-in `header_banner`

**State:** landed

## What changes

```yaml
header_banner:
  text: Guests this weekend
  visibility: { entity: input_boolean.guests }
```

A single line at the top of **every** generated view.

## Why

Upstream 463. Oriel had entity-watched safety banners (`notification_triggers`)
on the overview only. There was no way to show a plain line — "Guests this
weekend", "Heating off for the summer" — anywhere, and no way to show anything on
a room view at all.

## Cost / what it does not do

The bar is not a notification: it watches nothing, fires nothing, and has no
severity. Its optional `visibility` rule is the same vocabulary sections use, so
it can be seasonal or tied to a helper. No text means no bar, so an untouched
config is unchanged. It applies to every view by design — a banner on one view is
what a custom card already does.

The editor's notification tab gained the three fields (text, condition entity,
condition state), and clearing them deletes the key.
