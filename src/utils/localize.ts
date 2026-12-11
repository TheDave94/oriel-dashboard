// String lookup for the strategy's generated labels.
//
// The catalogue is loaded once from `hass` (see `setupLocalize`) and
// keys are dotted paths into the language JSON files — `views.lights`
// reads the `lights` leaf under `views`.
//
// A missing key resolves to the empty string, never to the key itself
// and never to a placeholder. That is deliberate and load-bearing:
// callers write `localize(key) || 'their default'`, and only an empty
// (falsy) miss lets that fallback fire instead of leaking a raw key
// into the dashboard (the F2-root contract the tests pin). Callers
// that want a specific fallback supply it themselves.
//
// Falling back happens per key: an unknown language, or a key absent
// in the active language, is retried against English before giving
// up with `''`.
//
// Language catalogues are imported explicitly rather than discovered
// at runtime because the production build (webpack) and the test
// runner (vitest on Vite) share no glob mechanism — `require.context`
// and `import.meta.glob` each exist in only one of them. The price is
// two lines per added language: drop `src/translations/<lang>.json`
// (mirroring `en.json`) and add its import plus catalogue entry
// below. `scripts/lint-translations.mjs` checks every JSON file in
// that directory against `en.json`, so the catalogue and the
// directory cannot silently drift apart.

import * as de from '../translations/de.json';
import * as en from '../translations/en.json';
import type { HomeAssistant } from '../types/homeassistant';

const LANGUAGE_CATALOGUES: Record<string, unknown> = { de, en };
const FALLBACK_LANGUAGE = 'en';

/** Language chosen by the last `setupLocalize` call; `null` until then. */
let activeLanguage: string | null = null;

/**
 * Walk `catalogue` along the dotted `key` and return whatever leaf
 * is found. Any missing intermediate segment (including a catalogue
 * that does not exist at all) yields `undefined` instead of throwing.
 */
function lookupKey(catalogue: unknown, key: string): unknown {
  let node: unknown = catalogue;
  try {
    for (const segment of key.split('.')) {
      node = (node as Record<string, unknown>)[segment];
    }
  } catch {
    return undefined;
  }
  return node;
}

/**
 * Point the lookup at `hass`'s language: `locale.language` when
 * present, then the top-level `language`, then English. Safe to
 * call repeatedly — later calls (cards that receive a `hass` before
 * the strategy ran) simply re-point the active language.
 */
export function setupLocalize(hass?: HomeAssistant): void {
  activeLanguage = hass?.locale?.language ?? hass?.language ?? FALLBACK_LANGUAGE;
}

/**
 * Translate a dotted key in the active language, falling back to
 * English and finally to `''`. Before `setupLocalize` has run there
 * is no active language, so every key is a miss and returns `''`.
 */
export function localize(key: string): string {
  if (activeLanguage === null) return '';
  const translated =
    lookupKey(LANGUAGE_CATALOGUES[activeLanguage], key) ?? lookupKey(LANGUAGE_CATALOGUES[FALLBACK_LANGUAGE], key);
  return (translated ?? '') as string;
}
