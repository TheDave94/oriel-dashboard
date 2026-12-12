# D35 — New opt-in `show_house_mode_card`

**State:** landed

## What changes

`show_house_mode_card: true` puts the house-mode `input_select` on the overview as
a dropdown tile. The editor's mode-order tab gets the checkbox beside the modes.

## Why

Upstream 414. `house_mode_entity` produced a header badge: it *showed* the current
mode and could not change it. The request was the selector, an
`input_select` dropdown on the dashboard.

## Cost / what it does not do

Off by default, so no existing dashboard changes. It renders only when
`house_mode_entity` names an entity that exists — a missing helper produces no
tile rather than an empty one. The dropdown is HA's own tile feature
(`select-options`), so the option list stays the helper's and Oriel does not
duplicate it. The header badge keeps working either way.
