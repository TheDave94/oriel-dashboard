// ====================================================================
// Tests — the element manifest matches the source
// ====================================================================
// Registration happens at import time in 20-odd modules, so nothing can
// enumerate it at runtime. The manifest in src/elements.ts is therefore
// checked against the source instead: every customElements.define() in
// src/ must be listed, and every listed tag must exist. Adding an element
// without listing it — or deleting one without removing its entry — fails
// here rather than being discovered by a user whose card does not exist.
// ====================================================================

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { ORIEL_ELEMENTS } from '../src/elements';

const SRC = join(import.meta.dirname, '..', 'src');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (entry.endsWith('.ts')) out.push(full);
  }
  return out;
}

/** Every tag the source actually defines. */
function definedTags(): string[] {
  const tags: string[] = [];
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/customElements\.define\(\s*'([^']+)'/g)) {
      tags.push(match[1] as string);
    }
  }
  return tags;
}

describe('element manifest', () => {
  const defined = definedTags().sort();
  const listed = [...ORIEL_ELEMENTS].sort();

  it('lists every element the source defines', () => {
    expect(defined).toEqual(listed);
  });

  it('lists nothing it does not define', () => {
    expect(listed.filter((tag) => !defined.includes(tag))).toEqual([]);
  });

  it('has no duplicates', () => {
    expect(new Set(ORIEL_ELEMENTS).size).toBe(ORIEL_ELEMENTS.length);
  });

  it('keeps the ll-strategy- naming HA requires', () => {
    const strategies = ORIEL_ELEMENTS.filter((tag) => tag.startsWith('ll-strategy-'));
    expect(strategies.length).toBeGreaterThan(0);
    for (const tag of strategies) {
      expect(tag).toMatch(/^ll-strategy-(dashboard|view|section)-oriel($|-)/);
    }
  });
});
