// ====================================================================
// CoversGroupCard — element contract tests
// ====================================================================
// Verifies setConfig behaviour, LovelaceCard grid contract, bubble drawer
// rewiring, picker integration, and tile pooling mechanics.
// ====================================================================

import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import '../../src/cards/CoversGroupCard';
import { bubbleHashFor } from '../../src/utils/bubble-integration';
import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

type CoversCard = HTMLElement & {
  setConfig(cfg: Record<string, unknown>): void;
  getGridOptions(): Record<string, unknown>;
};

function createCard(): CoversCard {
  return document.createElement('oriel-covers-group-card') as CoversCard;
}

// Shim for HA's tile card element — captures configuration passed to it.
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

// Shim for HA's heading card element.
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

interface CoversInternals {
  hass: unknown;
  updateComplete: Promise<boolean>;
  _tileCards: Map<string, HTMLElement>;
  _floorHeadingCards: Map<string, HeadingCardStub>;
  _getOrCreateTileCard(id: string): TileCardStub;
}

describe('oriel-covers-group-card', () => {
  describe('setConfig', () => {
    let card: CoversCard;
    
    beforeEach(() => {
      card = createCard();
    });

    it('accepts all valid group_type values', () => {
      expect(() => card.setConfig({ group_type: 'open' })).not.toThrow();
      expect(() => card.setConfig({ group_type: 'closed' })).not.toThrow();
      expect(() => card.setConfig({ group_type: 'partially_open' })).not.toThrow();
    });

    it('reflects density="compact" to the host element attribute', () => {
      card.setConfig({ group_type: 'open', density: 'compact' });
      expect(card.getAttribute('density')).toBe('compact');
    });

    it('removes density attribute when not compact', () => {
      card.setConfig({ group_type: 'open', density: 'compact' });
      expect(card.getAttribute('density')).toBe('compact');
      
      card.setConfig({ group_type: 'open' });
      expect(card.hasAttribute('density')).toBe(false);
    });
  });

  describe('LovelaceCard contract', () => {
    it('getGridOptions returns full-width auto-height layout', () => {
      const card = createCard();
      card.setConfig({ group_type: 'open' });
      const options = card.getGridOptions();
      
      expect(options.columns).toBe('full');
      expect(options.rows).toBe('auto');
      expect(options.max_rows).toBeUndefined();
    });
  });

  describe('bubble_drawers integration', () => {
    function createHassWithCover(entityId: string): unknown {
      return {
        states: {
          [entityId]: {
            entity_id: entityId,
            state: 'open',
            attributes: { current_position: 75, device_class: 'blind' },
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

    it('rewrites tile tap_action to bubble navigation when enabled', () => {
      const entityId = 'cover.living_room';
      const card = createCard();
      card.setConfig({ group_type: 'open', bubble_drawers: true });
      (card as unknown as { hass: unknown }).hass = createHassWithCover(entityId);
      
      const internals = card as unknown as CoversInternals;
      const tile = internals._getOrCreateTileCard(entityId);
      
      expect(tile.config?.tap_action).toEqual({
        action: 'navigate',
        navigation_path: bubbleHashFor(entityId),
      });
    });

    it('omits tap_action when bubble_drawers is not set', () => {
      const entityId = 'cover.bedroom';
      const card = createCard();
      card.setConfig({ group_type: 'closed' });
      (card as unknown as { hass: unknown }).hass = createHassWithCover(entityId);
      
      const internals = card as unknown as CoversInternals;
      const tile = internals._getOrCreateTileCard(entityId);
      
      expect(tile.config).not.toHaveProperty('tap_action');
    });
  });

  describe('picker integration', () => {
    it('is not registered in window.customCards', () => {
      const registered = (window.customCards || []).find(
        (c: { type: string }) => c.type === 'oriel-covers-group-card',
      );
      expect(registered).toBeUndefined();
    });

    it('provides stub config with default group_type', () => {
      const ctor = customElements.get('oriel-covers-group-card') as
        | (typeof HTMLElement & { getStubConfig?: () => { group_type: string } })
        | undefined;
      
      expect(ctor).toBeDefined();
      expect(ctor!.getStubConfig?.().group_type).toBe('open');
    });
  });

  describe('tile pooling behavior', () => {
    let card: CoversCard;
    let internals: CoversInternals;

    beforeEach(() => {
      Registry.resetForTesting();
      card = createCard();
      internals = card as unknown as CoversInternals;
      document.body.appendChild(card);
    });

    afterEach(() => {
      card.remove();
    });

    function createCoverHass(friendlyName: string): ReturnType<typeof makeHass> {
      return makeHass({
        entities: [
          {
            entity_id: 'cover.kitchen_blind',
            state: 'open',
            attributes: {
              friendly_name: friendlyName,
              device_class: 'shutter',
              current_position: 100,
            },
          },
        ],
      });
    }

    it('reuses tile elements across state-only updates', async () => {
      card.setConfig({ group_type: 'open' });
      const hass1 = createCoverHass('Kitchen Blind');
      Registry.initialize(hass1, {});
      internals.hass = hass1;
      await internals.updateComplete;

      const firstTile = card.shadowRoot?.querySelector('hui-tile-card') as TileCardStub;
      expect(firstTile).toBeTruthy();

      // Simulate state-only change (same entities object identity)
      internals.hass = { ...hass1, states: { ...hass1.states } };
      await internals.updateComplete;
      
      const secondTile = card.shadowRoot?.querySelector('hui-tile-card');
      expect(secondTile).toBe(firstTile);
    });

    it('rebuilds tiles when registry changes', async () => {
      card.setConfig({ group_type: 'open' });
      const hass1 = createCoverHass('Kitchen Blind');
      Registry.initialize(hass1, {});
      internals.hass = hass1;
      await internals.updateComplete;

      const firstTile = card.shadowRoot?.querySelector('hui-tile-card') as TileCardStub;
      expect(firstTile.config?.name).toBe('Kitchen');

      // Registry change with renamed entity
      const hass2 = createCoverHass('Bedroom Blind');
      Registry.initialize(hass2, {});
      internals.hass = hass2;
      await internals.updateComplete;

      const secondTile = card.shadowRoot?.querySelector('hui-tile-card') as TileCardStub;
      expect(secondTile).toBeTruthy();
      expect(secondTile).not.toBe(firstTile);
      expect(secondTile.config?.name).toBe('Bedroom');
    });

    it('forwards hass to floor heading cards on every update', async () => {
      const hass1 = createCoverHass('Kitchen Blind');
      Registry.initialize(hass1, {});
      card.setConfig({ group_type: 'open', group_by_floors: true });
      internals.hass = hass1;
      await internals.updateComplete;

      const heading = internals._floorHeadingCards.get('_none');
      expect(heading).toBeTruthy();
      expect(heading?.hass).toBe(hass1);

      // Even when render key unchanged, heading needs fresh hass
      const hass2 = { ...hass1, states: { ...hass1.states } };
      internals.hass = hass2;
      await internals.updateComplete;
      expect(heading?.hass).toBe(hass2);
    });
  });
});
