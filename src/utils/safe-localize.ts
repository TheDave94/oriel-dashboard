// Rendering translated strings that contain a little markup.
//
// Translation text occasionally wraps a word in `<strong>` or `<em>`
// for emphasis. Those two bare tags are turned into real elements;
// everything else in the string is emitted as plain text, which Lit
// escapes. A translation therefore cannot introduce scripts, images,
// links or handler attributes into the editor pages that render it,
// however hostile the contributed string is.
//
// A tag only qualifies when it is written bare — exactly `<strong>`
// or `<em>`, with nothing between the name and the closing bracket —
// and is closed by the matching tag later in the same string. The
// contents are processed recursively, so an allowed tag may contain
// the other one.

import { html, type TemplateResult } from 'lit';

/**
 * One complete, bare `<strong>…</strong>` or `<em>…</em>` span. The
 * `>` right after the name is what leaves attributed spellings such
 * as `<strong class="x">` unmatched, and the back-reference requires
 * the closing tag to carry the same name. The lazy body keeps nested
 * allowed tags inside the outer match instead of ending it early.
 *
 * Built fresh on every call: the recursive rendering of a span's
 * contents runs the same scan, and a shared global expression would
 * have its `lastIndex` moved by the inner scan mid-iteration.
 */
function allowedSpanPattern(): RegExp {
  return /<(strong|em)>([\s\S]*?)<\/\1>/g;
}

/** Render one allowed span as its element, processing its contents first. */
function renderAllowedSpan(tag: string, innerText: string): TemplateResult {
  const inner = renderLocalized(innerText);
  return tag === 'strong' ? html`<strong>${inner}</strong>` : html`<em>${inner}</em>`;
}

/**
 * Turn a localized string into Lit template parts: `<strong>` and
 * `<em>` spans become elements, and all other text — including any
 * other markup, attributed tags, and unmatched allowed tags — stays
 * literal text.
 */
export function renderLocalized(input: string): TemplateResult {
  const allowedSpan = allowedSpanPattern();
  const parts: Array<string | TemplateResult> = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = allowedSpan.exec(input)) !== null) {
    if (match.index > cursor) parts.push(input.slice(cursor, match.index));
    parts.push(renderAllowedSpan(match[1] as string, match[2] as string));
    cursor = allowedSpan.lastIndex;
  }
  if (cursor < input.length) parts.push(input.slice(cursor));
  return html`${parts}`;
}
