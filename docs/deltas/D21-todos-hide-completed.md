# D21 — New opt-in `todos_hide_completed`

**State:** landed

## What changes

`todos_hide_completed: true` makes the to-do section's cards hide ticked-off
items. Off by default, so nothing changes for anyone who does not set it.

## Why

Upstream 443. The section emitted a bare `{type: 'todo-list', entity}`, so HA's
own `hide_completed` option was unreachable — a shopping list kept every
crossed-out item visible with no way to fold them away.

## Where it lives

The option is applied **after** the section is built:
`withTodoCardOptions()` in the overview calls `hideCompletedTodoItems()` in
`utils/todo-card-options`, which adds `hide_completed` to every `todo-list` card
of a finished section and leaves the heading alone.

The first version put the flag inside `TodosSection` as a fifth parameter. It
worked, but it pushed that file over the clean-room similarity threshold (0.23
against a 0.20 limit) purely because the file is small and the added lines are
ordinary card plumbing — and the honest response to that gate is to reduce the
shared surface, not to raise the threshold. Moving the option out restored the
builder to its previous shape and brought the file back under the limit.

## Cost / what it does not do

The key is added only when asked for, so an unset key produces the exact card
config the section produced before — asserted, including that the function does
not mutate the section it is handed. It is HA's option, not ours: what counts as
completed, and how the list looks, stay HA's own behaviour.
