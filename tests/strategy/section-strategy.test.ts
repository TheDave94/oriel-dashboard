// ====================================================================
// Tests — section strategies (audit P2.9)
// ====================================================================
// Oriel emitted dashboards and views only, so a registry change rebuilt whole
// views. A section strategy lets HA own one section: build it when needed,
// re-run it on its own dependencies, and offer it in the "Automatic section"
// dialog.
//
// The section body is not duplicated — `buildOverviewSection` is the same
// function the overview view calls, and these tests hold the two together.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';
import '../../src/strategies/overview-section-strategy';
import '../../src/views/OverviewViewStrategy';

beforeEach(() => {
  Registry.resetForTesting();
});

const hass = () =>
  makeHass({
    areas: [{ area_id: 'office', name: 'Office' }],
    entities: [
      { entity_id: 'weather.home', area_id: 'office', state: 'sunny' },
      { entity_id: 'light.office', area_id: 'office', state: 'on' },
    ] as any,
  });

const sectionStrategy = () => customElements.get('ll-strategy-section-oriel-overview') as any;

async function overview(config: Record<string, unknown>): Promise<any> {
  Registry.resetForTesting();
  const strategy = customElements.get('ll-strategy-view-oriel-overview') as any;
  return strategy.generate({ dashboardConfig: config }, hass());
}

describe('the section strategy element', () => {
  it('is registered and offered to HA as a section strategy', () => {
    expect(sectionStrategy()).toBeDefined();
    const list = (globalThis as any).customStrategies ?? [];
    const entry = list.find((item: any) => item.type === 'oriel-overview');
    expect(entry?.strategyType).toBe('section');
  });

  it('suggests a stub so the dialog can preview it', () => {
    const stub = sectionStrategy().getStubConfig();
    expect(stub.section).toBeTruthy();
  });

  it('builds the section it is asked for', async () => {
    const section = await sectionStrategy().generate(
      { section: 'weather', dashboardConfig: {} },
      hass()
    );
    expect(section.type).toBe('grid');
    expect(JSON.stringify(section)).toContain('weather.home');
  });

  it('returns an empty section, never null, when the block would not render', async () => {
    // Plants are off by default, so the block has nothing to show.
    const section = await sectionStrategy().generate(
      { section: 'plants', dashboardConfig: {} },
      hass()
    );
    expect(section).toEqual({ type: 'grid', cards: [] });
  });
});

describe('emitting section strategies', () => {
  it('stays inline by default', async () => {
    const view = await overview({});
    const weather = (view.sections ?? []).find((s: any) =>
      JSON.stringify(s).includes('weather.home')
    );
    expect(weather).toBeDefined();
    expect(weather.strategy).toBeUndefined();
  });

  it('hands the block to HA when the option is on', async () => {
    const view = await overview({ overview_section_strategies: true });
    const refs = (view.sections ?? []).filter((s: any) => s.strategy);
    expect(refs.length).toBeGreaterThan(0);
    expect(refs.every((s: any) => s.strategy.type === 'custom:oriel-overview')).toBe(true);
    expect(refs.map((s: any) => s.strategy.section)).toContain('weather');
  });

  it('does not emit a strategy for a block that would not render', async () => {
    const view = await overview({ overview_section_strategies: true });
    const sections = (view.sections ?? []).map((s: any) => s.strategy?.section).filter(Boolean);
    expect(sections).not.toContain('plants');
  });

  it('carries the dashboard config, so the rebuilt section is the same section', async () => {
    const config = { overview_section_strategies: true, show_weather_forecast_card: false };
    const view = await overview(config);
    const weatherRef = (view.sections ?? []).find((s: any) => s.strategy?.section === 'weather');
    expect(weatherRef.strategy.dashboardConfig.show_weather_forecast_card).toBe(false);
  });
});
