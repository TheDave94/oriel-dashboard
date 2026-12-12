// ============================================================================
// Tests — OverviewSection builders
// ============================================================================
// Verifies the overview section assembly: custom cards rendering, clock
// visibility, favorites bubble rewiring, search card gating, alarm entity
// guards, and summary config passthrough.
// ============================================================================

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { Registry } from '../../src/Registry';
import { createCustomCardsSection, createOverviewSection } from '../../src/sections/OverviewSection';
import { makeHass } from '../fixtures/hass';
import { bubbleHashFor } from '../../src/utils/bubble-integration';
import { localize } from '../../src/utils/localize';

beforeEach(() => {
  Registry.resetForTesting();
});

describe('createCustomCardsSection', () => {
  it('returns null for empty card array', () => {
    expect(createCustomCardsSection([])).toBeNull();
  });

  it('returns null when no cards have parsed_config', () => {
    const cards = [
      { yaml: 'not parsed' },
      { yaml: 'also not parsed' },
      { title: 'No config' },
    ];
    expect(createCustomCardsSection(cards as never)).toBeNull();
  });

  it('returns null when all parsed_configs are empty arrays', () => {
    const cards = [
      { parsed_config: [] },
      { parsed_config: [] },
    ];
    expect(createCustomCardsSection(cards as never)).toBeNull();
  });

  it('renders section when at least one card has content', () => {
    const section = createCustomCardsSection([
      { parsed_config: [] },
      { parsed_config: { type: 'markdown', content: 'Hello' } },
    ] as never);
    
    expect(section).not.toBeNull();
    expect(section?.type).toBe('grid');
    expect(section?.cards?.length).toBeGreaterThan(1);
  });

  it('emits heading first followed by card content', () => {
    const section = createCustomCardsSection([
      { parsed_config: { type: 'markdown', content: 'Test content' } },
    ] as never);
    
    expect(section).not.toBeNull();
    expect(section?.cards?.[0].type).toBe('heading');
    expect(section?.cards?.[1]).toMatchObject({ 
      type: 'markdown', 
      content: 'Test content' 
    });
  });

  it('uses custom heading text and icon when provided', () => {
    const section = createCustomCardsSection(
      [{ parsed_config: { type: 'markdown', content: 'x' } }] as never,
      'My Custom Section',
      'mdi:star',
    );
    
    expect(section?.cards?.[0]).toMatchObject({
      type: 'heading',
      heading: 'My Custom Section',
      icon: 'mdi:star',
    });
  });

  it('emits per-card heading when card has a title', () => {
    const section = createCustomCardsSection([
      {
        title: 'Card Title',
        parsed_config: { type: 'markdown', content: 'body' },
      },
    ] as never);
    
    expect(section?.cards).toHaveLength(3);
    expect(section?.cards?.[0].type).toBe('heading'); // section heading
    expect(section?.cards?.[1]).toMatchObject({ 
      type: 'heading', 
      heading: 'Card Title' 
    });
    expect(section?.cards?.[2]).toMatchObject({ type: 'markdown' });
  });

  it('spreads array parsed_configs as multiple cards', () => {
    const section = createCustomCardsSection([
      { 
        parsed_config: [
          { type: 'markdown', content: 'first' },
          { type: 'markdown', content: 'second' },
        ] 
      },
    ] as never);
    
    expect(section?.cards).toHaveLength(3); // heading + 2 cards
    expect(section?.cards?.[1]).toMatchObject({ content: 'first' });
    expect(section?.cards?.[2]).toMatchObject({ content: 'second' });
  });

  it('omits heading when hideHeading is true', () => {
    const section = createCustomCardsSection(
      [{ parsed_config: { type: 'markdown', content: 'x' } }] as never,
      undefined,
      undefined,
      true, // hideHeading
    );
    
    expect(section?.cards?.[0].type).toBe('markdown');
  });
});

describe('createOverviewSection', () => {
  it('returns a grid section structure', () => {
    const hass = makeHass({});
    Registry.initialize(hass, {});
    
    const section = createOverviewSection({
      someSensorId: null,
      showSearchCard: false,
      config: {},
      hass,
      registry: Registry.reader(),
    });
    
    expect(section?.type).toBe('grid');
    expect(Array.isArray(section?.cards)).toBe(true);
  });

  it('omits clock card and overview heading when show_clock_card is false', () => {
    const hass = makeHass({});
    Registry.initialize(hass, {});
    
    const section = createOverviewSection({
      someSensorId: null,
      showSearchCard: false,
      config: { show_clock_card: false },
      hass,
      registry: Registry.reader(),
    });
    
    const hasClock = section?.cards.some(c => c.type === 'clock');
    expect(hasClock).toBe(false);
    
    const overviewHeading = localize('sections.overview');
    const hasOverviewHeading = section?.cards.some(
      c => c.type === 'heading' && c.heading === overviewHeading
    );
    expect(hasOverviewHeading).toBe(false);
  });

  it('includes clock card when show_clock_card is not disabled', () => {
    const hass = makeHass({});
    Registry.initialize(hass, {});
    
    const section = createOverviewSection({
      someSensorId: null,
      showSearchCard: false,
      config: {},
      hass,
      registry: Registry.reader(),
    });
    
    const hasClock = section?.cards.some(c => c.type === 'clock');
    expect(hasClock).toBe(true);
  });
});

describe('createOverviewSection — favorites bubble rewiring', () => {
  let spy: ReturnType<typeof vi.spyOn> | undefined;
  
  function installBubbleCard(): void {
    const realGet = customElements.get.bind(customElements);
    spy = vi.spyOn(customElements, 'get').mockImplementation((tag) => {
      if (tag === 'bubble-card') {
        return HTMLElement as unknown as CustomElementConstructor;
      }
      return realGet(tag);
    });
  }
  
  afterEach(() => {
    spy?.mockRestore();
    spy = undefined;
  });

  function getFavoriteTiles(section: { cards?: Array<Record<string, unknown>> } | null): Record<string, Record<string, unknown>> {
    const tiles: Record<string, Record<string, unknown>> = {};
    for (const card of section?.cards ?? []) {
      if (card.type === 'tile' && typeof card.entity === 'string') {
        tiles[card.entity] = card;
      }
    }
    return tiles;
  }

  const favoriteEntities = [
    'light.favorite',
    'climate.living',
    'cover.blinds',
    'fan.ceiling',
    'media_player.tv',
    'switch.plug',
    'sensor.temp',
  ];

  function buildHassWithFavorites(): ReturnType<typeof makeHass> {
    return makeHass({
      entities: favoriteEntities.map(id => ({ entity_id: id })),
    });
  }

  it('adds navigate tap_action to actionable favorites when bubble enabled and installed', () => {
    installBubbleCard();
    const hass = buildHassWithFavorites();
    Registry.initialize(hass, { use_bubble_drawers: true });
    
    const section = createOverviewSection({
      someSensorId: null,
      showSearchCard: false,
      config: {
        use_bubble_drawers: true,
        favorite_entities: favoriteEntities,
        show_light_summary: false,
        show_covers_summary: false,
        show_security_summary: false,
        show_battery_summary: false,
        show_clock_card: false,
      },
      hass,
      registry: Registry.reader(),
    });
    
    const tiles = getFavoriteTiles(section);
    
    // Actionable domains get bubble navigation
    for (const id of ['light.favorite', 'climate.living', 'cover.blinds', 'fan.ceiling', 'media_player.tv']) {
      expect(tiles[id]?.tap_action).toEqual({
        action: 'navigate',
        navigation_path: bubbleHashFor(id),
      });
    }
    
    // Non-actionable domains remain without tap_action
    for (const id of ['switch.plug', 'sensor.temp']) {
      expect(tiles[id]).toBeDefined();
      expect(tiles[id]).not.toHaveProperty('tap_action');
    }
  });

  it('does not add tap_action when bubble drawers disabled', () => {
    installBubbleCard();
    const hass = buildHassWithFavorites();
    Registry.initialize(hass, {});
    
    const section = createOverviewSection({
      someSensorId: null,
      showSearchCard: false,
      config: {
        favorite_entities: favoriteEntities,
        show_light_summary: false,
        show_covers_summary: false,
        show_security_summary: false,
        show_battery_summary: false,
        show_clock_card: false,
      },
      hass,
      registry: Registry.reader(),
    });
    
    const tiles = getFavoriteTiles(section);
    for (const id of favoriteEntities) {
      expect(tiles[id]).not.toHaveProperty('tap_action');
    }
  });

  it('does not add tap_action when bubble-card not installed', () => {
    const hass = buildHassWithFavorites();
    Registry.initialize(hass, { use_bubble_drawers: true });
    
    const section = createOverviewSection({
      someSensorId: null,
      showSearchCard: false,
      config: {
        use_bubble_drawers: true,
        favorite_entities: favoriteEntities,
        show_light_summary: false,
        show_covers_summary: false,
        show_security_summary: false,
        show_battery_summary: false,
        show_clock_card: false,
      },
      hass,
      registry: Registry.reader(),
    });
    
    const tiles = getFavoriteTiles(section);
    for (const id of favoriteEntities) {
      expect(tiles[id]).not.toHaveProperty('tap_action');
    }
  });

  it('applies native visibility gating to favorites with conditions', () => {
    const hass = buildHassWithFavorites();
    Registry.initialize(hass, {});
    
    const section = createOverviewSection({
      someSensorId: null,
      showSearchCard: false,
      config: {
        favorite_entities: [
          'light.favorite',
          { entity: 'switch.plug', show_when: 'on' },
          { entity: 'fan.ceiling', show_when: ['on', 'auto'] },
          {
            entity: 'climate.living',
            visibility: [{ condition: 'state', entity: 'input_select.mode', state: 'night' }],
          },
        ],
        show_light_summary: false,
        show_covers_summary: false,
        show_security_summary: false,
        show_battery_summary: false,
        show_clock_card: false,
      },
      hass,
      registry: Registry.reader(),
    });
    
    const tiles = getFavoriteTiles(section);
    
    // Bare entity: no visibility
    expect(tiles['light.favorite']).not.toHaveProperty('visibility');
    
    // Shorthand show_when: self-state condition
    expect(tiles['switch.plug'].visibility).toEqual([
      { condition: 'state', entity: 'switch.plug', state: 'on' },
    ]);
    
    // Array show_when: any-of states
    expect(tiles['fan.ceiling'].visibility).toEqual([
      { condition: 'state', entity: 'fan.ceiling', state: ['on', 'auto'] },
    ]);
    
    // Raw visibility passthrough
    expect(tiles['climate.living'].visibility).toEqual([
      { condition: 'state', entity: 'input_select.mode', state: 'night' },
    ]);
  });
});

describe('createOverviewSection — emit-time guards', () => {
  const realGet = customElements.get.bind(customElements);
  let spy: ReturnType<typeof vi.spyOn> | undefined;
  
  afterEach(() => {
    spy?.mockRestore();
    spy = undefined;
  });

  function buildSection(
    config: Record<string, unknown>,
    entities: Array<{ entity_id: string }> = [],
    showSearchCard = false,
  ): Array<Record<string, unknown>> {
    const hass = makeHass({ entities });
    Registry.initialize(hass, config);
    const section = createOverviewSection({
      someSensorId: null,
      showSearchCard,
      config,
      hass,
      registry: Registry.reader(),
    });
    return (section?.cards ?? []) as Array<Record<string, unknown>>;
  }

  describe('search card installation gate', () => {
    function mockSearchCardInstalled(installed: boolean): void {
      spy = vi.spyOn(customElements, 'get').mockImplementation((tag) =>
        tag === 'search-card' && installed
          ? (HTMLElement as unknown as CustomElementConstructor)
          : realGet(tag),
      );
    }

    it('emits custom:search-card when the element is registered', () => {
      mockSearchCardInstalled(true);
      const types = buildSection({}, [], true).map(c => c.type);
      expect(types).toContain('custom:search-card');
    });

    it('falls back to markdown tip when search-card is not installed', () => {
      mockSearchCardInstalled(false);
      const types = buildSection({}, [], true).map(c => c.type);
      expect(types).not.toContain('custom:search-card');
      expect(types).toContain('markdown');
    });

    it('always uses markdown for tip variant regardless of installation', () => {
      mockSearchCardInstalled(true);
      const types = buildSection({ search_card_variant: 'tip' }, [], true).map(c => c.type);
      expect(types).not.toContain('custom:search-card');
      expect(types).toContain('markdown');
    });
  });

  describe('alarm_entity existence guard', () => {
    it('emits alarm tile when the configured entity exists', () => {
      const cards = buildSection(
        { alarm_entity: 'alarm_control_panel.home' },
        [{ entity_id: 'alarm_control_panel.home' }],
      );
      
      const hasAlarmTile = cards.some(
        c => c.type === 'tile' && c.entity === 'alarm_control_panel.home'
      );
      expect(hasAlarmTile).toBe(true);
    });

    it('omits dead alarm tile and does not force overview heading', () => {
      const overviewHeading = localize('sections.overview');
      
      // Dead alarm + clock off: no tile, no heading
      const deadCards = buildSection(
        { alarm_entity: 'alarm_control_panel.missing', show_clock_card: false },
        [],
      );
      
      expect(deadCards.some(c => c.entity === 'alarm_control_panel.missing')).toBe(false);
      expect(deadCards.some(c => c.type === 'heading' && c.heading === overviewHeading)).toBe(false);
      
      // Present alarm + clock off: tile AND heading appear
      const presentCards = buildSection(
        { alarm_entity: 'alarm_control_panel.home', show_clock_card: false },
        [{ entity_id: 'alarm_control_panel.home' }],
      );
      
      expect(presentCards.some(
        c => c.type === 'tile' && c.entity === 'alarm_control_panel.home'
      )).toBe(true);
      expect(presentCards.some(
        c => c.type === 'heading' && c.heading === overviewHeading
      )).toBe(true);
    });
  });

  describe('summary card config passthrough', () => {
    function getSummaryCards(config: Record<string, unknown>): Array<Record<string, unknown>> {
      const cards = buildSection(config);
      const stacks = cards.filter(c => c.type === 'horizontal-stack');
      return stacks.flatMap(s => (s as { cards: Array<Record<string, unknown>> }).cards);
    }

    it('forwards unavailable_batteries_bucket to batteries summary', () => {
      const summaries = getSummaryCards({ unavailable_batteries_bucket: 'critical' });
      const batteryCard = summaries.find(c => c.summary_type === 'batteries');
      expect(batteryCard?.unavailable_batteries_bucket).toBe('critical');
    });

    it('forwards security_extra_entities to security summary', () => {
      const summaries = getSummaryCards({ 
        security_extra_entities: ['switch.oven', 'lock.door'] 
      });
      const securityCard = summaries.find(c => c.summary_type === 'security');
      expect(securityCard?.security_extra_entities).toEqual(['switch.oven', 'lock.door']);
    });
  });
});
