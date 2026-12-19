import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { AccountLink } from './AccountLink';

describe('AccountLink', () => {
  test('a plain link to the address the server gave', () => {
    const html = renderToStaticMarkup(createElement(AccountLink, { href: '/auth/account' }));
    expect(html).toBe('<a class="btn btn-quiet btn-sm" href="/auth/account">Mon compte</a>');
  });

  test('nothing without sign-in, or when the provider has no account page', () => {
    expect(renderToStaticMarkup(createElement(AccountLink, { href: null }))).toBe('');
    expect(renderToStaticMarkup(createElement(AccountLink, { href: undefined }))).toBe('');
  });
});
