# D14 — New opt-in `climate_group_by_area`

**State:** landed

## What changes

New opt-in `climate_group_by_area`: the climate view groups thermostats by area instead of by activity.

## Why

Upstream 467/528: activity buckets answer "what is running now" but not "which thermostat", and a house with several identically named ones becomes unreadable.

## Cost / what it does not do

Off by default, so the activity layout is unchanged. Entities with no area land in a trailing "No area" section rather than disappearing.
