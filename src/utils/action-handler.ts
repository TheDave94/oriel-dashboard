// Binding tap / hold / double-tap gestures to a node.
//
// Home Assistant's frontend provides one shared `action-handler`
// element. Giving it a node and an options object makes that node
// emit `action` events whose `detail.action` is 'tap', 'hold' or
// 'double_tap'; a focusable node also answers Enter / Space with a
// tap. The cards using this helper (area, summary, sparkline and
// zone-presence) all read that detail field and branch on the three
// values above, and they pass options such as `{ hasHold: true }` to
// say which gestures to recognise.
//
// The shared element is found in the document body, or created there
// when the frontend has not installed one yet, and is then reused
// for every later binding in the page.

export interface ActionHandlerOptions {
  hasHold?: boolean;
  hasDoubleClick?: boolean;
  disabled?: boolean;
}

/** The slice of HA's shared gesture element this module relies on. */
type SharedGestureElement = HTMLElement & {
  bind: (el: HTMLElement, opts: ActionHandlerOptions) => void;
};

let sharedElement: SharedGestureElement | null = null;

function resolveSharedElement(): SharedGestureElement {
  if (sharedElement) return sharedElement;
  const existing = document.body.querySelector('action-handler') as SharedGestureElement | null;
  if (existing) {
    sharedElement = existing;
    return sharedElement;
  }
  const created = document.createElement('action-handler') as SharedGestureElement;
  document.body.appendChild(created);
  sharedElement = created;
  return sharedElement;
}

/**
 * Hand `el` to HA's shared gesture element together with `opts`.
 * When the element in the document is not (yet) upgraded to the
 * custom element that provides `bind`, binding is simply skipped.
 */
export function bindActionHandler(el: HTMLElement, opts: ActionHandlerOptions): void {
  const handler = resolveSharedElement();
  // Call through the element so its `bind` keeps its own receiver.
  if (typeof handler.bind === 'function') {
    handler.bind(el, opts);
  }
}

/**
 * Forget the cached shared element so the next bind looks it up in
 * the document again. The element itself stays in the body; this
 * only matters to test harnesses that rebuild the DOM between cases.
 */
export function _resetActionHandlerForTesting(): void {
  sharedElement = null;
}

/** Payload carried by the `action` events the binding produces. */
export type ActionHandlerEventDetail = {
  action: 'tap' | 'hold' | 'double_tap';
};

export type ActionHandlerEvent = CustomEvent<ActionHandlerEventDetail>;
