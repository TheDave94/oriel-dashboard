// ====================================================================
// Lovelace configuration types
// ====================================================================
// The Lovelace config objects the strategy works with, in both
// directions:
// - OUTPUT — what the strategy emits: badges, cards, sections, views,
//   and the dashboard that wraps them (`LovelaceConfig`).
// - INPUT — what HA passes in: the strategy declaration itself
//   (`LovelaceStrategyConfig`).
//
// Field-for-field these follow HA's public config shapes (view, card,
// section, badge configs in the frontend's `data/lovelace/config/`).
// Card, badge and strategy configs keep an open index signature, like
// HA's own types: every card type carries its own option vocabulary,
// and the strategy forwards user configs verbatim rather than
// validating them.
// ====================================================================

// -- Strategy input -----------------------------------------------------

/**
 * The strategy declaration HA hands to `generate()`: the strategy type
 * plus whatever options the user saved with it.
 */
export interface LovelaceStrategyConfig {
  type: string;
  [key: string]: any;
}

// -- Generated output ---------------------------------------------------

/**
 * One card inside a section. `type` picks the card; every other key is
 * the card's own config vocabulary (open, like HA's type).
 */
export interface LovelaceCardConfig {
  type: string;
  /** Grid placement inside a sections view. */
  grid_options?: LovelaceGridOptions;
  /** Conditions deciding whether HA renders the card at all. */
  visibility?: LovelaceCondition[];
  [key: string]: any;
}

/**
 * One badge in a view header. `type` picks the badge kind ('entity',
 * 'custom:…', …); remaining keys follow that badge's vocabulary.
 */
export interface LovelaceBadgeConfig {
  type?: string;
  /** Primary entity of entity-style badges. */
  entity?: string;
  /** Theme colour name (e.g. 'red', 'indigo'). */
  color?: string;
  /** Action config for taps, in HA's action vocabulary. */
  tap_action?: Record<string, unknown>;
  /** Conditions deciding whether HA renders the badge at all. */
  visibility?: LovelaceCondition[];
  [key: string]: any;
}

/**
 * One section of a sections view: a titled column block that stacks
 * cards (and can itself carry visibility or spans).
 */
export interface LovelaceSectionConfig {
  type?: string;
  title?: string;
  cards?: LovelaceCardConfig[];
  /** Horizontal span across the view grid. */
  column_span?: number;
  /** Vertical span across the view grid. */
  row_span?: number;
  visibility?: LovelaceCondition[];
  [key: string]: any;
}

/**
 * One view (tab) of the dashboard — in sections layout, plus the
 * legacy fields HA still accepts on view configs.
 */
export interface LovelaceViewConfig {
  title?: string;
  /** URL slug of the view (e.g. 'home' → /lovelace-home). */
  path?: string;
  icon?: string;
  /** View layout kind — 'sections' (or 'panel', 'masonry', …). */
  type?: string;
  /** True for sub-views, which hide from the tab bar. */
  subview?: boolean;
  /** Column cap of a sections view on wide screens. */
  max_columns?: number;
  /** Opt-in dense masonry packing of sections (see utils/view-builder). */
  dense_section_placement?: boolean;
  /** Header badges: bare entity ids or badge configs. */
  badges?: (string | Partial<LovelaceBadgeConfig>)[];
  header?: LovelaceViewHeaderConfig;
  sections?: LovelaceSectionConfig[];
  cards?: LovelaceCardConfig[];
  strategy?: LovelaceStrategyConfig;
  /** View background: CSS value string or HA's structured form. */
  background?: string | LovelaceViewBackgroundConfig;
  /** Who may see the view: everyone (true) or a user list. */
  visible?: boolean | ShowViewConfig[];
  /** Where the view's back button leads (sub-views). */
  back_path?: string;
}

/** The whole dashboard the strategy returns from generate(). */
export interface LovelaceConfig {
  title?: string;
  views: LovelaceViewConfig[];
  background?: string;
}

// -- Supporting types ---------------------------------------------------

/** Placement of a card inside a sections view grid. */
export interface LovelaceGridOptions {
  /** Column span: a count, or 'full' to take the whole row. */
  columns?: number | 'full';
  /** Row span: a count, or 'auto' to size by content. */
  rows?: number | 'auto';
  max_columns?: number;
  min_columns?: number;
}

/**
 * One visibility condition. `condition` names HA's condition type
 * ('state', 'numeric_state', 'user', …); the rest of the keys are that
 * condition's own vocabulary.
 */
export interface LovelaceCondition {
  condition: string;
  [key: string]: any;
}

/** Layout of a sections view header. */
export interface LovelaceViewHeaderConfig {
  card?: LovelaceCardConfig;
  /** Header layout: 'responsive' adapts to narrow screens. */
  layout?: 'start' | 'center' | 'responsive';
  badges_position?: 'bottom' | 'top';
  badges_wrap?: 'wrap' | 'nowrap';
}

/** Structured view background, mirroring HA's background editor. */
export interface LovelaceViewBackgroundConfig {
  image?: string;
  /** Background layer opacity in percent (0–100). */
  opacity?: number;
  size?: 'auto' | 'cover' | 'contain';
  alignment?: string;
  repeat?: 'repeat' | 'no-repeat';
  attachment?: 'scroll' | 'fixed';
}

/** Restricts a view to specific HA users. */
export interface ShowViewConfig {
  user?: string;
}
