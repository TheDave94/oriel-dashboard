# D41 — Overview blocks can be section strategies

**State:** landed, opt-in

## What changes

`overview_section_strategies: true` emits each single-section overview block
(weather, energy, plants, agenda, todos, persons, vacuums, maintenance, presence)
as a **section strategy** — `{ strategy: { type: 'custom:oriel-overview', section,
dashboardConfig } }` — instead of an inline section.

The element is also registered in `window.customStrategies` with
`strategyType: 'section'`, so it appears under **Automatic section** in HA's
section dialog, with a preview from `getStubConfig()`.

## Why

Audit P2.9. Oriel emitted dashboards and views only, so **a registry change
rebuilt whole views**. A section strategy gives HA one section as the rebuild
unit, and gives the user the same block as a pickable section in their own
dashboard.

## Cost / what it does not do

Off by default: it changes the generated shape, and a silent swap of every
overview section is not something to do behind a user's back. Blocks that would
not render (switched off, no entities) are still dropped at generate time rather
than emitted as an empty slot — the section is built first and only replaced when
it exists. `areas` stays inline because it emits one section per floor, and
`overview`/`custom_cards` because they decide the view's identity and where orphan
cards land.

The section body is not duplicated: `buildOverviewSection` is the same function
the view calls, so a rebuilt section cannot drift from the one it replaced.
