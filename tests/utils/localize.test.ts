// ============================================================================
// Tests — localize() miss-semantics
// ============================================================================
// localize() returns '' (empty string) on a translation miss — NOT the key —
// so the `localize(key) || 'fallback'` idiom fires and raw keys never leak
// into the UI. This is the required-gate guard for that contract.
// ============================================================================

import { describe, it, expect, vi } from 'vitest';

import { setupLocalize, localize } from '../../src/utils/localize';

// A key guaranteed absent from all language catalogues.
const ABSENT_KEY = 'nonexistent.section.key.test123';

describe('localize() — translation lookup and miss behavior', () => {
  it('returns the translated string for a present key in English', () => {
    setupLocalize({ locale: { language: 'en' } } as never);
    const result = localize('sections.routines');
    expect(result).toBe('Routines');
    expect(result).not.toBe('sections.routines');
    expect(result.length).toBeGreaterThan(0);
  });

  it('returns empty string for a missing key (not the key itself)', () => {
    setupLocalize({ locale: { language: 'en' } } as never);
    const result = localize(ABSENT_KEY);
    expect(result).toBe('');
    expect(result).not.toBe(ABSENT_KEY);
    expect(result).toBeFalsy();
  });

  it('enables the fallback idiom: localize(key) || default fires on miss', () => {
    setupLocalize({ locale: { language: 'en' } } as never);
    
    // Miss case: fallback should fire
    const missResult = localize(ABSENT_KEY) || 'Default Label';
    expect(missResult).toBe('Default Label');
    
    // Hit case: translation should win over fallback
    const hitResult = localize('sections.routines') || 'Default Label';
    expect(hitResult).toBe('Routines');
  });

  it('falls back to English catalogue when language is unknown', () => {
    setupLocalize({ locale: { language: 'xx' } } as never);
    
    // Known key in English should be returned via fallback
    expect(localize('sections.routines')).toBe('Routines');
    
    // Missing key still returns empty string
    expect(localize(ABSENT_KEY)).toBe('');
  });

  it('falls back to English when key is missing in active language', () => {
    setupLocalize({ locale: { language: 'de' } } as never);
    
    // German translation exists for overview
    expect(localize('sections.overview')).toBe('Übersicht');
    
    // Key present in English but not German should fallback to English
    // (sections.routines exists in en; if missing in de, fallback applies)
    const routines = localize('sections.routines');
    expect(routines).toBeTruthy();
    expect(routines).not.toBe('');
  });

  it('returns empty string when localize has not been initialized', async () => {
    // Reset modules to get a fresh singleton with no active language
    vi.resetModules();
    const fresh = await import('../../src/utils/localize');
    
    const result = fresh.localize(ABSENT_KEY);
    expect(result).toBe('');
    expect(result).not.toBe(ABSENT_KEY);
  });

  it('supports the computeLabel pattern: fallback to field name on miss', () => {
    setupLocalize({ locale: { language: 'en' } } as never);
    
    // Simulate editor computeLabel: try translation, fall back to field name
    const labelFor = (fieldName: string) => 
      localize(`editor.fields.${fieldName}`) || fieldName;
    
    expect(labelFor('brightness')).toBe('brightness');
    expect(labelFor('temperature')).toBe('temperature');
    expect(labelFor('custom_field')).toBe('custom_field');
  });

  it('handles deeply nested keys correctly', () => {
    setupLocalize({ locale: { language: 'en' } } as never);
    
    // Missing intermediate segments should return empty, not throw
    expect(localize('a.b.c.d.e.f')).toBe('');
    expect(localize('sections.nonexistent.deep.path')).toBe('');
    expect(localize('')).toBe('');
  });
});
