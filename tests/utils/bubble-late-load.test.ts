// ====================================================================
// Tests — F7: bubble-card that loads after the dashboard generated
// ====================================================================
// A strategy's generate() runs once. If HACS delivers bubble-card a moment
// later, the decision was already made without it, and the drawers do not exist
// until the user reloads by hand.
//
// The remedy waits for the element and reloads once per session — exactly the
// reload the user would do — with a one-shot flag so it can never loop.
//
// Order matters in this file: the tests that must see bubble-card undefined run
// first, and the one that defines it runs last.
// ====================================================================

import { describe, it, expect, beforeEach, vi } from 'vitest';

import {
  installLateBubbleWatch,
  __resetLateBubbleWatchForTesting,
} from '../../src/utils/bubble-integration';

const FLAG = 'oriel-bubble-late-load-reloaded';

beforeEach(() => {
  __resetLateBubbleWatchForTesting();
  sessionStorage.clear();
});

/** A storage stub, so the test never touches the real one. */
function storageStub(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem: (key: string) => (key in data ? (data[key] as string) : null),
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
    dump: () => data,
  };
}

describe('late bubble-card', () => {
  it('does not fire on an unrelated element registering', async () => {
    const reload = vi.fn();
    const storage = storageStub();
    installLateBubbleWatch({ reload, storage });
    customElements.define('some-other-card', class extends HTMLElement {});
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(reload).not.toHaveBeenCalled();
    expect(storage.dump()[FLAG]).toBeUndefined();
  });

  it('never reloads when the session already used its one pass', async () => {
    const reload = vi.fn();
    const storage = storageStub({ [FLAG]: '1' });
    installLateBubbleWatch({ reload, storage });
    await Promise.resolve();
    expect(reload).not.toHaveBeenCalled();
  });

  it('installs one watch per page, so at most one reload is possible', () => {
    const first = vi.fn();
    const storage = storageStub();
    installLateBubbleWatch({ reload: first, storage });
    const second = vi.fn();
    installLateBubbleWatch({ reload: second, storage });
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
  });

  // Last in the file: it defines bubble-card for the rest of the run.
  it('reloads once when bubble-card arrives after the watch was installed', async () => {
    const reload = vi.fn();
    const storage = storageStub();
    installLateBubbleWatch({ reload, storage });
    customElements.define('bubble-card', class extends HTMLElement {});
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(storage.dump()[FLAG]).toBe('1');
  });

  it('is a no-op once the element is already defined', async () => {
    const reload = vi.fn();
    installLateBubbleWatch({ reload, storage: storageStub() });
    await Promise.resolve();
    expect(reload).not.toHaveBeenCalled();
  });
});
