// ====================================================================
// Tests — summary block layout (#202)
// ====================================================================
// Covers the two gaps recorded in #202: a 3-column summaries layout (the
// config used to accept only 2 or 4) and a user-chosen order for the
// summary tiles themselves (previously the whole `summaries` block was
// orderable, the tiles inside it were not).
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';
import { effectiveSummariesOrder } from '../../src/editor/tabs/SummariesTab';

import '../../src/views/OverviewViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const hass = () =>
  makeHass({
    areas: [{ area_id: 'office', name: 'Office' }],
    entities: [{ entity_id: 'light.desk', area_id: 'office', state: 'on' }],
  });

async function overview(config: Record<string, unknown>): Promise<any> {
  const strategy = customElements.get('ll-strategy-view-oriel-overview') as any;
  return strategy.generate({ dashboardConfig: config }, hass());
}

/** The horizontal-stack rows that carry the summary tiles. */
function summaryRows(view: any): any[][] {
  return (view.sections as any[])
    .flatMap((s) => s.cards ?? [])
    .filter((c: any) => c.type === 'horizontal-stack')
    .map((c: any) => c.cards)
    .filter((cards: any[]) =>
      cards.some((c: any) => c.type === 'custom:oriel-summary-card')
    );
}

function summaryKinds(view: any): string[] {
  return summaryRows(view)
    .flat()
    .map((c: any) => c.summary_type);
}

describe('#202 — summaries_columns accepts 3', () => {
  it('emits rows of three', async () => {
    const rows = summaryRows(await overview({ summaries_columns: 3 }));
    expect(rows.length).toBeGreaterThan(0);
    // lights + covers + security + batteries = 4 tiles → 3 + 1
    expect(rows[0]).toHaveLength(3);
    expect(rows[rows.length - 1].length).toBeLessThanOrEqual(3);
  });

  it('keeps 2 as the default and 4 when asked', async () => {
    expect(summaryRows(await overview({}))[0]).toHaveLength(2);
    expect(summaryRows(await overview({ summaries_columns: 4 }))[0]).toHaveLength(4);
  });

  it('falls back to 2 for an unsupported value', async () => {
    expect(summaryRows(await overview({ summaries_columns: 7 }))[0]).toHaveLength(2);
  });
});

describe('#202 — summaries_order', () => {
  it('emits tiles in the configured order', async () => {
    const kinds = summaryKinds(
      await overview({ summaries_order: ['batteries', 'security', 'lights', 'covers'] })
    );
    expect(kinds).toEqual(['batteries', 'security', 'lights', 'covers']);
  });

  it('treats the order as a preference, not a whitelist', async () => {
    // climate is off, covers/security/lights/batteries are on by default.
    const kinds = summaryKinds(await overview({ summaries_order: ['batteries'] }));
    expect(kinds[0]).toBe('batteries');
    expect(kinds).toHaveLength(4);
    expect(new Set(kinds)).toEqual(new Set(['lights', 'covers', 'security', 'batteries']));
  });

  it('ignores unknown and duplicate entries', async () => {
    const kinds = summaryKinds(
      await overview({ summaries_order: ['nope' as any, 'covers', 'covers'] })
    );
    expect(kinds[0]).toBe('covers');
    expect(kinds.filter((k) => k === 'covers')).toHaveLength(1);
  });
});

describe('#202 — editor order helper', () => {
  it('pads a partial order with the remaining kinds in default order', () => {
    expect(effectiveSummariesOrder({ summaries_order: ['climate'] })).toEqual([
      'climate',
      'lights',
      'covers',
      'security',
      'batteries',
    ]);
  });

  it('returns the default order when nothing is configured', () => {
    expect(effectiveSummariesOrder({})).toEqual([
      'lights',
      'covers',
      'security',
      'batteries',
      'climate',
    ]);
  });
});
