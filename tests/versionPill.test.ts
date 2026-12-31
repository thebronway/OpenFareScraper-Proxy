import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import VersionPill from '@/components/common/VersionPill';

const render = (latestVersion: string | null, href?: string) =>
  renderToStaticMarkup(createElement(VersionPill, { version: '0.1.13', latestVersion, href }));

describe('VersionPill', () => {
  it('is grey when up to date, amber for an update and rose for a major one', () => {
    expect(render('0.1.13')).toContain('text-slate-200');
    expect(render('0.2.0')).toContain('text-amber-300');
    expect(render('1.0.0')).toContain('text-rose-300');
  });

  it('is a link only when given a page', () => {
    expect(render(null)).not.toContain('<a');
    expect(render(null, '/settings/general')).toContain('href="/settings/general"');
  });
});
