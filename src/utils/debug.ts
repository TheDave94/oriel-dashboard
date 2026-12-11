// Opt-in diagnostics, switched on by putting `oriel_debug` in the page's
// query string (any value, including none — presence is the switch).
//
// Everything here is a no-op while the switch is off, so callers can
// sprinkle timers and log lines through hot paths without paying for
// them, and without guarding each call. While it is on, timings go to
// the console as Performance measures (readable later by the debug
// panel and by `__s42_dump`), messages go to the console and to the
// floating panel, and `set hass` traffic is counted per component.

/** Query parameter whose presence turns diagnostics on. */
const PARAM_NAME = 'oriel_debug';

/** Mark and measure names carry this prefix, so they are easy to find. */
const MEASURE_PREFIX = 'oriel';

/** Cached answer for {@link isDebugActive}; `undefined` = not asked yet. */
let debugActive: boolean | undefined;

export function isDebugActive(): boolean {
  if (debugActive === undefined) {
    try {
      debugActive = new URLSearchParams(window.location.search).has(PARAM_NAME);
    } catch {
      // No window to read a query string from (tests, workers) — off.
      debugActive = false;
    }
  }
  return debugActive;
}

/** Open a named timing span. */
export function timeStart(label: string): void {
  if (!isDebugActive()) return;
  performance.mark(`${MEASURE_PREFIX}-start-${label}`);
}

/** Close a span opened by {@link timeStart} and log how long it took. */
export function timeEnd(label: string): void {
  if (!isDebugActive()) return;
  const endMark = `${MEASURE_PREFIX}-end-${label}`;
  performance.mark(endMark);
  try {
    const measure = performance.measure(`${MEASURE_PREFIX}-${label}`, `${MEASURE_PREFIX}-start-${label}`, endMark);
    console.log(`[oriel-perf] ${label}: ${measure.duration.toFixed(2)}ms`);
  } catch {
    // The start mark was never set, so there is nothing to measure.
  }
}

/** Log a diagnostic message, to the console and to the debug panel. */
export function debugLog(message: string, ...args: unknown[]): void {
  if (!isDebugActive()) return;
  console.log(`[oriel-debug] ${message}`, ...args);

  // The panel is a separate, lazily loaded module so it stays out of the
  // main bundle for everyone who never turns diagnostics on. Arguments
  // are rendered into the panel line as JSON.
  const panelLine = args.length > 0 ? `${message} ${args.map((arg) => JSON.stringify(arg)).join(' ')}` : message;
  void import('./debug-panel').then(({ installDebugPanel, pushLog }) => {
    installDebugPanel();
    pushLog(panelLine);
  });
}

// Per-component `set hass` counts since the last report. A single timer,
// started by the first tracked update, reports and clears them every
// five seconds for as long as the page lives.
const hassUpdateCounts = new Map<string, number>();
let reportTimer: ReturnType<typeof setInterval> | null = null;

function reportHassUpdateCounts(): void {
  if (hassUpdateCounts.size === 0) return;
  const counts = [...hassUpdateCounts].map(([name, count]) => `${name}=${count}`).join(', ');
  console.log(`[oriel-perf] hass-updates/5s: ${counts}`);
  hassUpdateCounts.clear();
}

/** Count one `set hass` call on a component, for the periodic report. */
export function trackHassUpdate(componentName: string): void {
  if (!isDebugActive()) return;
  hassUpdateCounts.set(componentName, (hassUpdateCounts.get(componentName) ?? 0) + 1);
  if (reportTimer === null) {
    reportTimer = setInterval(reportHassUpdateCounts, 5000);
  }
}

/** Print every recorded measure, oldest first, plus their total. */
function showRecordedMeasures(): void {
  const prefix = `${MEASURE_PREFIX}-`;
  const measures = performance
    .getEntriesByType('measure')
    .filter((entry) => entry.name.startsWith(prefix))
    .sort((a, b) => a.startTime - b.startTime);

  if (measures.length === 0) {
    console.log('[oriel-perf] No measures recorded. Load page with ?oriel_debug=true');
    return;
  }

  console.table(
    measures.map((entry) => ({
      name: entry.name.slice(prefix.length),
      start: `${entry.startTime.toFixed(1)}ms`,
      duration: `${entry.duration.toFixed(2)}ms`,
    }))
  );

  const totalDuration = measures.reduce((sum, entry) => sum + entry.duration, 0);
  console.log(`[oriel-perf] Total measured: ${totalDuration.toFixed(2)}ms across ${measures.length} measures`);
}

// Console handle for the measure dump above. The name is part of the
// diagnostics contract people already have in their muscle memory, so
// it stays exactly as it was.
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__s42_dump = showRecordedMeasures;
}
