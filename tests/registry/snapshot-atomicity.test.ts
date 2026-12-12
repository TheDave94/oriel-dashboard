// ====================================================================
// Tests — the registry snapshot is one object, swapped atomically
// ====================================================================
// Audit P2.12. The registries lived in fourteen separate static fields that a
// rebuild wrote one after another, so a reader between two writes saw a snapshot
// whose entity list was new and whose area index was not. They are one object now,
// built locally and assigned once — and it can be handed to a caller, which is the
// step that lets the singleton be retired.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

beforeEach(() => {
  Registry.resetForTesting();
});

const hass = (extra: Array<Record<string, unknown>> = []) =>
  makeHass({
    areas: [{ area_id: 'office', name: 'Office' }],
    entities: [
      { entity_id: 'light.office', area_id: 'office', state: 'on' },
      ...extra,
    ] as any,
  });

describe('registry snapshot', () => {
  it('is empty before anything is initialized', () => {
    expect(Registry.snapshot.entitySnapshot).toEqual([]);
    expect(Registry.initialized).toBe(false);
  });

  it('is replaced wholesale, never patched', () => {
    const first = hass();
    Registry.initialize(first, {});
    const before = Registry.snapshot;
    expect(before.entryById.has('light.office')).toBe(true);

    // A different registry object means a rebuild: the whole snapshot is a new
    // object, so anything holding the old one keeps a coherent old view.
    const second = makeHass({
      areas: [{ area_id: 'kitchen', name: 'Kitchen' }],
      entities: [{ entity_id: 'light.kitchen', area_id: 'kitchen', state: 'on' }] as any,
    });
    Registry.initialize(second, {});

    expect(Registry.snapshot).not.toBe(before);
    expect(Registry.snapshot.entryById.has('light.kitchen')).toBe(true);
    expect(before.entryById.has('light.kitchen')).toBe(false);
    expect(before.entryById.has('light.office')).toBe(true);
  });

  it('reuses the indexes when nothing registry-shaped changed', () => {
    const first = hass();
    Registry.initialize(first, {});
    const before = Registry.snapshot;
    // Same registries, new states object: no rebuild — the *indexes* are the
    // same objects, which is what "no rebuild" means. The snapshot wrapper is
    // new because it carries the hass this call was about.
    const later = { ...first, states: { ...first.states } } as any;
    const after = Registry.initialize(later, {});
    expect(after.entryById).toBe(before.entryById);
    expect(after.hass).toBe(later);
    expect(before.hass).toBe(first);
  });

  it('gives each caller a reader bound to its own generation', () => {
    // Two generates in flight in one page — the reason this refactor exists.
    const a = makeHass({
      areas: [{ area_id: 'office', name: 'Office' }],
      entities: [{ entity_id: 'light.office', area_id: 'office', state: 'on' }] as any,
    });
    const b = makeHass({
      areas: [{ area_id: 'kitchen', name: 'Kitchen' }],
      entities: [{ entity_id: 'light.kitchen', area_id: 'kitchen', state: 'on' }] as any,
    });

    const readerA = Registry.snapshotReader(Registry.initialize(a, {}));
    const readerB = Registry.snapshotReader(Registry.initialize(b, {}));

    // A's reader keeps answering about A, whatever ran after it.
    expect(readerA.getVisibleEntityIdsForDomain('light')).toEqual(['light.office']);
    expect(readerB.getVisibleEntityIdsForDomain('light')).toEqual(['light.kitchen']);
    expect(readerA.getVisibleEntitiesForArea('office').map((e) => e.entity_id)).toEqual(['light.office']);
    expect(readerA.getVisibleEntitiesForArea('kitchen')).toEqual([]);
  });

  it('carries the indexes a builder needs, in one place', () => {
    Registry.initialize(hass([{ entity_id: 'sensor.hidden', area_id: 'office', state: '1', labels: ['no_dboard'] }]), {});
    const snapshot = Registry.snapshot;
    expect(snapshot.labelExcludedIds.has('sensor.hidden')).toBe(true);
    expect(snapshot.visibleIdsByDomain.get('light')).toEqual(['light.office']);
    expect(snapshot.visibleEntriesByAreaId.get('office')?.map((e) => e.entity_id)).toEqual([
      'light.office',
    ]);
  });

  it('goes back to empty on reset', () => {
    Registry.initialize(hass(), {});
    Registry.resetForTesting();
    expect(Registry.snapshot.entitySnapshot).toEqual([]);
    expect(Registry.initialized).toBe(false);
  });
});
