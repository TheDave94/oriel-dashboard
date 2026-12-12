# D37 — Editor sections fold, and remember being folded

**State:** landed

## What changes

Every top-level block in the settings editor gets a chevron in its title. Clicking
the title folds the block away; the folded set is remembered in
`localStorage['oriel-editor-collapsed-sections']` and restored next time.

## Why

Upstream 354. The editor is a stack of fourteen blocks with no way to fold one
away, so reaching the tab you actually wanted meant scrolling past everything you
did not.

## Cost / what it does not do

The fold handle is added **after render**, in one pass over `.card-config >
.section`, rather than in each of the twenty tab files — one implementation, and a
new tab gets folding without knowing about it. A title that already holds a
control (the custom-content rows have Remove buttons) is left alone, because that
is a header bar, not a fold handle.

Folding is presentation only: nothing in the config changes, and a folded section
still contributes its values. If storage is unavailable the fold works for the
session and is simply not remembered.
