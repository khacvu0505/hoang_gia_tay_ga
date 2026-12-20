import { describe, expect, it } from 'vitest';
import { corsOrigins } from './cors.js';

describe('corsOrigins', () => {
  it('local default is the Vite server', () => {
    expect(corsOrigins({})).toEqual(['http://localhost:5173']);
  });
  it('takes a comma list, trims spaces and trailing slashes', () => {
    expect(corsOrigins({ WEB_ORIGIN: 'https://hoanggia.vercel.app/, http://localhost:5173' })).toEqual([
      'https://hoanggia.vercel.app',
      'http://localhost:5173',
    ]);
  });
  it('adds a pattern for preview links', () => {
    const [, re] = corsOrigins({ WEB_ORIGIN: 'https://hoanggia.vercel.app', WEB_ORIGIN_PATTERN: '^https://hoanggia-[a-z0-9-]+\\.vercel\\.app$' });
    expect(re).toBeInstanceOf(RegExp);
    expect((re as RegExp).test('https://hoanggia-git-feature-x-team.vercel.app')).toBe(true);
    expect((re as RegExp).test('https://evil.example.com')).toBe(false);
  });
});
