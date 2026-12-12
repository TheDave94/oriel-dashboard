# D34 — A weather sensor row can carry a visibility rule

**State:** landed

## What changes

Each entry in `weather_sensors` accepts the same `visibility` vocabulary the rest
of Oriel uses — entity/state, role, time window, mode, `any`/`all`:

```yaml
weather_sensors:
  - entity: binary_sensor.rain
    icon: mdi:weather-pouring
    visibility: { entity: binary_sensor.rain }
```

## Why

Upstream 394. The extra sensors rendered as one markdown row, always: a "rain
today" reading sat on the card through a dry week, and a heating-flow reading
showed in summer.

## Cost / what it does not do

Unset means always shown, so nothing changes for an existing config. Without a
`hass` object there is nothing to evaluate, and the row stays — visibility is a
refinement, never a reason to drop data. The editor exposes the common case (an
entity and a state); the composable rule stays available in YAML.
