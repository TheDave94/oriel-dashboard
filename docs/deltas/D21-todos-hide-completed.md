# D21 — New opt-in `todos_hide_completed`

**State:** landed

## What changes

`todos_hide_completed: true` makes the to-do section's cards hide ticked-off
items. Off by default, so nothing changes for anyone who does not set it.

## Why

Upstream 443. The section emitted a bare `{type: 'todo-list', entity}`, so HA's
own `hide_completed` option was unreachable — a shopping list kept every
crossed-out item visible with no way to fold them away.

## Cost / what it does not do

The option is forwarded only when asked for, so an unset key produces the exact
card config the section produced before. It is HA's option, not ours: what counts
as completed, and how the list looks, stay HA's own behaviour.
