# D44 — New opt-in `section_theme` / `section_background`

**State:** landed

## What changes

```yaml
section_theme:
  weather: dark
section_background:
  weather: linear-gradient(#300, #000)
```

Keyed by SectionKey, applied to that section and nothing else.

## Why

Audit P1.5. Sections came out as `{ type: 'grid', cards }` and nothing else, so a
block that should stand out — an alert, the security summary — needed a custom card
to do it. HA supports `theme` and `background` on a section itself.

## Cost / what it does not do

Both values are passed to HA untouched: a theme name is HA's own, and a background
is whatever HA accepts (a colour/gradient string or an image object). Oriel does
not validate or reinterpret either, because a second opinion about what a valid
theme name is would only be a way to be wrong.

Unset means unchanged, so no existing dashboard moves. A key naming no section is
ignored rather than creating one.
