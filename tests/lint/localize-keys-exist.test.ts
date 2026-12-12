// ====================================================================
// Tests — every localize() key the source uses exists in the catalogues
// ====================================================================
// `localize()` returns '' on a miss (F2-root), and most call sites carry a
// `|| 'English fallback'`. That combination hides a whole class of defect:
// the string looks fine in English and is simply English for every other
// language, because the key was never written into the catalogues.
//
// Measured when this test was added: 57 editor strings were in that state —
// six editor tabs (Floorplan, Mode order, Per user, Notifications, Room
// overrides, parts of Section order) fell back to hardcoded English for
// German users. Nothing failed; nothing looked broken.
//
// This test fails on the next one.
// ====================================================================

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import en from '../../src/translations/en.json';
import de from '../../src/translations/de.json';

const SRC = join(import.meta.dirname, '..', '..', 'src');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (entry.endsWith('.ts') && !entry.endsWith('.d.ts')) out.push(full);
  }
  return out;
}

/** Every statically written `localize('a.b.c')` key in src/. */
function usedKeys(): Map<string, string> {
  const keys = new Map<string, string>();
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/localize\(\s*'([a-zA-Z0-9_.]+)'/g)) {
      const key = match[1] as string;
      // A key ending in '.' is composed at runtime (`'humidity.' + status`);
      // the pieces are catalogued, the prefix is not a key.
      if (key.endsWith('.')) continue;
      keys.set(key, file);
    }
  }
  return keys;
}

function hasKey(catalog: unknown, key: string): boolean {
  let cur: unknown = catalog;
  for (const part of key.split('.')) {
    if (typeof cur !== 'object' || cur === null) return false;
    cur = (cur as Record<string, unknown>)[part];
    if (cur === undefined) return false;
  }
  return true;
}

describe('localize() keys', () => {
  const keys = usedKeys();

  it('found keys to check', () => {
    expect(keys.size).toBeGreaterThan(200);
  });

  it('every key used in src/ exists in en.json', () => {
    const missing = [...keys.entries()]
      .filter(([key]) => !hasKey(en, key))
      .map(([key, file]) => `${key} (${file.replace(SRC, 'src')})`);
    expect(missing, `missing from en.json:\n${missing.join('\n')}`).toEqual([]);
  });

  it('every key used in src/ exists in de.json', () => {
    const missing = [...keys.entries()]
      .filter(([key]) => !hasKey(de, key))
      .map(([key, file]) => `${key} (${file.replace(SRC, 'src')})`);
    expect(missing, `missing from de.json:\n${missing.join('\n')}`).toEqual([]);
  });
});
