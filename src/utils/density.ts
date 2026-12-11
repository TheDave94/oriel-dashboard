// Forwarding a card-size preference to Oriel's own cards.
//
// The strategy config can pin cards to a `compact` or `comfortable`
// density. Cards emitted by the strategy forward that choice under a
// `density` key; when the config does not name one of those two
// values, no key is emitted at all and each card sizes itself from
// its rendered width instead. Home Assistant's built-in cards do not
// take this key, so callers apply these helpers only to Oriel cards.

import type { OrielConfig } from '../types/strategy';

export type DensityValue = 'compact' | 'comfortable';

/** The two config values Oriel cards understand. */
const FORWARDED_DENSITIES: readonly DensityValue[] = ['compact', 'comfortable'];

/**
 * The density to attach to an emitted Oriel card, or `undefined`
 * when the config does not ask for one of the recognised values.
 */
export function resolveDensity(config: OrielConfig | undefined): DensityValue | undefined {
  const requested = config?.dashboard_density;
  return requested !== undefined && FORWARDED_DENSITIES.includes(requested) ? requested : undefined;
}

/**
 * A fragment to spread into a card config: `{ density }` when a
 * density was resolved, otherwise an empty object.
 */
export function densityProp(config: OrielConfig | undefined): { density?: DensityValue } {
  const density = resolveDensity(config);
  return density === undefined ? {} : { density };
}
