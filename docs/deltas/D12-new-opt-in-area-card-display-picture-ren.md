# D12 — New opt-in `area_card_display: 'picture'` renders overview area cards with the picture already assigned to the area; areas without one stay compact

**State:** landed

## What changes

New opt-in `area_card_display: 'picture'` renders overview area cards with the picture already assigned to the area; areas without one stay compact.

## Why

Upstream 380/386: `display_type` was hardcoded to 'compact' and `area.picture` was never read.

## Cost / what it does not do

Off by default; a configured 'picture' falls back per area rather than blanking a card with no picture.
