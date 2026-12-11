// ====================================================================
// Tests — health tab (editor)
// ====================================================================
// The health section is the editor's answer to "this config names things
// that no longer exist". It was only ever covered by the browser suite,
// which located it by its heading text — so when the i18n pass re-authored
// that heading, the browser test stopped finding the section and reported
// a product failure that had not happened.
//
// These tests cover the behaviour directly: a clean config renders
// nothing, a config with a dangling reference renders an issue, and the
// issue carries the one-click fix the browser suite clicks.
// ====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, expect } from 'vitest';
import { render } from 'lit';

import { renderHealthTab } from '../../src/editor/tabs/HealthTab';
import { makeHass } from '../fixtures/hass';
import type { OrielConfig } from '../../src/types/strategy';

const noop = (): void => undefined;

function mount(config: OrielConfig, hass = makeHass({})): HTMLDivElement {
  const host = document.createElement('div');
  render(renderHealthTab({ hass, config, onChange: noop } as any), host);
  return host;
}

const rows = (host: HTMLElement): number =>
  host.querySelectorAll('.health-section div[style*="border-left"]').length;

describe('editor health section', () => {
  it('renders nothing for a clean config', () => {
    const host = mount({ type: 'custom:oriel' });
    expect(host.querySelector('.health-section')).toBeNull();
  });

  it('surfaces a favourite that no longer exists', () => {
    const host = mount({
      type: 'custom:oriel',
      favorite_entities: ['light.this_entity_does_not_exist_xyz999'],
    });
    expect(host.querySelector('.health-section')).not.toBeNull();
    expect(rows(host)).toBeGreaterThanOrEqual(1);
  });

  it('offers a one-click fix for it', () => {
    const host = mount({
      type: 'custom:oriel',
      favorite_entities: ['light.this_entity_does_not_exist_xyz999'],
    });
    const fix = host.querySelector('.health-section button.btn-primary');
    expect(fix).not.toBeNull();
  });

  it('says nothing about entities that do exist', () => {
    const hass = makeHass({
      entities: [{ entity_id: 'light.desk', state: 'on' }],
    });
    const host = mount({ type: 'custom:oriel', favorite_entities: ['light.desk'] }, hass);
    expect(host.querySelector('.health-section')).toBeNull();
  });
});
