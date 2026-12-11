# D8 — The security summary tile distinguishes "verified" from "cannot verify": with zero unsafe entities but one or more monitored entities unreadable, it shows a grey "Cannot verify" instead of green "Everything secure"

**State:** landed

## What changes

The security summary tile distinguishes "verified" from "cannot verify": with zero unsafe entities but one or more monitored entities unreadable, it shows a grey "Cannot verify" instead of green "Everything secure".

## Why

Upstream 593: a false all-clear on a safety surface is the worst failure mode; unavailable contacts were silently treated as safe.

## Cost / what it does not do

A tile that used to claim safety while blind now says so. A real unsafe entity still wins (yellow count), so nothing is downgraded to grey that previously had a real finding.
