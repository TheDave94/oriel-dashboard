// ====================================================================
// Section strategies — HA can rebuild one section instead of a whole view
// ====================================================================
// Audit P2.9. Oriel emitted dashboards and views only, so a registry change
// rebuilt every view. A sections view can hold a *section strategy* — a custom
// element `ll-strategy-section-<name>` with a static `generate()` that returns
// one section — and HA then owns that section's lifecycle: it builds it when the
// section is needed and re-runs it on its own registry dependencies.
//
// Two things fall out of that, and both are the point:
//   1. granularity — a section rebuilds without the view being thrown away;
//   2. discoverability — the element appears in HA's "Automatic section" dialog,
//      with a live preview from `getStubConfig()`.
//
// The section bodies are not duplicated here: `buildOverviewSection` is the same
// function the overview view calls, so the two can never disagree.

import { html, type TemplateResult } from 'lit';

import type { HomeAssistant } from '../types/homeassistant';
import type { OrielConfig } from '../types/strategy';
import type { LovelaceSectionConfig } from '../types/lovelace';
import { Registry } from '../Registry';
import { localize } from '../utils/localize';
import {
  buildOverviewSection,
  overviewSectionContext,
  STRATEGY_SECTION_KEYS,
  type OverviewSectionKey,
} from '../sections/overview-section-builders';

/** Strategy configuration this element accepts. */
interface OrielSectionStrategyConfig {
  /** Which overview section to build. */
  section?: OverviewSectionKey;
  /**
   * The dashboard configuration the section is built from.
   *
   * A section strategy is handed only its own configuration, so the dashboard
   * options it needs travel with it. It is the same object the view used, which
   * is what keeps the rebuilt section identical to the one it replaces.
   */
  dashboardConfig?: OrielConfig;
}

class OrielOverviewSectionStrategy extends HTMLElement {
  static registryDependencies = ['entities', 'devices', 'areas', 'floors', 'labels'] as const;

  /** Preview for HA's "Automatic section" dialog: the weather block shows in most homes. */
  static getStubConfig(): OrielSectionStrategyConfig {
    return { section: 'weather', dashboardConfig: {} };
  }

  static getConfigElement(): HTMLElement {
    return document.createElement('oriel-overview-section-strategy-editor');
  }

  static async generate(
    config: OrielSectionStrategyConfig,
    hass: HomeAssistant
  ): Promise<LovelaceSectionConfig> {
    const dashboardConfig = config.dashboardConfig ?? {};
    Registry.initialize(hass, dashboardConfig);
    const key = (config.section ?? 'weather') as OverviewSectionKey;
    const built = buildOverviewSection(key, overviewSectionContext(hass, dashboardConfig));
    // A section strategy must return a section. When the configured block would
    // not render (switched off, no entities), an empty grid is the honest answer:
    // HA keeps its slot, and nothing pretends to be content.
    if (!built) return { type: 'grid', cards: [] };
    if (Array.isArray(built)) return built[0] ?? { type: 'grid', cards: [] };
    return built;
  }
}

/**
 * Editor for the section strategy.
 *
 * Small on purpose: the choice is which block to show. Everything else is the
 * dashboard's own configuration, which the view passes in and the user edits in
 * the Oriel editor — duplicating those options here would be a second place to
 * keep them correct.
 */
class OrielOverviewSectionStrategyEditor extends HTMLElement {
  private _config: OrielSectionStrategyConfig = {};
  private _hass?: HomeAssistant;

  set hass(hass: HomeAssistant) {
    this._hass = hass;
    this.render();
  }

  setConfig(config: OrielSectionStrategyConfig): void {
    this._config = { ...config };
    this.render();
  }

  private render(): void {
    this.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'display:flex;flex-direction:column;gap:8px;padding:8px 0;';

    const label = document.createElement('label');
    label.textContent = localize('editor.section_strategy_section') || 'Section';
    label.style.fontSize = '13px';

    const select = document.createElement('select');
    for (const key of STRATEGY_SECTION_KEYS) {
      const option = document.createElement('option');
      option.value = key;
      option.textContent = key;
      option.selected = (this._config.section ?? 'weather') === key;
      select.append(option);
    }
    select.addEventListener('change', () => {
      this._config = { ...this._config, section: select.value as OverviewSectionKey };
      this.dispatchEvent(
        new CustomEvent('config-changed', {
          detail: { config: this._config },
          bubbles: true,
          composed: true,
        })
      );
    });

    wrapper.append(label, select);
    this.append(wrapper);
  }
}

customElements.define('ll-strategy-section-oriel-overview', OrielOverviewSectionStrategy);
customElements.define(
  'oriel-overview-section-strategy-editor',
  OrielOverviewSectionStrategyEditor
);

// Register with HA so the section is offered under "Automatic section".
interface CustomStrategyRegistration {
  type: string;
  strategyType: 'dashboard' | 'section';
  name?: string;
  description?: string;
}
const host = globalThis as unknown as { customStrategies?: CustomStrategyRegistration[] };
host.customStrategies = host.customStrategies || [];
if (!host.customStrategies.some((entry) => entry.type === 'oriel-overview')) {
  host.customStrategies.push({
    type: 'oriel-overview',
    strategyType: 'section',
    name: 'Oriel section',
    description: 'One Oriel overview block (weather, energy, plants, agenda, todos, …).',
  });
}

/** Rendered by nothing: this module exists for its custom-element side effects. */
export const sectionStrategyModule = html`` as TemplateResult;
