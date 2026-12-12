# D19 — A referenced view inherits its source icon

**State:** landed

## What changes

A custom view that points at another dashboard (`ref_dashboard` + `ref_view`) now
takes that view's icon when the user gives none, instead of always showing
`mdi:card-text-outline`.

Precedence: the user's own `icon` → the source view's icon → the generic marker.

## Why

Upstream 516 and 579. Pointing Oriel at "my Map view" produced a tab that said
"Map view" with a placeholder icon, so several references were indistinguishable
in the tab bar.

## Cost / what it does not do

Title and path are still stripped from the source — those stay the user's, which
is the existing contract. Only the icon is inherited, and only as a fallback.
