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
//
// Shapes that several configs share are written once as facets or
// named vocabularies and composed (visibility conditions on cards,
// badges and sections; grid spans; header and background keywords),
// so each HA keyword set is documented in a single place. The
// composed names below keep HA's field names and optionality exactly.
// ====================================================================

// -- Shared vocabulary ---------------------------------------------------

/**
 * One visibility condition. `condition` names HA's condition type
 * ('state', 'numeric_state', 'user', …); the rest of the keys are that
 * condition's own vocabulary.
 */
export interface LovelaceCondition {
  /** HA condition kind selecting the evaluator ('state', 'user', …). */
  condition: string;
  [key: string]: any;
}

/** Conditions deciding whether HA renders an element at all. */
export type LovelaceVisibilityConditions = LovelaceCondition[];

/**
 * The visibility facet carried by cards, badges and sections alike:
 * when present, HA evaluates the conditions and omits the element
 * from the rendered dashboard unless they hold.
 */
export interface LovelaceVisibilityFields {
  /** Conditions deciding whether HA renders the element at all. */
  visibility?: LovelaceVisibilityConditions;
}

/**
 * An action payload in HA's action vocabulary (`action` picks the
 * behaviour, the remaining keys are that action's own options) —
 * used for badge tap actions.
 */
export type LovelaceActionConfig = Record<string, unknown>;

/**
 * Horizontal span of a card in a sections view grid: a column count,
 * or `'full'` to take the whole row width.
 */
export type LovelaceGridColumnSpan = number | 'full';

/**
 * Vertical span of a card in a sections view grid: a row count, or
 * `'auto'` to size the card by its content.
 */
export type LovelaceGridRowSpan = number | 'auto';

/** Placement of a card inside a sections view grid. */
export interface LovelaceGridOptions {
  /** Column span: a count, or 'full' to take the whole row. */
  columns?: LovelaceGridColumnSpan;
  /** Row span: a count, or 'auto' to size by content. */
  rows?: LovelaceGridRowSpan;
  /** Widest column span (in grid columns) this card may take. */
  max_columns?: number;
  /** Narrowest column span (in grid columns) this card may take. */
  min_columns?: number;
}

/**
 * One header-badge slot of a view: either a bare entity id (rendered
 * as a default entity badge) or a badge config for that badge kind.
 */
export type LovelaceViewBadge = string | Partial<LovelaceBadgeConfig>;

/**
 * A view background: a CSS background value string, or HA's
 * structured background form (see `LovelaceViewBackgroundConfig`).
 */
export type LovelaceViewBackground = string | LovelaceViewBackgroundConfig;

/**
 * Who may see a view: `true` for everyone, or a list of per-user
 * entries restricting the view to those users.
 */
export type LovelaceViewVisibility = boolean | ShowViewConfig[];

// -- Strategy input ------------------------------------------------------

/**
 * The strategy declaration HA hands to `generate()`: `type` names the
 * strategy implementation, and every remaining key is that
 * strategy's own saved options, forwarded verbatim.
 */
export interface LovelaceStrategyConfig {
  /** Strategy implementation identifier HA should run. */
  type: string;
  [key: string]: any;
}

// -- Generated output ----------------------------------------------------

/**
 * One card inside a section. `type` picks the card; every other key is
 * the card's own config vocabulary (open, like HA's type).
 */
export interface LovelaceCardConfig extends LovelaceVisibilityFields {
  /** Card implementation identifier ('tile', 'custom:…', …). */
  type: string;
  /** Grid placement inside a sections view. */
  grid_options?: LovelaceGridOptions;
  [key: string]: any;
}

/**
 * One badge in a view header. `type` picks the badge kind ('entity',
 * 'custom:…', …); remaining keys follow that badge's vocabulary.
 */
export interface LovelaceBadgeConfig extends LovelaceVisibilityFields {
  /** Badge kind identifier; absent badges are rendered as entity badges. */
  type?: string;
  /** Primary entity of entity-style badges. */
  entity?: string;
  /** Theme colour name (e.g. 'red', 'indigo'). */
  color?: string;
  /** Action config for taps, in HA's action vocabulary. */
  tap_action?: LovelaceActionConfig;
  [key: string]: any;
}

/** Grid spans a section may claim across a sections view. */
export interface LovelaceSectionSpanFields {
  /** Horizontal span across the view grid, in grid columns. */
  column_span?: number;
  /** Vertical span across the view grid, in grid rows. */
  row_span?: number;
}

/**
 * One section of a sections view: a titled column block that stacks
 * cards (and can itself carry visibility or spans).
 */
export interface LovelaceSectionConfig extends LovelaceVisibilityFields, LovelaceSectionSpanFields {
  /** Section kind identifier; generated sections leave this unset. */
  type?: string;
  /** Heading text shown above the section's cards, when present. */
  title?: string;
  /** Cards stacked inside the section, top to bottom. */
  cards?: LovelaceCardConfig[];
  [key: string]: any;
}

/** How a view presents itself in the tab bar and at its URL. */
export interface LovelaceViewIdentityFields {
  /** Tab label of the view. */
  title?: string;
  /** URL slug of the view (e.g. 'home' → /lovelace-home). */
  path?: string;
  /** Icon shown for the view in the tab bar, when set. */
  icon?: string;
  /** View layout kind — 'sections' (or 'panel', 'masonry', …). */
  type?: string;
  /** True for sub-views, which hide from the tab bar. */
  subview?: boolean;
}

/** The content a view renders: layout caps, badges, header and payload. */
export interface LovelaceViewContentFields {
  /** Column cap of a sections view on wide screens. */
  max_columns?: number;
  /** Opt-in dense masonry packing of sections (see utils/view-builder). */
  dense_section_placement?: boolean;
  /** Header badges: bare entity ids or badge configs. */
  badges?: LovelaceViewBadge[];
  /** Layout of the view header row above the content. */
  header?: LovelaceViewHeaderConfig;
  /** Sections of a sections-layout view, left to right. */
  sections?: LovelaceSectionConfig[];
  /** Cards of a non-sections layout view. */
  cards?: LovelaceCardConfig[];
  /** Nested strategy declaration this view delegates generation to. */
  strategy?: LovelaceStrategyConfig;
}

/** Presentation and access framing around a view's content. */
export interface LovelaceViewChromeFields {
  /** View background: CSS value string or HA's structured form. */
  background?: LovelaceViewBackground;
  /** Who may see the view: everyone (true) or a user list. */
  visible?: LovelaceViewVisibility;
  /** Where the view's back button leads (sub-views). */
  back_path?: string;
}

/**
 * One view (tab) of the dashboard — in sections layout, plus the
 * legacy fields HA still accepts on view configs. Written as the
 * composition of its identity, content and chrome facets.
 */
export type LovelaceViewConfig = LovelaceViewIdentityFields & LovelaceViewContentFields & LovelaceViewChromeFields;

/** The whole dashboard the strategy returns from generate(). */
export interface LovelaceConfig {
  /** Dashboard title shown in the browser/app chrome, when set. */
  title?: string;
  /** Ordered views (tabs) making up the dashboard. */
  views: LovelaceViewConfig[];
  /** Dashboard-wide background, in HA's CSS string form, when set. */
  background?: string;
}

// -- Header & background vocabulary --------------------------------------

/**
 * Header layout keyword: badges and the header card anchored to the
 * `'start'` or `'center'`, or `'responsive'` to adapt the arrangement
 * to narrow screens.
 */
export type LovelaceHeaderLayout = 'start' | 'center' | 'responsive';

/** Which edge of the header the badges row sits on: `'top'` or `'bottom'`. */
export type LovelaceHeaderBadgesPosition = 'bottom' | 'top';

/** Whether header badges may flow onto multiple lines (`'wrap'`). */
export type LovelaceHeaderBadgesWrap = 'wrap' | 'nowrap';

/** Layout of a sections view header. */
export interface LovelaceViewHeaderConfig {
  /** Card rendered in the header itself, when configured. */
  card?: LovelaceCardConfig;
  /** Header layout: 'responsive' adapts to narrow screens. */
  layout?: LovelaceHeaderLayout;
  /** Edge of the header the badges row sits on. */
  badges_position?: LovelaceHeaderBadgesPosition;
  /** Whether header badges may wrap onto multiple lines. */
  badges_wrap?: LovelaceHeaderBadgesWrap;
}

/** Background image sizing keyword, as in CSS `background-size`. */
export type LovelaceBackgroundSize = 'auto' | 'cover' | 'contain';

/** Background tiling keyword, as in CSS `background-repeat`. */
export type LovelaceBackgroundRepeat = 'repeat' | 'no-repeat';

/** Background scroll behaviour keyword, as in CSS `background-attachment`. */
export type LovelaceBackgroundAttachment = 'scroll' | 'fixed';

/** Structured view background, mirroring HA's background editor. */
export interface LovelaceViewBackgroundConfig {
  /** Background image (URL or frontend path) layered behind the view. */
  image?: string;
  /** Background layer opacity in percent (0–100). */
  opacity?: number;
  /** Background image sizing keyword ('cover' fills, 'contain' fits). */
  size?: LovelaceBackgroundSize;
  /** Background alignment/position value for the image layer. */
  alignment?: string;
  /** Background tiling keyword ('no-repeat' draws the image once). */
  repeat?: LovelaceBackgroundRepeat;
  /** Whether the background scrolls with the view or stays fixed. */
  attachment?: LovelaceBackgroundAttachment;
}

/** Restricts a view to specific HA users. */
export interface ShowViewConfig {
  /** HA user id this entry grants the view to. */
  user?: string;
}
