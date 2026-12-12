// ====================================================================
// Tests — garage doors and generic openings as room badges
// ====================================================================
// Upstream 438, 486 and 506, three reports of one omission: `opening` and
// `garage_door` contacts drove the area cards and the security view, but were
// absent from the room-badge classes — so a garage you can see on the security
// page could not tell you, in its own room, that it was open.
// ====================================================================

import { describe, it, expect } from 'vitest';

import {
  BADGE_COLOR_MAP,
  isBadgeCandidate,
  isDefaultShowName,
} from '../../src/utils/badge-utils';

describe('opening and garage_door badges', () => {
  it('are badge candidates', () => {
    expect(isBadgeCandidate('binary_sensor', 'opening', undefined, 'binary_sensor.x')).toBe(true);
    expect(isBadgeCandidate('binary_sensor', 'garage_door', undefined, 'binary_sensor.x')).toBe(true);
  });

  it('are coloured like the other contacts', () => {
    expect(BADGE_COLOR_MAP.opening).toBe(BADGE_COLOR_MAP.door);
    expect(BADGE_COLOR_MAP.garage_door).toBe(BADGE_COLOR_MAP.door);
  });

  it('show their name by default, like door and window contacts', () => {
    expect(isDefaultShowName('opening')).toBe(true);
    expect(isDefaultShowName('garage_door')).toBe(true);
  });

  it('did not drag unrelated binary sensors in with them', () => {
    expect(isBadgeCandidate('binary_sensor', 'moisture', undefined, 'binary_sensor.x')).toBe(false);
    expect(isBadgeCandidate('binary_sensor', undefined, undefined, 'binary_sensor.x')).toBe(false);
  });
});
