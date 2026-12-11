# D10 — New `no_security` entity label: keeps an entity out of the security view and its summary, and nothing else

**State:** landed

## What changes

New `no_security` entity label: keeps an entity out of the security view and its summary, and nothing else.

## Why

Upstream 522/523: the only existing lever was `no_dboard`, which removes the entity from the whole dashboard — too blunt for a test rig or a spare contact.

## Cost / what it does not do

An entity labelled `no_security` disappears from the security count and list while keeping its room, its tiles and its history. `no_dboard` still means everywhere.
