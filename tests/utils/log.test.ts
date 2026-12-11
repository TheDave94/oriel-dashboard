// ====================================================================
// Tests — the single logging switch
// ====================================================================
// Twenty call sites used to write to console.warn directly, so a user who
// wanted a quiet console had no switch. These assert the two halves of the
// contract: output is untouched by default, and 'oriel_quiet' silences it.
// ====================================================================

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { orielWarn, orielError, __resetQuietForTesting } from '../../src/utils/log';

beforeEach(() => {
  localStorage.clear();
  __resetQuietForTesting();
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  __resetQuietForTesting();
});

describe('logging', () => {
  it('warns by default, with the message untouched', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    orielWarn('[oriel] something happened', { a: 1 });
    expect(spy).toHaveBeenCalledWith('[oriel] something happened', { a: 1 });
  });

  it('errors by default', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    orielError('[oriel] failed');
    expect(spy).toHaveBeenCalledWith('[oriel] failed');
  });

  it('says nothing at all when oriel_quiet is set', () => {
    localStorage.setItem('oriel_quiet', '1');
    __resetQuietForTesting();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    orielWarn('[oriel] quiet please');
    orielError('[oriel] quiet too');
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it('only the value "1" silences', () => {
    localStorage.setItem('oriel_quiet', 'true');
    __resetQuietForTesting();
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    orielWarn('[oriel] still talking');
    expect(spy).toHaveBeenCalled();
  });
});
