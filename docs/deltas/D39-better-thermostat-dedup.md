# D39 — One thermostat per room: Better Thermostat and its TRVs

**State:** landed

## What changes

A climate entity whose registry `platform` is `better_thermostat` keeps its place,
and the climate entities it drives are left out of the climate view, room climate
sections and the climate summary count.

## Why

Upstream 21, "Better Thermostat statt normaler Thermostate". Better Thermostat
wraps one or more TRVs plus a room sensor into one virtual climate entity, so a
dashboard that lists every climate entity shows the room two or three times: BT
plus each valve it already controls.

## How it is detected, and why that way

Two facts, both read rather than assumed:

1. **`platform` in the entity registry** names the integration. No name matching,
   no guessing from entity ids.
2. **BT's own state attributes** name the real TRVs. The scan accepts any
   attribute value (or nested value) that is a `climate.*` id, so it works
   whatever BT calls the key — and if the attributes name nothing, **nothing is
   removed**.

That restraint is the design: this runs against every dashboard, and a wrong
de-duplication hides a thermostat somebody uses. The BT entity itself is never in
the removal set.

## Cost / what it does not do

It does not hide the underlying TRVs from Home Assistant, other dashboards, or
Oriel's own entity pickers — only from the three generated surfaces that decide
what a room contains. A user who wants the valves visible can still add them as
custom cards.
