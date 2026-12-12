// ====================================================================
// Tests — foldable editor sections that remember their state (upstream 354)
// ====================================================================
// "Abschnitte in Settings UI ein-/ausklappen und letzten Zustand merken": the
// settings page is a stack of fourteen blocks with no way to fold one away, and
// no memory of what you folded.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect, beforeEach } from 'vitest';

import { Registry } from '../../src/Registry';
import { makeHass } from '../fixtures/hass';

import '../../src/editor/StrategyEditor';

const KEY = 'oriel-editor-collapsed-sections';

beforeEach(() => {
  Registry.resetForTesting();
  localStorage.clear();
  document.body.innerHTML = '';
});

async function mount(): Promise<any> {
  const hass = makeHass({
    areas: [{ area_id: 'office', name: 'Office' }],
    entities: [{ entity_id: 'light.office', area_id: 'office', state: 'on' }] as any,
  });
  Registry.initialize(hass, {});
  const editor = document.createElement('oriel-editor') as any;
  editor.hass = hass;
  editor.setConfig({ type: 'custom:oriel' });
  document.body.appendChild(editor);
  await editor.updateComplete;
  await Promise.resolve();
  return editor;
}

function sections(editor: any): HTMLElement[] {
  return [...editor.renderRoot.querySelectorAll('.card-config > .section')];
}

describe('foldable sections', () => {
  it('gives every top-level block a fold handle', async () => {
    const editor = await mount();
    const titles = sections(editor).map((s) => s.querySelector(':scope > .section-title'));
    expect(titles.length).toBeGreaterThan(0);
    for (const title of titles) {
      if (title) expect((title as HTMLElement).classList.contains('collapsible')).toBe(true);
    }
    editor.remove();
  });

  it('folds a block on click and remembers it', async () => {
    const editor = await mount();
    const section = sections(editor).find((s) => s.querySelector('.section-title'));
    const title = section!.querySelector('.section-title') as HTMLElement;
    title.click();
    expect(section!.classList.contains('collapsed')).toBe(true);
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    expect(stored).toContain(title.textContent!.replace('▾', '').trim());
    editor.remove();
  });

  it('starts folded when the stored state says so', async () => {
    const editor = await mount();
    const section = sections(editor).find((s) => s.querySelector('.section-title'))!;
    const label = (section.querySelector('.section-title') as HTMLElement).textContent!.replace('▾', '').trim();
    localStorage.setItem(KEY, JSON.stringify([label]));
    editor.remove();

    const again = await mount();
    const same = sections(again).find(
      (s) => !!(s.querySelector('.section-title') as HTMLElement)?.textContent?.includes(label)
    );
    expect(same?.classList.contains('collapsed')).toBe(true);
    again.remove();
  });
});
