// View-level grid sizing for section views.
//
// Separate from the per-card density in `./density`: a preset here
// says how HA's sections view lays its columns out. The strategy
// applies a preset to every generated view by setting the view's
// column cap and an inline style carrying HA's column-sizing CSS
// variables. `comfortable` sets neither, leaving HA's own defaults
// in charge; `compact` and `cozy` differ in the column cap, the
// minimum column width and the gaps.

import type { OrielConfig } from '../types/strategy';

export type DensityPreset = 'compact' | 'cozy' | 'comfortable';

export interface DensityPresetSpec {
  /** `max_columns` for HA's sections view; `undefined` keeps HA's default. */
  max_columns?: number;
  /** Inline style text for the view root; empty when nothing overrides HA. */
  inline_style: string;
}

/** Join `[custom-property, value]` pairs into `name: value;` declarations. */
function cssDeclarations(declarations: ReadonlyArray<readonly [string, string]>): string {
  return declarations.map(([name, value]) => `${name}: ${value};`).join('');
}

export const DENSITY_PRESETS: Record<DensityPreset, DensityPresetSpec> = {
  compact: {
    max_columns: 4,
    inline_style: cssDeclarations([
      ['--ha-view-sections-column-min-width', '200px'],
      ['--ha-view-sections-column-gap', '8px'],
      ['--ha-view-sections-row-gap', '8px'],
    ]),
  },
  cozy: {
    max_columns: 3,
    inline_style: cssDeclarations([
      ['--ha-view-sections-column-min-width', '280px'],
      ['--ha-view-sections-column-gap', '16px'],
      ['--ha-view-sections-row-gap', '16px'],
    ]),
  },
  comfortable: {
    max_columns: undefined,
    inline_style: '',
  },
};

/** Every preset name the strategy config may carry. */
const PRESET_NAMES: readonly DensityPreset[] = ['compact', 'cozy', 'comfortable'];

/**
 * The preset named by `density` in the strategy config. Anything
 * else — unset, or a value the type system would not allow — means
 * `comfortable`, i.e. HA's defaults.
 */
export function resolveDensityPreset(config: OrielConfig | undefined): DensityPreset {
  const requested = config?.density;
  return requested !== undefined && PRESET_NAMES.includes(requested) ? requested : 'comfortable';
}

/** The grid spec for the preset chosen in `config`. */
export function getDensityPresetSpec(config: OrielConfig | undefined): DensityPresetSpec {
  return DENSITY_PRESETS[resolveDensityPreset(config)];
}
