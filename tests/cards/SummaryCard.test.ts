// ====================================================================
// SummaryCard — element contract and counting tests
// ====================================================================
// Verifies setConfig validation, LovelaceCard contract methods, density
// reflection, battery counting semantics, security extras, and delta
// lifecycle management.
// ====================================================================

import { describe, it, expect, beforeEach, vi } from 'vitest';

import '../../src/cards/SummaryCard';
import { PALETTE_VARS } from '../../src/cards/SummaryCard';
import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

type SummaryCardEl = HTMLElement & {
  setConfig(cfg: Record<string, unknown>): void;
  getCardSize(): number;
  getGridOptions(): Record<string, unknown>;
};

interface SummaryInternals {
  hass: unknown;
  updateComplete: Promise<boolean>;
  _count: number;
  _relevantEntityIds: Set<string> | null;
  _calculateCount(): number;
  _isStateActive(state: string, entityId?: string): boolean;
  _yesterdayFetched: boolean;
  _deltaRefreshTimer?: number;
}

function createCard(): SummaryCardEl {
  return document.createElement('oriel-summary-card') as SummaryCardEl;
}

describe('oriel-summary-card', () => {
  describe('setConfig validation', () => {
    let card: SummaryCardEl;
    
    beforeEach(() => {
      card = createCard();
    });

    it('throws when summary_type is missing', () => {
      expect(() => card.setConfig({})).toThrow(/summary_type must be one of/);
    });

    it('throws for unknown summary_type values', () => {
      expect(() => card.setConfig({ summary_type: 'invalid' })).toThrow(/summary_type must be one of/);
      expect(() => card.setConfig({ summary_type: 'weather' })).toThrow(/summary_type must be one of/);
      expect(() => card.setConfig({ summary_type: '' })).toThrow(/summary_type must be one of/);
    });

    it('accepts all valid summary types', () => {
      const validTypes = ['lights', 'covers', 'security', 'batteries', 'climate'];
      for (const type of validTypes) {
        expect(() => card.setConfig({ summary_type: type })).not.toThrow();
      }
    });

    it('reflects density="compact" to host attribute', () => {
      card.setConfig({ summary_type: 'lights', density: 'compact' });
      expect(card.getAttribute('density')).toBe('compact');
    });

    it('reflects density="comfortable" to host attribute', () => {
      card.setConfig({ summary_type: 'lights', density: 'comfortable' });
      expect(card.getAttribute('density')).toBe('comfortable');
    });

    it('clears density attribute when density is unset', () => {
      card.setConfig({ summary_type: 'lights', density: 'compact' });
      expect(card.getAttribute('density')).toBe('compact');
      
      card.setConfig({ summary_type: 'lights' });
      expect(card.hasAttribute('density')).toBe(false);
    });

    it('clears density for invalid density values', () => {
      card.setConfig({ summary_type: 'lights', density: 'compact' });
      card.setConfig({ summary_type: 'lights', density: 'invalid' as never });
      expect(card.hasAttribute('density')).toBe(false);
    });
  });

  describe('LovelaceCard contract', () => {
    it('getCardSize returns 1', () => {
      const card = createCard();
      card.setConfig({ summary_type: 'lights' });
      expect(card.getCardSize()).toBe(1);
    });

    it('getGridOptions returns half-section tile dimensions', () => {
      const card = createCard();
      card.setConfig({ summary_type: 'lights' });
      const options = card.getGridOptions();
      
      expect(options.columns).toBe(6);
      expect(options.rows).toBe(1);
      expect(options.min_columns).toBe(3);
      expect(options.min_rows).toBe(1);
    });
  });

  describe('picker integration', () => {
    it('is not registered in window.customCards', () => {
      const registered = (window.customCards || []).find(
        (c: { type: string }) => c.type === 'oriel-summary-card',
      );
      expect(registered).toBeUndefined();
    });

    it('provides stub config with summary_type=lights', () => {
      const ctor = customElements.get('oriel-summary-card') as
        | (typeof HTMLElement & { getStubConfig?: () => { summary_type: string } })
        | undefined;
      
      expect(ctor).toBeDefined();
      const stub = ctor!.getStubConfig?.();
      expect(stub?.summary_type).toBe('lights');
    });
  });

  describe('batteries counting — unavailable bucket', () => {
    let card: SummaryCardEl;
    let internals: SummaryInternals;

    function createBatteryHass(): ReturnType<typeof makeHass> {
      return makeHass({
        entities: [
          {
            entity_id: 'sensor.phone_battery',
            state: '8',
            attributes: { device_class: 'battery', unit_of_measurement: '%' },
          },
          {
            entity_id: 'sensor.tablet_battery',
            state: 'unavailable',
            attributes: { device_class: 'battery', unit_of_measurement: '%' },
          },
          {
            entity_id: 'binary_sensor.remote_battery',
            state: 'unavailable',
            attributes: { device_class: 'battery' },
          },
          {
            entity_id: 'sensor.sensor_battery',
            state: '45',
            attributes: { device_class: 'battery', unit_of_measurement: '%' },
          },
        ],
      });
    }

    beforeEach(() => {
      Registry.resetForTesting();
      card = createCard();
      internals = card as unknown as SummaryInternals;
    });

    it('buckets unavailable batteries as healthy by default', () => {
      const hass = createBatteryHass();
      Registry.initialize(hass, {});
      card.setConfig({ summary_type: 'batteries' });
      internals.hass = hass;
      
      // Only sensor.phone_battery (8%) is below critical threshold (20%)
      // Unavailable entities don't count by default
      expect(internals._calculateCount()).toBe(1);
    });

    it('counts unavailable batteries as critical when bucket is configured', () => {
      const hass = createBatteryHass();
      Registry.initialize(hass, {});
      card.setConfig({ 
        summary_type: 'batteries', 
        unavailable_batteries_bucket: 'critical' 
      });
      internals.hass = hass;
      
      // phone_battery (8%) + 2 unavailable = 3 critical
      expect(internals._calculateCount()).toBe(3);
    });

    it('recounts immediately when config changes after hass is set', () => {
      const hass = createBatteryHass();
      Registry.initialize(hass, {});
      card.setConfig({ summary_type: 'batteries' });
      internals.hass = hass;
      internals._count = internals._calculateCount();
      expect(internals._count).toBe(1);
      
      // Config change alone should trigger recount (no hass push needed)
      card.setConfig({ 
        summary_type: 'batteries', 
        unavailable_batteries_bucket: 'critical' 
      });
      expect(internals._count).toBe(3);
    });

    it('_isStateActive applies correct battery thresholds', () => {
      const hass = createBatteryHass();
      // Add a voltage-based battery (should be skipped — not percent)
      (hass.states as Record<string, { attributes: Record<string, unknown> }>)['sensor.voltage_batt'] = {
        attributes: { device_class: 'battery', unit_of_measurement: 'V' },
      } as never;
      
      Registry.initialize(hass, {});
      card.setConfig({ summary_type: 'batteries' });
      internals.hass = hass;

      // Percent threshold: < 20% is critical, >= 20% is not
      expect(internals._isStateActive('5', 'sensor.phone_battery')).toBe(true);
      expect(internals._isStateActive('19', 'sensor.phone_battery')).toBe(true);
      expect(internals._isStateActive('20', 'sensor.phone_battery')).toBe(false);
      expect(internals._isStateActive('50', 'sensor.phone_battery')).toBe(false);

      // Binary sensor: 'on' means low battery
      expect(internals._isStateActive('on', 'binary_sensor.remote_battery')).toBe(true);
      expect(internals._isStateActive('off', 'binary_sensor.remote_battery')).toBe(false);

      // Non-percent sensors are skipped
      expect(internals._isStateActive('3.7', 'sensor.voltage_batt')).toBe(false);

      // Unavailable follows bucket config (default: healthy)
      expect(internals._isStateActive('unavailable', 'sensor.tablet_battery')).toBe(false);
      expect(internals._isStateActive('unavailable', 'binary_sensor.remote_battery')).toBe(false);

      // With critical bucket, unavailable counts as active
      card.setConfig({ 
        summary_type: 'batteries', 
        unavailable_batteries_bucket: 'critical' 
      });
      expect(internals._isStateActive('unavailable', 'sensor.tablet_battery')).toBe(true);
      expect(internals._isStateActive('unavailable', 'binary_sensor.remote_battery')).toBe(true);
    });
  });

  describe('security counting — extra entities', () => {
    beforeEach(() => {
      Registry.resetForTesting();
    });

    it('includes security_extra_entities in count and watch list', () => {
      const hass = makeHass({
        entities: [
          { entity_id: 'lock.front_door', state: 'unlocked' },
          { entity_id: 'switch.garage_door', state: 'on' },
          { entity_id: 'binary_sensor.window', state: 'off' },
          { entity_id: 'switch.alarm_system', state: 'off' },
        ],
      });
      Registry.initialize(hass, {});
      
      const card = createCard();
      const internals = card as unknown as SummaryInternals;
      card.setConfig({
        summary_type: 'security',
        security_extra_entities: ['switch.garage_door', 'switch.alarm_system', 'switch.nonexistent'],
      });
      internals.hass = hass;

      // front_door unlocked (1) + garage_door on (1) = 2
      // window off doesn't count, alarm_system off doesn't count
      // nonexistent is ignored
      expect(internals._calculateCount()).toBe(2);
      
      // Extras are in the relevant entity cache for reactive updates
      expect(internals._relevantEntityIds?.has('switch.garage_door')).toBe(true);
      expect(internals._relevantEntityIds?.has('switch.alarm_system')).toBe(true);
      expect(internals._relevantEntityIds?.has('switch.nonexistent')).toBe(false);
    });
  });

  describe('show_delta lifecycle', () => {
    beforeEach(() => {
      Registry.resetForTesting();
    });

    it('arms and re-arms yesterday baseline after detach/reattach', async () => {
      const hass = makeHass({ 
        entities: [{ entity_id: 'light.kitchen', state: 'on' }] 
      });
      (hass as unknown as { callApi: unknown }).callApi = vi.fn().mockResolvedValue([]);
      Registry.initialize(hass, {});
      
      const card = createCard();
      const internals = card as unknown as SummaryInternals;
      card.setConfig({ summary_type: 'lights', show_delta: true });
      
      document.body.appendChild(card);
      internals.hass = hass;
      await internals.updateComplete;
      
      // Baseline fetch armed
      expect(internals._yesterdayFetched).toBe(true);
      expect(internals._deltaRefreshTimer).toBeDefined();
      
      // Detach clears timer
      card.remove();
      expect(internals._deltaRefreshTimer).toBeUndefined();
      
      // Reattach + hass push restores cycle
      document.body.appendChild(card);
      expect(internals._yesterdayFetched).toBe(false);
      internals.hass = { ...hass };
      await internals.updateComplete;
      
      expect(internals._yesterdayFetched).toBe(true);
      expect(internals._deltaRefreshTimer).toBeDefined();
      
      card.remove();
    });
  });
});

// ====================================================================
// Idle icon legibility (upstream 472)
// ====================================================================
// An idle summary tile used `--disabled-color`, which is deliberately
// low-contrast: in a dark theme a tile with nothing to report had an icon you
// could barely see. Idle is a real state, not a disabled control.
// ====================================================================
describe('summary tile palette', () => {
  it('does not use the disabled token for the idle state', () => {
    expect(PALETTE_VARS.grey).not.toContain('--disabled-color');
  });

  it('paints idle in a readable text token', () => {
    expect(PALETTE_VARS.grey).toBe('var(--secondary-text-color)');
  });

  it('maps every palette name to a CSS variable, never a raw colour', () => {
    for (const [name, value] of Object.entries(PALETTE_VARS)) {
      expect(value, `${name} should be a theme variable`).toMatch(/^var\(--[a-z-]+\)$/);
    }
  });
});

