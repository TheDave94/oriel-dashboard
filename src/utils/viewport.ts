// Layout choices that depend on the width the dashboard loads at.
//
// Generation runs when the dashboard loads, so the answer is read
// once from the current window width: a phone gets the phone layout
// and a wide screen the wide one. Resizing the window afterwards
// does not regenerate anything.

/** Widths below this many pixels count as phone-width. */
const PHONE_WIDTH_LIMIT_PX = 640;

/** True when there is a window and it is narrower than the phone limit. */
export function isPhoneViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < PHONE_WIDTH_LIMIT_PX;
}

/**
 * A fragment to spread into a card config that makes the card span
 * the full row on phone-width viewports and leaves the responsive
 * grid to decide otherwise. Useful for tiles whose names would be
 * squeezed by a two-across layout on a narrow screen.
 */
export function phoneFullWidth(): { grid_options?: { columns: 'full' } } {
  return isPhoneViewport() ? { grid_options: { columns: 'full' } } : {};
}
