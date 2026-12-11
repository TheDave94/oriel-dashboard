// ====================================================================
// LightsGroupCard — element contract tests
// ====================================================================
// Verifies setConfig validation, LovelaceCard grid contract, bubble drawer
// rewiring, picker integration, and tile pooling reconciliation.
// ====================================================================

import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import '../../src/cards/LightsGroupCard';
import { bubbleHashFor } from '../../src/utils/bubble-integration';
import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

type LightsCard = HTMLElement & {
  setConfig(cfg: Record<string, unknown>): void;
  getGridOptions(): Record<string, unknown>;
};

function createCard(): LightsCard {
  return document.createElement('oriel-lights-group-card') as LightsCard;
}

// Shim for HA's tile card — records configuration for assertions.
class TileCardStub extends HTMLElement {
  public config: Record<string, unknown> | undefined;
  public hass: unknown;
  setConfig(cfg: Record<string, unknown>): void {
    this.config = cfg;
  }
}
if (!customElements.get('hui-tile-card')) {
  customElements.define('hui-tile-card', TileCardStub);
}

// Shim for HA's heading card.
class HeadingCardStub extends HTMLElement {
  public config: Record<string, unknown> | undefined;
  public hass: unknown;
  setConfig(cfg: Record<string, unknown>): void {
    this.config = cfg;
  }
}
if (!customElements.get('hui-heading-card')) {
  customElements.define('hui-heading-card', HeadingCardStub);
}

interface LightsInternals {
  hass: unknown;
  updateComplete: Promise<boolean>;
  _tileCards: Map<string, HTMLElement>;
  _floorHeadingCards: Map<string, HeadingCardStub>;
  _getOrCreateTileCard(id: string): TileCardStub;
}

describe('oriel-lights-group-card', () => {
  describe('setConfig validation', () => {
    let card: LightsCard;
    
    beforeEach(() => {
      card = createCard();
    });

    it('throws error when group_type is missing', () => {
      expect(() => card.setConfig({})).toThrow(/group_type/);
    });

    it('throws error for invalid group_type values', () => {
      expect(() => card.setConfig({ group_type: 'dim' })).toThrow(/group_type/);
      expect(() => card.setConfig({ group_type: 'partial' })).toThrow(/group_type/);
      expect(() => card.setConfig({ group_type: '' })).toThrow(/group_type/);
    });

    it('accepts valid group_type values', () => {
      expect(() => card.setConfig({ group_type: 'on' })).not.toThrow();
      expect(() => card.setConfig({ group_type: 'off' })).not.toThrow();
      expect(() => card.setConfig({ group_type: 'all' })).not.toThrow();
    });

    it('reflects density="compact" to host attribute', () => {
      card.setConfig({ group_type: 'all', density: 'compact' });
      expect(card.getAttribute('density')).toBe('compact');
    });

    it('clears density attribute when not compact', () => {
      card.setConfig({ group_type: 'all', density: 'compact' });
      expect(card.getAttribute('density')).toBe('compact');
      
      card.setConfig({ group_type: 'all' });
      expect(card.hasAttribute('density')).toBe(false);
    });
  });

  describe('LovelaceCard contract', () => {
    it('getGridOptions returns full-width auto-height layout', () => {
      const card = createCard();
      card.setConfig({ group_type: 'all' });
      const options = card.getGridOptions();
      
      expect(options.columns).toBe('full');
      expect(options.rows).toBe('auto');
      expect(options.max_rows).toBeUndefined();
    });
  });

  describe('bubble_drawers integration', () => {
    function createHassWithLight(entityId: string): unknown {
      return {
        states: {
          [entityId]: {
            entity_id: entityId,
            state: 'on',
            attributes: { supported_color_modes: ['brightness'] },
            last_changed: '2026-01-01T00:00:00+00:00',
            last_updated: '2026-01-01T00:00:00+00:00',
          },
        },
        entities: {},
        devices: {},
        areas: {},
        language: 'en',
        locale: { language: 'en' },
      };
    }

    it('adds navigate tap_action when bubble_drawers is true', () => {
      const entityId = 'light.living_room';
      const card = createCard();
      card.setConfig({ group_type: 'all', entities: [entityId], bubble_drawers: true });
      (card as unknown as { hass: unknown }).hass = createHassWithLight(entityId);
      
      const internals = card as unknown as LightsInternals;
      const tile = internals._getOrCreateTileCard(entityId);
      
      expect(tile.config?.tap_action).toEqual({
        action: 'navigate',
        navigation_path: bubbleHashFor(entityId),
      });
    });

    it('omits tap_action when bubble_drawers is omitted', () => {
      const entityId = 'light.kitchen';
      const card = createCard();
      card.setConfig({ group_type: 'all', entities: [entityId] });
      (card as unknown as { hass: unknown }).hass = createHassWithLight(entityId);
      
      const internals = card as unknown as LightsInternals;
      const tile = internals._getOrCreateTileCard(entityId);
      
      expect(tile.config).not.toHaveProperty('tap_action');
    });

    it('omits tap_action when bubble_drawers is explicitly false', () => {
      const entityId = 'light.bedroom';
      const card = createCard();
      card.setConfig({ group_type: 'all', entities: [entityId], bubble_drawers: false });
      (card as unknown as { hass: unknown }).hass = createHassWithLight(entityId);
      
      const internals = card as unknown as LightsInternals;
      const tile = internals._getOrCreateTileCard(entityId);
      
      expect(tile.config).not.toHaveProperty('tap_action');
    });
  });

  describe('picker integration', () => {
    it('is not registered in window.customCards', () => {
      const registered = (window.customCards || []).find(
        (c: { type: string }) => c.type === 'oriel-lights-group-card',
      );
      expect(registered).toBeUndefined();
    });

    it('provides stub config with group_type=all', () => {
      const ctor = customElements.get('oriel-lights-group-card') as
        | (typeof HTMLElement & { getStubConfig?: () => { group_type: string } })
        | undefined;
      
      expect(ctor).toBeDefined();
      expect(ctor!.getStubConfig?.().group_type).toBe('all');
    });
  });

  describe('tile pooling and reconciliation', () => {
    let card: LightsCard;
    let internals: LightsInternals;

    beforeEach(() => {
      Registry.resetForTesting();
      card = createCard();
      internals = card as unknown as LightsInternals;
      document.body.appendChild(card);
    });

    afterEach(() => {
      card.remove();
    });

    function createAreaHass(friendlyName: string): ReturnType<typeof makeHass> {
      return makeHass({
        entities: [
          {
            entity_id: 'light.kitchen_spot',
            state: 'on',
            attributes: { friendly_name: friendlyName },
            area_id: 'kitchen',
          },
        ],
        areas: [{ area_id: 'kitchen', name: 'Kitchen' }],
      });
    }

    it('reuses tiles on state-only updates, rebuilds on registry changes', async () => {
      card.setConfig({
        group_type: 'all',
        entities: ['light.kitchen_spot'],
        area: { area_id: 'kitchen', name: 'Kitchen' },
      });
      
      const hass1 = createAreaHass('Kitchen Spot');
      Registry.initialize(hass1, {});
      internals.hass = hass1;
      await internals.updateComplete;

      const firstTile = card.shadowRoot?.querySelector('hui-tile-card') as TileCardStub;
      expect(firstTile).toBeTruthy();
      expect(firstTile.config?.name).toBe('Spot');

      // State-only push → tile reused
      internals.hass = { ...hass1, states: { ...hass1.states } };
      await internals.updateComplete;
      expect(card.shadowRoot?.querySelector('hui-tile-card')).toBe(firstTile);

      // Registry change with rename → new tile
      const hass2 = createAreaHass('Kitchen Lamp');
      Registry.initialize(hass2, {});
      internals.hass = hass2;
      await internals.updateComplete;

      const secondTile = card.shadowRoot?.querySelector('hui-tile-card') as TileCardStub;
      expect(secondTile).toBeTruthy();
      expect(secondTile).not.toBe(firstTile);
      expect(secondTile.config?.name).toBe('Lamp');
    });

    it('preserves nested group children during pool cleanup', async () => {
      const hass = makeHass({
        entities: [
          {
            entity_id: 'light.group_all',
            state: 'on',
            attributes: { 
              friendly_name: 'All Lights', 
              entity_id: ['light.hidden_member'] 
            },
          },
          { entity_id: 'light.hidden_member', state: 'off' },
        ],
      });
      Registry.initialize(hass, {});
      
      card.setConfig({
        group_type: 'on',
        group_by_floors: true,
        nested_groups: true,
        entities: ['light.group_all'],
      });
      internals.hass = hass;
      await internals.updateComplete;

      // The hidden member (state off) is not in the "on" list but renders
      // as a nested child — it must survive cleanup.
      const nestedTile = card.shadowRoot?.querySelector(
        'hui-tile-card[data-entity-id="light.hidden_member"]',
      );
      expect(nestedTile).toBeTruthy();
      expect(nestedTile?.isConnected).toBe(true);
      expect(internals._tileCards.has('light.hidden_member')).toBe(true);
    });

    it('forwards hass to floor headings on every update', async () => {
      const hass1 = makeHass({
        entities: [{ entity_id: 'light.kitchen_spot', state: 'on' }],
      });
      Registry.initialize(hass1, {});
      
      card.setConfig({ 
        group_type: 'on', 
        group_by_floors: true, 
        entities: ['light.kitchen_spot'] 
      });
      internals.hass = hass1;
      await internals.updateComplete;

      const heading = internals._floorHeadingCards.get('_none');
      expect(heading).toBeTruthy();
      expect(heading?.hass).toBe(hass1);

      const hass2 = { ...hass1, states: { ...hass1.states } };
      internals.hass = hass2;
      await internals.updateComplete;
      expect(heading?.hass).toBe(hass2);
    });
  });
});
