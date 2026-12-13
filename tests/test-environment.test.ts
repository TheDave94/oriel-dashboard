// ====================================================================
// Tests — the unit environment's localStorage is happy-dom's, on any Node
// ====================================================================
// Node 25 switched its own Web Storage on by default. Without
// --localstorage-file the global `localStorage` it installs is
// undefined, and it shadows happy-dom's, so every suite that touches
// storage threw on Node 25+ (44 tests in 4 files on Node 26.10.0).
// vitest.config.ts starts the workers with the Node feature off on
// those versions. This pins the result rather than the flag: whatever
// Node runs the suite, storage must work.
// ====================================================================

import { describe, it, expect, afterEach } from 'vitest';

describe('unit test environment', () => {
  afterEach(() => {
    localStorage.removeItem('oriel_env_probe');
  });

  it('provides a working localStorage', () => {
    expect(localStorage).toBeDefined();
    localStorage.setItem('oriel_env_probe', '1');
    expect(localStorage.getItem('oriel_env_probe')).toBe('1');
  });

  it('is the same storage the window exposes', () => {
    expect(window.localStorage).toBe(localStorage);
  });
});
