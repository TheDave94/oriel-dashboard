# D42 — `section_visibility` rules that map 1:1 are handed to HA

**State:** landed

## What changes

A `section_visibility` entry of the shape `{entity, state}` is now emitted as HA's
own condition on the section:

```yaml
section_visibility:
  weather: { entity: input_boolean.show_weather, state: 'on' }
```

becomes `visibility: [{condition: 'state', entity: …, state: 'on'}]` on the
emitted section, and the section is no longer dropped at generate time.

## Why

Audit P1.7. Rules were always resolved while generating, so a section hidden by
one could only come back on a regenerate — the entity could flip all day and the
dashboard would not notice. HA can evaluate a state condition itself, live.

## Cost / what it does not do

Only the 1:1 shape is converted. A rule with a role, time window, mode or
`any`/`all` has no native equivalent and keeps the generate-time decision, because
half-converting it would change when it applies without saying so. Sections
without a rule are untouched, and a section that would not render at all (no
entities) is still dropped — visibility is about an existing section, not about
inventing one.
