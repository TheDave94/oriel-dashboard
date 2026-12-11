# D3 — `areas_options.<area>.groups_options.badges.hidden` no longer feeds the dashboard-wide hidden set; it only suppresses that room's badge

**State:** landed

## What changes

`areas_options.<area>.groups_options.badges.hidden` no longer feeds the dashboard-wide hidden set; it only suppresses that room's badge.

## Why

Upstream 416/418: un-badging an entity silently removed it from every view, because the registry folded all `groups_options.*.hidden` lists together and `badges` is not an entity group.

## Cost / what it does not do

An entity the user un-badged keeps its tiles and summary counts; a real entity group's hidden list still excludes everywhere.
