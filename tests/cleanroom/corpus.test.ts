// ====================================================================
// Clean-room golden corpus
// ====================================================================
// The clean-room rewrite replaces every inherited implementation. The
// only honest way to prove "same behaviour" is to freeze the output the
// current build produces for fixed inputs, then require the rewrite to
// reproduce it byte for byte.
//
// This file is the recorder and the comparator:
//
//   ORIEL_GOLDEN_RECORD=1 npx vitest run tests/cleanroom/corpus.test.ts
//      → writes tests/cleanroom/golden/*.json from the CURRENT build
//
//   npx vitest run tests/cleanroom/corpus.test.ts
//      → fails on any difference, printing the first diverging path
//
// The corpus is recorded from released behaviour (4.30.0), never from a
// half-rewritten tree. Fixtures are ours (tests/cleanroom/fixtures.ts),
// so the oracle does not inherit the shape assumptions of the suite it
// will judge.
// ====================================================================

/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { Registry } from '../../src/Registry';
import { houseFixture, makeFixtureHass } from './fixtures';

// Every strategy under test, imported for its customElements registration.
import '../../src/oriel';
import '../../src/views/OverviewViewStrategy';
import '../../src/views/RoomViewStrategy';
import '../../src/views/LightsViewStrategy';
import '../../src/views/CoversViewStrategy';
import '../../src/views/SecurityViewStrategy';
import '../../src/views/BatteriesViewStrategy';
import '../../src/views/ClimateViewStrategy';
import '../../src/views/CameraViewStrategy';
import '../../src/views/HumidityViewStrategy';
import '../../src/views/MaintenanceViewStrategy';

const GOLDEN_DIR = join(import.meta.dirname, 'golden');
const RECORD = process.env.ORIEL_GOLDEN_RECORD === '1';

/** Dashboard configs that between them switch on every generator path. */
const DASHBOARDS: Record<string, Record<string, unknown>> = {
  minimal: {},
  rich: {
    show_summary_views: true,
    show_room_views: true,
    group_by_floors: true,
    show_clock_card: true,
    show_search_card: true,
    show_climate_summary: true,
    show_camera_view: true,
    show_humidity_summary: true,
    show_maintenance_view: true,
    show_routines_section: true,
    summaries_columns: 3,
    summaries_order: ['batteries', 'covers', 'security', 'lights', 'climate'],
    cover_state_content: ['state', 'current_position'],
    tile_actions: {
      global: { action: 'more-info' },
      by_domain: { cover: { action: 'toggle' } },
      by_area: { kitchen: { action: 'navigate', navigation_path: '/kitchen' } },
      by_entity: { 'sensor.house_power': { action: 'none' } },
    },
    dense_section_placement: true,
    show_partially_open_covers: true,
  },
  german: {
    show_summary_views: true,
    show_climate_summary: true,
    summaries_columns: 3,
  },
};

function hassFor(name: string): any {
  return makeFixtureHass(houseFixture(name === 'german' ? 'de' : 'en'));
}

async function renderAll(name: string, config: Record<string, unknown>): Promise<Record<string, unknown>> {
  const hass = hassFor(name);
  Registry.resetForTesting();

  const out: Record<string, unknown> = {};
  const dashboard = customElements.get('ll-strategy-dashboard-oriel') as any;
  out.dashboard = await dashboard.generate(config, hass);

  const view = (tag: string) => customElements.get(tag) as any;
  out.overview = await view('ll-strategy-view-oriel-overview').generate(
    { dashboardConfig: config },
    hass
  );

  for (const areaId of ['living', 'garden']) {
    Registry.resetForTesting();
    out[`room_${areaId}`] = await view('ll-strategy-view-oriel-room').generate(
      { area: hass.areas[areaId], dashboardConfig: config },
      hass
    );
  }

  for (const [key, tag] of [
    ['lights', 'll-strategy-view-oriel-lights'],
    ['covers', 'll-strategy-view-oriel-covers'],
    ['security', 'll-strategy-view-oriel-security'],
    ['batteries', 'll-strategy-view-oriel-batteries'],
    ['climate', 'll-strategy-view-oriel-climate'],
    ['camera', 'll-strategy-view-oriel-camera'],
    ['humidity', 'll-strategy-view-oriel-humidity'],
    ['maintenance', 'll-strategy-view-oriel-maintenance'],
  ] as const) {
    Registry.resetForTesting();
    out[key] = await view(tag).generate({ config }, hass);
  }
  return out;
}

function stable(value: unknown): string {
  // JSON.stringify preserves insertion order, which is the emission
  // order the rewrite must reproduce; no key sorting on purpose.
  return JSON.stringify(value, null, 2);
}

function diffPath(expected: string, actual: string): string {
  const e = expected.split('\n');
  const a = actual.split('\n');
  for (let i = 0; i < Math.max(e.length, a.length); i++) {
    if (e[i] !== a[i]) {
      return `first difference at line ${i + 1}\n  golden: ${e[i] ?? '<missing>'}\n  actual: ${a[i] ?? '<missing>'}`;
    }
  }
  return 'identical';
}

beforeEach(() => {
  Registry.resetForTesting();
});

describe('clean-room corpus', () => {
  for (const [name, config] of Object.entries(DASHBOARDS)) {
    it(`${name}: output matches the recorded corpus`, async () => {
      const rendered = await renderAll(name, config);
      const file = join(GOLDEN_DIR, `${name}.json`);
      const actual = stable(rendered);

      if (RECORD) {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, actual + '\n');
      }

      expect(existsSync(file), `no golden file at ${file} — record it first`).toBe(true);
      const expected = readFileSync(file, 'utf8');
      if (expected !== actual + '\n') {
        throw new Error(`corpus mismatch for ${name}: ${diffPath(expected, actual)}`);
      }
    });
  }

  it('renders deterministically (same input twice, same bytes)', async () => {
    const a = stable(await renderAll('minimal', DASHBOARDS.minimal));
    Registry.resetForTesting();
    const b = stable(await renderAll('minimal', DASHBOARDS.minimal));
    expect(b).toBe(a);
  });
});
