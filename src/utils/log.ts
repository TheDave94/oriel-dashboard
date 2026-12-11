// ====================================================================
// Logging
// ====================================================================
// One place that decides whether Oriel talks to the console.
//
// Before this, 20 call sites wrote to console.warn directly, so a user who
// wanted a quiet log had no switch, and each site invented its own prefix.
// Every message already starts with "[oriel]", so routing them here keeps
// the output byte-identical while giving exactly one thing to silence:
//
//   localStorage.setItem('oriel_quiet', '1')   // then reload
//
// Errors are silenced too — the quiet switch means quiet. Timing and
// debug lines are separate and stay behind ?oriel_debug (utils/debug.ts):
// they are diagnostics for a support session, not user-facing warnings.
// ====================================================================

const QUIET_KEY = 'oriel_quiet';

let _quiet: boolean | null = null;

/** True when the user asked for a silent console. Cached after first read. */
function isQuiet(): boolean {
  if (_quiet !== null) return _quiet;
  try {
    _quiet = globalThis.localStorage?.getItem(QUIET_KEY) === '1';
  } catch {
    // Private mode / disabled storage: logging stays on.
    _quiet = false;
  }
  return _quiet;
}

/** A problem the user may need to act on. */
export function orielWarn(message: string, ...args: unknown[]): void {
  if (isQuiet()) return;
  console.warn(message, ...args);
}

/** A failure the strategy recovered from. */
export function orielError(message: string, ...args: unknown[]): void {
  if (isQuiet()) return;
  console.error(message, ...args);
}

/** Test-only: forget the cached quiet flag. */
export function __resetQuietForTesting(): void {
  _quiet = null;
}
