import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import SafeRichText from '@/components/common/SafeRichText';

const render = (text: string) => renderToStaticMarkup(createElement(SafeRichText, { text }));

describe('SafeRichText', () => {
  it('shows bold, italic, code and web links', () => {
    const html = render('**b** *i* `c` [site](https://example.com/)');
    expect(html).toContain('>b</strong>');
    expect(html).toContain('>i</em>');
    expect(html).toContain('>c</code>');
    expect(html).toContain('href="https://example.com/"');
  });

  it('escapes HTML and does not link other schemes', () => {
    const html = render('<img src=x> [x](javascript:void)');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<a');
  });
});
