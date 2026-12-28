import { afterEach, expect, it, vi } from 'vitest';
import { ACCOUNTANT_PAGES, enter, mayOpen } from './auth';

afterEach(() => vi.unstubAllGlobals());

/** Answers per path, and which paths were asked. */
function server(answers: Record<string, number>) {
  const asked: string[] = [];
  vi.stubGlobal('window', { location: { hash: '' }, dispatchEvent: () => true });
  vi.stubGlobal('fetch', async (url: string) => {
    const path = url.replace('/api', '');
    asked.push(path);
    return new Response(JSON.stringify({ login: path }), { status: answers[path] });
  });
  return asked;
}

it('opening the web: the cookie first, then the demo account, then the login page', async () => {
  let asked = server({ '/auth/me': 200 });
  expect(await enter('')).toEqual({ login: '/auth/me' });
  expect(asked).toEqual(['/auth/me']);

  server({ '/auth/me': 401, '/auth/demo': 200 });
  expect(await enter('')).toEqual({ login: '/auth/demo' });
  server({ '/auth/me': 401, '/auth/demo': 404 }); // the real version
  expect(await enter('')).toBeNull();
  server({ '/auth/me': 500 });
  await expect(enter('')).rejects.toThrow();

  asked = server({});
  expect(await enter('?dev=true')).toBeNull();
  expect(asked).toEqual([]);
});

it('a kế toán opens the daily pages of every branch, not the settings of the system; the owner opens everything', () => {
  expect(ACCOUNTANT_PAGES[0]).toBe('overview');
  expect(['overview', 'attendance', 'sales', 'customers', 'upload', 'ledger', 'messages', 'catalog', 'closures'].every((p) => mayOpen('accountant', p))).toBe(true);
  expect(['users', 'sources', 'log', 'rules', 'kpi-targets', 'notifications'].some((p) => mayOpen('accountant', p))).toBe(false);
  expect(mayOpen('owner', 'users')).toBe(true);
});
