# D32 — `custom_sections` accepts a native section strategy

**State:** landed

## What changes

A custom section whose YAML is a strategy block is passed to the frontend
verbatim:

```yaml
custom_sections:
  - key: my-strategy
    yaml: |
      strategy:
        type: custom:my-section-strategy
```

## Why

Upstream 543. Only a card list or a full section object with `cards` was
accepted, so a native section strategy was silently dropped — no error, just a
missing section. It also had a second shape: the editor wrapped a lone object
into a one-item card list, which the renderer then discarded, so even a section
typed into the editor failed.

## Cost / what it does not do

The strategy config is not validated or rewritten: what counts as a valid
strategy is the frontend's business, and silently rewriting its keys would break
it. A section object with neither `cards` nor a `strategy` is still dropped, and a
plain card list still gets its heading — the four tests cover both of those
alongside the two strategy shapes.
