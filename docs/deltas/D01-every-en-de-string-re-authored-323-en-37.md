# D1 — Every `en`/`de` string re-authored

**State:** landed, `3af2288`

## What changes

Every `en`/`de` string re-authored (323 en / 376 de values differ). Dashboard title `Dynamic Dashboard` → `Oriel dashboard`; heading labels made uniform.

## Why

Clean-room rule 3: inherited strings cannot be edited, only rewritten.

## Cost / what it does not do

Section keys are derived from heading text, so keys like `Other Areas#0` become `Other areas#0` once; the measured-height store is keyed per view, so persisted measurements reset once. Six inherited test pins moved to the new copy (same intent).
